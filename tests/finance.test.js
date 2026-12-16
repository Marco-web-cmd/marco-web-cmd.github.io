const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../app.html'),'utf8');
const range = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const core = range('function bpNumber(', 'function bpSiteHT(');
const {bpProductCents:product,bpTotals:totals,bpNetFromGross:netFromGross,bpInvoiceSummary:summary,
  bpInvoiceBalance:balance,bpInvoicePaid:paid,bpPaymentStatus:status} =
  new Function(core+';return {bpProductCents,bpTotals,bpNetFromGross,bpInvoiceSummary,bpInvoiceBalance,bpInvoicePaid,bpPaymentStatus}')();
test('same cent rounding as PostgreSQL numeric, including half cents and negatives',()=>{
  assert.equal(product(10.075),1008);
  assert.equal(product(-10.075),-1008);
  assert.equal(product('1.005','3'),302);
  assert.equal(product('5e-7',10000),1);
  assert.deepEqual(totals(10.25,10),{ht:10.25,vat:1.03,ttc:11.28});
  assert.deepEqual(totals(1,5.5),{ht:1,vat:0.06,ttc:1.06});
  assert.equal(totals(10,0).ttc,10);
});
test('net + VAT = gross for 40004 combinations of cents and rates',()=>{
  for (const rate of [0,5.5,10,20]) for(let i=0;i<=10000;i++){
    const t=totals(i/100,rate);
    const vat=Math.floor((i*(rate*10)+500)/1000);
    assert.equal(t.vat,vat/100);
    assert.equal(t.ttc,(i+vat)/100);
  }
});
const invoice={id:'f',statut:'Partiellement payée',total_ttc:'120.00',acompte:'20.10',
  reglements:[{montant:49.9}],echeance:'2026-01-01',updated_at:'2026-01-02T00:00:00Z'};
test('deposit and payments across summary, remaining amount and status',()=>{
  assert.equal(balance(invoice),50);
  assert.equal(paid(invoice),70);
  const m=summary([invoice],'2026-01-03');
  assert.equal(m.receivable,5000);
  assert.equal(m.overdueAmount,5000);
  assert.equal(m.paid,7000);
  assert.equal(status(120,[...invoice.reglements,{montant:50}],invoice.statut,invoice.acompte),'Payée');
  assert.equal(status(120,[...invoice.reglements,{montant:49.99}],invoice.statut,invoice.acompte),'Partiellement payée');
  assert.equal(paid({...invoice,statut:'Payée',reglements:[]}),120);
  assert.equal(balance({...invoice,type_facture:'Avoir'}),0);
});
function payments(){
  const D={factures_client:[structuredClone(invoice)]},events=[],filters={};
  let calls=0,mode='stale',data;
  const query={
    update(values){calls++;data=values;return this;},
    eq(key,value){filters[key]=value;return this;},select(){return this;},
    async maybeSingle(){
      if(mode==='error')throw Error('offline');
      return {data:mode==='stale'?null:{...invoice,...data,updated_at:'new'}};
    }
  };
  const fields={'rg-date':'2026-01-04','rg-montant':'50'};
  const save=new Function('D','SB','$','toast','bpWorkspaceOwner','showSync','hideSync','closeModal','pgFacturation',
    'let bpSessionRevision=1;'+core+range('function bpMergeRow(','async function saveDevis(')+
    range('const bpPaymentPending=', '// ── GÉNÉRATION PDF FACTURE')+';return saveReglement')(
      D,{from:()=>query},k=>({value:fields[k]??''}),m=>events.push(m),()=>'a',()=>{},()=>{},()=>{},()=>{});
  return {D,events,fields,filters,save:()=>save('f'),mode:m=>mode=m,calls:()=>calls};
}
test('double click, stale tab and network failure preserve the original payments',async()=>{
  const p=payments();
  await Promise.all([p.save(),p.save()]);
  assert.equal(p.calls(),1);
  assert.deepEqual(p.filters,{id:'f',user_id:'a',statut:invoice.statut,updated_at:invoice.updated_at});
  assert.match(p.events[0],/Actualisez/);
  p.mode('error');await p.save();
  assert.deepEqual(p.D.factures_client[0],invoice);
  p.mode('success');await p.save();
  assert.equal(p.D.factures_client[0].statut,'Payée');
  assert.equal(p.D.factures_client[0].reglements.length,2);
  assert.equal(p.D.factures_client[0].updated_at,'new');
});
test('invalid payments do not trigger a write',async()=>{
  const p=payments();
  for(const amount of ['0','-1','50.01','49.999','']){p.fields['rg-montant']=amount;await p.save();}
  assert.equal(p.calls(),0);
});
test('draft edit reconstructs net and VAT only for a representable gross total',()=>{
  assert.equal(netFromGross(0.03,20),null);
  assert.equal(netFromGross(0.03,NaN),null);
  assert.equal(netFromGross(-1,20),null);
  for(const rate of [0,5.5,10,20])for(let cents=1;cents<=10000;cents++){
    const original=totals(cents/100,rate);
    assert.deepEqual(netFromGross(original.ttc,rate),original);
  }
});
