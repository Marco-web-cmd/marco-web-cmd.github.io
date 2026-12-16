const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {stripTypeScriptTypes}=require('node:module');
const {runInNewContext}=require('node:vm');
const source=fs.readFileSync(require.resolve('../app.html'),'utf8');
const range=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const core=range('function bpNumber(','function bpSiteHT(')+range('function bpAssistantSummary(','function bpRefreshAssistantActions(')
  +range('function bpRouteAgent(','function bpVoiceInput(')+range('function _bpsSystemPrompt(','// ── Toggle panel');
const fixture={
 settings:{trade:'private label'},devis_docs:[{statut:'Envoyé',client:'private label'}],
 chantiers:[{etat:'En cours',date_fin:'2026-01-01',cout_mat:80,budget_mat:100}],
 factures_client:[{statut:'Envoyée',total_ttc:120,acompte:30,reglements:[{montant:20}],echeance:'2026-01-04'}],
 stocks:[{seuil:2,qte:1},{seuil:5,qte:null}],materiaux:[{statut:'À commander'}]
};
function run(mode='auto',data=fixture){
 return new Function('D','document','today','eur',core+';return {bpRouteAgent,bpLocalBrief,_bpsSystemPrompt}')(
   data,{getElementById:()=>({value:mode})},()=>'2026-02-01',n=>n+' EUR');
}
for(const [role,q,expected,hidden] of [
 ['commercial','Mes devis envoyés ?',/"quotesWaiting":1/,'overdueAmount'],
 ['chantier','Quel chantier est en retard ?',/"budgetRisk":1/,'stockLow'],
 ['admin','Quels impayés relancer ?',/"overdueAmount":70/,'quotesDraft'],
 ['logistique','Quels stocks contrôler ?',/"stockLow":1,"stockUnknown":1/,'receivable']
])test(role+' · routing and scope-limited facts',()=>{
 const api=run(),text=api._bpsSystemPrompt(q);
 assert.equal(api.bpRouteAgent(q),role);
 assert.match(text,expected);assert.ok(!text.includes(hidden)&&!text.includes('private label'));
 assert.ok(text.length<1300);
});
test('coordinated review and restricted, partial data',()=>{
 const q='Devis, chantier, stock et facture',api=run();
 assert.equal(api.bpRouteAgent(q),'auto');assert.match(api.bpLocalBrief('auto'),/70 EUR/);
 const restricted=run('auto',{...fixture,_partial:true,team:{is_member:true,role:'member'}});
 assert.doesNotMatch(restricted._bpsSystemPrompt(q),/overdueAmount|quotesWaiting/);
 assert.match(restricted.bpLocalBrief('auto'),/Données partielles/);
 assert.doesNotMatch(restricted.bpLocalBrief('auto'),/70 EUR/);
});
const edge=stripTypeScriptTypes(fs.readFileSync(require.resolve('../supabase/functions/chat-proxy-v2/index.ts'),'utf8'));
async function scenario(mode){
 let serve;const calls=[];
 const fetch=async (url,options)=>{
   const body=options.body&&JSON.parse(options.body);calls.push({url,body});
   if(url.endsWith('/user'))return Response.json({id:'actor'});
   if(url.endsWith('/bp_ai_reserve'))return Response.json(mode==='quota'?{ok:false,reason:'quota'}:{ok:true,id:'booking',remaining_micro:60000});
   if(url.endsWith('/bp_ai_settle'))return Response.json(true);
   if(url.endsWith('/input_tokens'))return Response.json({input_tokens:100});
   if(mode==='timeout')throw Error('timeout');
   return Response.json({status:'completed',usage:{input_tokens:100,output_tokens:20},
      output:[{type:'message',content:[{type:'output_text',text:'Fictif'}]}]});
 };
 runInNewContext(edge,{fetch,Response,TextDecoder,AbortSignal,console:{error(){}},
  Deno:{serve:fn=>serve=fn,env:{get:k=>k==='SUPABASE_URL'?'https://example.test':'fixture'}}});
 const response=await serve(new Request('https://example.test/',{method:'POST',
  headers:{Authorization:'Bearer fixture'},body:JSON.stringify({messages:[{role:'user',content:'Devis'}],max_tokens:9000})}));
 return {response,calls};
}
test('proxy · output cap, low budget alert and usage measured once',async()=>{
 const {calls,response}=await scenario('ok');
 assert.equal(response.status,200);assert.equal((await response.json()).budget_low,true);
 assert.equal(calls[3].body.max_output_tokens,3000);assert.equal(calls[3].body.store,false);
 assert.equal(calls[3].body.model,'gpt-5.4-mini');assert.equal(calls.length,5);
 assert.equal(calls[4].body.p_actual,200);assert.equal(calls[4].body.p_state,'completed');
});
test('proxy · no upstream calls when quota is exhausted',async()=>{
 const {calls,response}=await scenario('quota');
 assert.equal(response.status,429);assert.equal(calls.length,2);
});
test('proxy · timeout preserves uncertain reservation without resending',async()=>{
 const {calls,response}=await scenario('timeout');
 assert.equal(response.status,503);assert.equal(calls.length,5);assert.equal(calls.at(-1).body.p_state,'uncertain');
});
