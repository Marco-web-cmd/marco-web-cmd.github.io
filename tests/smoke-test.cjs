// Static and mocked checks; no network, no real credentials.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(process.argv[2] || 'app.html','utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(m=>m[1]).filter(x=>x.trim());
for(const script of scripts) new vm.Script(script);
assert.equal(scripts.length,2);
assert.equal((html.match(/bpAIRequest\(\{/g)||[]).length,4);
assert.ok(!html.includes('api.anthropic.com'));
assert.ok(!html.includes('BPS_API_KEY'));
const helper = html.match(/async function bpAIRequest\(options\)\s*\{[\s\S]*?\n\}/)[0];
const prompt = html.match(/function _bpsSystemPrompt\(\)\s*\{[\s\S]*?\n\}/)[0];
(async()=>{
 let token='mock-session',calls=[],mode='support';
 const ctx=vm.createContext({SB:{auth:{getSession:async()=>({data:{session:token?{access_token:token}:null}})}},fetch:async(url,options)=>{calls.push({url,options});return {ok:true}},document:{getElementById:()=>({value:mode})},window:{},D:{settings:{trade:'Peinture'},chantiers:[{devis:2000,cout_mat:500}],devis_docs:[{statut:'Envoyé'}],factures_client:[{}],stocks:[{},{}],materiaux:[{}]}});
 vm.runInContext(helper+'\n'+prompt,ctx);
 const payload=JSON.stringify({messages:[{role:'user',content:'Test fictif'}]});
 await ctx.bpAIRequest({body:payload});
 assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/functions/v1/chat-proxy'));assert.equal(calls[0].options.headers.Authorization,'Bearer mock-session');assert.equal(calls[0].options.body,payload);
 token=null;await assert.rejects(()=>ctx.bpAIRequest({body:payload}),/Connectez-vous/);assert.equal(calls.length,1);
 for(const [m,pattern] of [['commercial',/1 devis, 1 envoyés/],['chantier',/2000 EUR/],['admin',/1 factures client/],['logistique',/2 références/]]){mode=m;assert.match(ctx._bpsSystemPrompt(),pattern);assert.match(ctx._bpsSystemPrompt(),/ne prétends pas exécuter des actions/);}
 console.log('PASS: 2 scripts parsed; 4 proxy routes; session propagation; unauthenticated rejection; 4 contextual modes. No live API call.');
})().catch(err=>{console.error(err);process.exitCode=1;});
