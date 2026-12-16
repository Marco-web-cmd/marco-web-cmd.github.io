/* UX contract: no new feature should crowd the primary navigation. */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
test('public navigation retains four primary entries and the trial CTA',()=>{
 const s=read('index.html'),n=s.match(/<div class="nav-links" id="nav-links">([\s\S]*?)<\/div>/);
 a.ok(n);a.ok((n[1].match(/<a\b/g)||[]).length<=4);
 for(const target of ['#features','/diagnostic-facturation-electronique.html','#pricing','/demo.html'])a.ok(n[1].includes('href="'+target+'"'));
 a.ok(s.includes('Démarrer mon essai gratuit'));
});
test('dashboard keeps daily actions prominent and advanced tools on demand',()=>{
 const s=read('app.html'),i=s.indexOf('function pgDashboardPro(){'),j=s.indexOf('\nfunction ',i+10),d=s.slice(i,j);
 a.ok(i>=0&&j>i);
 for(const text of ['greeting+bpGettingStarted()+kpis','priority+panel','Chantiers en cours',"collapsed('Facturation · vue détaillée'","collapsed('Derniers devis'","collapsed('Ressources et outils'"])a.ok(d.includes(text),text);
 for(const url of ['/espace-comptable.html','/espace-partenaire.html','/migration.html'])a.ok(d.includes(url));
 a.ok(s.includes('if(done===4)return'));
});
test('technical chantier tools are progressive, with three main steps',()=>{
 const s=read('assets/bp-chantier-draft-v54.js');
 a.equal((s.match(/class="bp-wizard-title"/g)||[]).length,3);
 for(const label of ['Proposer des prestations avec l’IA','Lire un plan ou un CCTP','Coûts et marge','Bibliothèque, matériaux et planning'])a.ok(s.includes("disclosure('"+label));
 a.ok(s.includes('BPCad.mount'));a.ok(s.includes('BPDocumentRead.mount'));
});
test('CAD heavy runtime is not loaded by the home page or precached',()=>{
 const home=read('index.html'),app=read('app.html'),sw=read('sw.js'),ui=read('assets/bp-cad-ui.js');
 for(const s of [home,app,sw]){a.ok(!s.includes('dwgdxf_bg.wasm'));a.ok(!s.includes('cdn.jsdelivr.net/npm/dwgdxf'));}
 a.ok(ui.includes("new Worker('/assets/bp-cad-worker.js'"));a.ok(ui.includes('45000'));a.ok(ui.includes('worker.terminate()'));
});
test('direct form handlers in app.html have a declaration',()=>{
  const html=read('app.html');
  const handlers=new Set([...html.matchAll(/on(?:click|input|change)="([^"]+)"/g)]
    .flatMap(row=>[...row[1].matchAll(/(?:^|;)\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g)].map(call=>call[1])));
  const declarations=new Set([...html.matchAll(/(?:function\s+|window\.)(\w+)\b|(?:var|const|let)\s+([\w$]+)\s*=/g)]
    .map(row=>row[1]||row[2]));
  a.ok(handlers.has('printBon')&&handlers.has('ctSaveNote'));
  a.deepEqual([...handlers].filter(name=>name!=='if'&&!declarations.has(name)),[]);
});
