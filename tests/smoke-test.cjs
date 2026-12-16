// Regression tests: mocked network and synthetic data; no real user credentials.
const fs=require('node:fs');
async function runRegression(html){
  const s=html.replace(/\r\n/g,"\n"),passed=[];
  const ok=(v,n)=>{if(!v)throw Error(n);passed.push(n)};
  const scripts=[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(x=>x[1]).filter(x=>x.trim());
  scripts.forEach(x=>new Function(x));ok(scripts.length===2,"Syntaxe des deux scripts");
  ok((s.match(/bpAIRequest\(\{/g)||[]).length===7&&!s.includes("api.anthropic.com")&&!s.includes("BPS_API_KEY"),"Sept appels IA via proxy");
  const single=name=>{const m=s.match(new RegExp("^function "+name+"\\([^\\n]*","m"));if(!m)throw Error("Missing "+name);return m[0]};
  const multi=name=>{const m=s.match(new RegExp("^(?:async )?function "+name+"\\([^\\n]*[\\s\\S]*?^\\}","m"));if(!m)throw Error("Missing "+name);return m[0]};
  const D={settings:{trade:"Peinture",tva:20},chantiers:[{id:"s1",devis:1200,devis_ht:1000,cout_mat:400,cout_mo:100,etat:"En cours",date_fin:"2026-11-01",budget_mat:450}],devis_docs:[{id:"q1",chantier_id:"s1",numero:"DEV-001",statut:"Envoyé",total_ht:1000,total_ttc:1200}],factures_client:[{statut:"Envoyée",total_ttc:100,echeance:"2026-11-20",reglements:[{montant:99}]}],stocks:[{qte:2,seuil:3}],materiaux:[{statut:"À commander"}],clients:[],page:"devis"};
  let token="mock-session",mode="support",calls=[],pageCalls=[],rpcFail=true,closed=0,rpcCalls=0,notifications=[];
  const fields={"dv-tva":"0","dv-client":"Client fictif","dv-num":"DEV-002","dv-ref":"Chantier test","dv-existing-ch":""};
  const SB={auth:{getSession:async()=>({data:{session:token?{access_token:token,user:{id:"owner"}}:null}})},from(table){const q={select(){return q},eq(k,v){if(k!=="user_id"||v!=="owner")throw Error("Owner incorrect");return q},order(){return q},async range(a,b){pageCalls.push([a,b]);return {data:Array.from({length:Math.max(0,Math.min(450,b+1)-a)},(_,i)=>({id:a+i}))}}};return q},async rpc(name,p){rpcCalls++;if(name!=="bp_create_quote"||p.p_quote.total_tva!==0||p.p_quote.total_ttc!==24.68)throw Error("Quote payload incorrect");if(rpcFail)return {error:{message:"mock failure"}};return {data:{devis:{...p.p_quote,id:"q2"},chantier:{id:"s2"},client:{id:"c2"}}}}};
  const source=[s.slice(s.indexOf("function bpNumber("),s.indexOf("function bpSiteHT(")),multi("bpSiteHT"),single("bpSiteBase"),single("bpSiteMargin"),multi("bpReadAll"),multi("bpAssistantSummary"),multi("_bpsSystemPrompt"),multi("bpAIRequest"),single("bpMergeRow"),single("bpKnownClient"),single("bpHasClientName"),multi("saveDevis")].join("\n");
  const api=new Function("D","SB","fetch","document","window","today","$","navigator","USER","checkLimit","uid","toast","closeModal","showSync","hideSync","setTimeout",source+"\nlet bpSessionRevision=1,_bpSavingQuote=false,_readOnlyMode=false,devisLines=[{desc:'Fourniture',qte:2,pu:12.34,u:'u'}];return {bpNumber,bpCents,bpPaymentStatus,bpSiteHT,bpSiteMargin,bpReadAll,bpAssistantSummary,_bpsSystemPrompt,bpAIRequest,saveDevis,lines:()=>devisLines.length};")(D,SB,async(url,o)=>{calls.push([url,o]);return {ok:true}}, {getElementById:()=>({value:mode})},{},()=>"2026-12-04",id=>Object.hasOwn(fields,id)?{value:fields[id]}:null,{onLine:true},{id:"owner"},()=>true,()=>"q2",msg=>notifications.push(msg),()=>closed++,()=>{},()=>{},()=>{});
  ok(api.bpNumber("0",20)===0&&api.bpNumber("",20)===20,"TVA zéro et valeurs vides");
  ok(api.bpPaymentStatus(100,[{montant:99}],"Envoyée")==="Partiellement payée","99 % non soldé");
  ok(api.bpPaymentStatus(100,[{montant:33.33},{montant:66.67}],"Envoyée")==="Payée","Règlement fractionné au centime");
  ok(api.bpSiteHT(D.chantiers[0])===1000&&api.bpSiteMargin(D.chantiers[0])===500,"Marge HT et main-d’œuvre");
  ok(api.bpSiteHT({id:"s1",devis:1200})===1000&&api.bpSiteHT({id:"unknown",devis:100})===null,"HT historique inféré seulement si cohérent");
  const rows=await api.bpReadAll("devis_docs","owner");ok(rows.length===450&&pageCalls.length===3&&rows[449].id===449,"Pagination 450 lignes");
  const sum=api.bpAssistantSummary();ok(sum.overdue===1&&sum.overdueAmount===1&&sum.sitesLate===1&&sum.stockLow===1&&sum.toOrder===1,"Indicateurs IA réels et solde impayé");
  for(const [m,pattern] of [["commercial","\"quotesWaiting\":1"],["chantier","\"sitesLate\":1"],["admin","\"overdueAmount\":1"],["logistique","\"stockLow\":1"]]){mode=m;ok(api._bpsSystemPrompt().includes(pattern)&&api._bpsSystemPrompt().includes("ne prétends pas exécuter des actions"),"Mode IA "+m)}
  const payload=JSON.stringify({messages:[{role:"user",content:"Test"}]});await api.bpAIRequest({body:payload});ok(calls.length===1&&calls[0][1].headers.Authorization==="Bearer mock-session","Authentification proxy IA");
  token=null;let rejected=false;try{await api.bpAIRequest({body:payload})}catch(e){rejected=true}ok(rejected&&calls.length===1,"Refus IA sans session");
  const fail=await api.saveDevis();ok(fail===null&&closed===0&&api.lines()===1&&D.devis_docs.length===1,"Échec devis : saisie et modal conservées");
  rpcFail=false;const saved=await api.saveDevis();ok(saved?.id==="q2"&&closed===1&&D.devis_docs.length===2&&api.lines()===0&&rpcCalls===2,"Devis transactionnel : succès simulé");
  ok(s.includes("store.get('app_data:'+user+':'+owner)")&&s.includes("a.bp_user===USER.id"),"Isolation cache et file hors ligne (contrôle statique)");
  return passed;
}
runRegression(fs.readFileSync(process.argv[2]||'app.html','utf8')).then(p=>console.log('PASS '+p.length+'\n'+p.join('\n'))).catch(e=>{console.error(e);process.exitCode=1;});
