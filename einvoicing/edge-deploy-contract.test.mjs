import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const owner = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const db = 'https://db.example.test';
const env = {
  SUPABASE_URL: db, SUPABASE_ANON_KEY: 'test-anon', SUPABASE_SERVICE_ROLE_KEY: 'test-role',
  BP_STRIPE_SECRET_KEY: 'sk_test_fixture', BP_STRIPE_INTEGRAL_PRICE_ID: 'price_fixture',
  BP_STRIPE_WEBHOOK_SECRET: 'whsec_fixture', BP_STRIPE_MODE: 'test', BP_BILLING_ENABLED: '1',
};

function edge(file, globals) {
  let serve;
  const source = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
  runInNewContext(stripTypeScriptTypes(source), {
    URL, URLSearchParams, Request, Response, AbortSignal,
    console: {error() {}, info() {}},
    Deno: {env: {get: key => env[key]}, serve: callback => { serve = callback; }},
    ...globals,
  });
  return serve;
}

function request(action, auth = true, extra = {}) {
  return new Request('https://bati-pilot.fr/', {
    method: 'POST',
    headers: auth ? {Authorization: 'Bearer fixture-token'} : {},
    body: JSON.stringify({action, ...extra}),
  });
}

function billing(member = null, badge = {}) {
  const events = [];
  class Stripe {
    static createFetchHttpClient() { return {}; }
    prices = {retrieve: async () => ({active:true, currency:'eur', unit_amount:2990,
      recurring:{interval:'month',interval_count:1},livemode:false,...badge})};
    customers = {
      retrieve: async () => ({metadata:{bp_owner:owner}}),
      update: async (id, fields) => { events.push(['invoice', id, structuredClone(fields)]); },
    };
    subscriptions = {list: async () => ({data:[]})};
    checkout = {sessions: {
      list: async () => ({data:[]}),
      create: async (fields, options) => {
        events.push(['checkout',structuredClone(fields),structuredClone(options)]);
        return {url:'https://checkout.stripe.com/fixture'};
      },
    }};
  }
  const route = edge('../supabase/functions/billing-integral/index.ts', {
    Stripe, fetch: async url => {
      assert.equal(url, db+'/auth/v1/user');
      return Response.json({id:owner,email:'fixture@example.test',email_confirmed_at:'confirmed'});
    },
    createClient: () => ({from: table => ({
      select() { return this; },
      eq(key, value) { if (key.endsWith('user_id')) assert.equal(value, owner); return this; },
      maybeSingle: async () => ({data:table==='team_members'?member:
        {company:'Atelier fictif',siret:'12345678901234',stripe_customer_id:'cus_fixture'}}),
    })}),
  });
  return {route, events};
}

test('checkout deployable uses the verified invoice defaults and single monthly test price', async () => {
  const {route, events} = billing();
  const response = await route(request('checkout'));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {url:'https://checkout.stripe.com/fixture'});
  const [invoice, checkout] = events;
  assert.equal(invoice[0], 'invoice');
  assert.equal(invoice[1], 'cus_fixture');
  assert.match(invoice[2].invoice_settings.footer, /TVA non applicable, art\. L\. 223/);
  assert.deepEqual(invoice[2].invoice_settings.custom_fields, [{name:'SIRET client',value:'12345678901234'}]);
  assert.equal(checkout[0], 'checkout');
  assert.deepEqual(checkout[1].line_items, [{price:'price_fixture',quantity:1}]);
  assert.equal(checkout[1].subscription_data.metadata.bp_owner, owner);
  assert.match(checkout[2].idempotencyKey, /bp-integral-checkout-v3/);
});

test('checkout rejects a member, an anonymous request and a mismatched price before any Stripe write', async () => {
  for (const [member, price, auth, status] of [[{id:1},{},true,403], [null,{},false,401], [null,{unit_amount:3900},true,503]]) {
    const {route, events} = billing(member, price);
    assert.equal((await route(request('checkout',auth))).status,status);
    assert.deepEqual(events,[]);
  }
});

for (const [info, expected, production] of [
  [{number:'123456789',name:'Atelier fictif'}, 200, false],
  [{number:'123456789',name:'Atelier fictif',environment:'production'}, 200, true],
  [{number:'123456789',name:'Atelier fictif',environment:'sandbox'}, 422, null],
]) {
  test(`PA identity request separates the authenticated owner and environment (${expected}/${production})`, async () => {
    const seen = [];
    const route = edge('./production-edge.ts', {fetch: async (url, init) => {
      seen.push(url);
      if (url.endsWith('/auth/v1/user')) return Response.json({id:owner});
      if (url.endsWith('/bp_einvoice_connection_load')) {
        assert.deepEqual(JSON.parse(init.body), {p_owner:owner});
        return Response.json({siren:'123456789',credentials:{client_id:'fixture',client_secret:'fixture'}});
      }
      if (url.includes('/settings?')) {
        assert.ok(url.includes(owner));
        assert.ok(!url.includes(other));
        return Response.json([{siret:'12345678901234'}]);
      }
      if (url.endsWith('/oauth2/token')) return Response.json({access_token:'fixture'});
      if (url.endsWith('/companies/me')) return Response.json(info);
      assert.fail('Unexpected call');
    }});
    const response = await route(request('verify', true, {owner_id:other}));
    assert.equal(response.status, expected);
    if (expected===200) {
      const result = await response.json();
      assert.equal(result.identity_verified,true);
      assert.equal(result.production_confirmed,production);
    }
    assert.equal(seen.length,5);
    assert.ok(!seen.some(url => url.includes('/invoices') || url.endsWith('_save')));
  });
}

test('PA validation refuses a missing or empty generated XML before any network call', async () => {
  for (const xml of [null,undefined,'  ',{}]) {
    let calls=0;
    const mock=edge('./validation-edge.ts',{
      mapBatiPilotInvoice:()=>({ok:true,xml}),sandboxInvoiceFixture:()=>({}),
      fetch:async()=>{calls++;throw Error('unexpected');}
    });
    const res=await mock(new Request('https://example.test/',{method:'POST',
      headers:{authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}}));
    assert.equal(res.status,422);
    assert.equal((await res.json()).invoice_sent,false);
    assert.equal(calls,0);
  }
});

async function previewPayment(changes={},index=0) {
  const invoice={id:other,numero:'TEST-1',statut:'Partiellement payée',date:'2026-10-01',
    type_facture:'Facture libre',acompte:0,total_ht:'100.00',total_tva:'20.00',total_ttc:'120.00',
    tva_pct:20,reglements:[{montant:'25.50',date:'2026-10-02'},{montant:'94.5000',date:'2026-10-04'}],...changes};
  const calls=[];
  const route=edge('./production-reporting-edge.ts',{TextEncoder,crypto,fetch:async(url,init)=>{
    calls.push([url,init.method||'GET']);
    if(url.endsWith('/auth/v1/user'))return Response.json({id:owner});
    if(url.includes('/bp_einvoice_reporting?'))return Response.json([
      {kind:'transaction',source_key:0,state:'submitted',payload:{category_code:'TPS1'}}]);
    if(url.includes('/factures_client?'))return Response.json([invoice]);
    if(url.includes('/settings?'))return Response.json([{siret:'12345678901234'}]);
    if(url.includes('/bp_einvoice_issued?'))return Response.json([]);
    throw Error('unexpected request');
  }});
  const response=await route(request('preview',true,{invoice_id:other,confirm_scope:true,
    category:'TPS1',kind:'payment',vat_basis:'collection',payment_index:index}));
  assert.ok(calls.every(([url,verb])=>url.startsWith(db+'/')&&verb==='GET'));
  return {status:response.status,body:await response.json()};
}
test('e-reporting preview uses exact cents of the selected partial settlement',async()=>{
  const {status,body}=await previewPayment({},1);
  assert.equal(status,200);
  assert.equal(body.source_key,2);
  assert.equal(body.payload.subtotals[0].amount,'94.50');
  assert.match(body.fingerprint,/^[a-f0-9]{64}$/);
});
test('e-reporting rejects ambiguous payments and an excess of one cent',async()=>{
  for(const montant of [null,true,{},' ','25.001','25.000000001',0,-1,'1e1','95.01']){
    const reglements=[{montant,date:'2026-10-03'},{montant:25,date:'2026-10-02'}];
    const {status,body}=await previewPayment({reglements});
    assert.equal(status,422);
    assert.equal(body.error,'PAYMENT_TOTAL_MISMATCH');
  }
});
test('e-reporting does not guess the payment position, the rate or an unknown deposit',async()=>{
  for(const index of [null,false,'0',-1,0.5,2])
    assert.equal((await previewPayment({},index)).status,422);
  for(const changes of [{acompte:null},{acompte:false},{tva_pct:[20]},{total_tva:'20.01'}])
    assert.equal((await previewPayment(changes)).status,422);
});
