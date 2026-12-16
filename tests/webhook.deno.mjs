// Exercise the actual Deno entry points and Stripe signature verification offline.
// Synthetic configuration only. No server, Supabase client or Stripe API call.
import {strict as assert} from 'node:assert';

Deno.test('Stripe webhook and billing startup under Deno without external services', async () => {
  const values = {
    BP_STRIPE_MODE:'test', BP_STRIPE_SECRET_KEY:'sk_test_fixture',
    BP_STRIPE_WEBHOOK_SECRET:'whsec_fixture', BP_STRIPE_INTEGRAL_PRICE_ID:'price_fixture',
    BP_BILLING_ENABLED:'1',
  };
  const secret = await crypto.subtle.importKey('raw', new TextEncoder().encode(values.BP_STRIPE_WEBHOOK_SECRET),
    {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
  let handler;
  const serve=Deno.serve, envGet=Deno.env.get, fetch=globalThis.fetch;
  let externalCalls=0;
  try {
    Deno.serve = fn => {handler=fn;};
    Deno.env.get = name => values[name];
    globalThis.fetch = () => {externalCalls++; throw Error('External call forbidden');};
    await import('../supabase/functions/billing-integral-webhook/index.ts');
    const post=async (event,mode='signed')=>{
      const body=JSON.stringify(event);
      const time=Math.floor(Date.now()/1000)-(mode==='expired'?600:0);
      const bytes=await crypto.subtle.sign('HMAC',secret,new TextEncoder().encode(time+'.'+body));
      const sig=Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,'0')).join('');
      return handler(new Request('https://fixture.invalid/',{
        method:'POST',body:mode==='altered'?body+' ':body,
        headers:mode==='missing'?{}:{'stripe-signature':'t='+time+',v1='+sig},
      }));
    };
    const catalog={id:'evt_fixture',livemode:false,type:'price.updated',data:{object:{id:'price_fixture'}}};
    for (const mode of ['missing','altered','expired']) assert.equal((await post(catalog,mode)).status,400);
    assert.equal((await post({...catalog,livemode:true})).status,400);
    assert.deepEqual(await (await post(catalog)).json(),{received:true,signature_verified:true});
    const unpaid={...catalog,type:'checkout.session.completed',data:{object:{mode:'subscription',payment_status:'unpaid'}}};
    assert.deepEqual(await (await post(unpaid)).json(),{received:true});
    handler=null;
    await import('../supabase/functions/billing-integral/index.ts');
    assert.equal((await handler(new Request('https://fixture.invalid/',{method:'POST'}))).status,401);
    assert.equal(externalCalls,0);
  } finally {
    Deno.serve=serve; Deno.env.get=envGet; globalThis.fetch=fetch;
  }
});
