const fs=require('node:fs');
const path=require('node:path');
function runTests(app,landing,demo,sw){
 const results=[];function check(name,condition){if(!condition)throw Error(name);results.push(name);}
 const extract=(start,end)=>{let a=app.indexOf(start),b=app.indexOf(end,a+start.length);if(a<0||b<=a)throw Error("missing "+start);return app.slice(a,b);};
 for(const [name,source] of [["app",app],["landing",landing],["demo",demo]]){const scripts=[...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1])&&!/type\s*=\s*["'](?:module|application\/(?:ld\+)?json)["']/i.test(m[1]));for(const m of scripts)new Function(m[2]);check(name+" inline JS syntax",name==="landing"||scripts.length>0);}
 new Function(sw);check("service worker parses",true);
 const {bpInvoiceSummary:S,bpInvoiceBalance:B,bpPaymentStatus:P}=new Function(extract("function bpNumber(","function bpSiteHT(")+"\nreturn {bpInvoiceSummary,bpInvoiceBalance,bpPaymentStatus};")();
 const row=(statut,ttc,payments=[],extra={})=>({statut,total_ttc:ttc,total_ht:ttc/1.2,total_tva:ttc-ttc/1.2,reglements:payments.map(montant=>({montant})),echeance:"2026-11-30",...extra}),d="2026-12-05";
 check("draft and cancelled excluded",S([row("Brouillon",120),row("Annulée",240)],d).gross===0);
 const m=S([row("Envoyée",120),row("Partiellement payée",240,[60]),row("Payée",180)],d);
 check("gross / VAT / net",m.gross===54000&&m.net===45000&&m.vat===9000);
 check("partial payment and paid fallback",m.paid===24000&&m.receivable===30000);
 check("overdue values",m.overdueCount===2&&m.overdueAmount===30000);
 check("due today not overdue",S([row("Envoyée",120,[],{echeance:d})],d).overdueCount===0);
 check("credit not double counted or silently allocated",S([row("Envoyée",120),row("Envoyée",20,[],{type_facture:"Avoir"})],d).gross===10000&&S([row("Envoyée",120),row("Envoyée",20,[],{type_facture:"Avoir"})],d).receivable===12000);
 check("credit has no receivable",B(row("Envoyée",20,[],{type_facture:"Avoir"}))===0);
 check("paid fallback balance",B(row("Payée",120))===0);
 check("payment status transitions",P(120,[{montant:60}],"Envoyée")==="Partiellement payée"&&P(120,[{montant:60},{montant:60}],"Partiellement payée")==="Payée");
 check("cent rounding",S([row("Envoyée",0.1),row("Envoyée",0.2)],d).gross===30);
 const T=new Function(extract("function bpQuoteTransitions(","function cycleDevisStatut(")+"return bpQuoteTransitions")();
 check("quote transitions explicit and accepted terminal",T("Envoyé").join(",")==="Accepté,Refusé"&&T("Accepté").length===0);
 const tabs=new Function("let bpBillingTab='clients';"+extract("function bpBillingTabs()","function bpBillingSelect(")+"return bpBillingTabs;")();
 check("billing four functional tab buttons",["Clients","Achats","Déclarations","Connexion"].every(t=>tabs().includes(">"+t+"</button>")));
 check("mobile billing direct",app.includes("const map = {dashboard:0, chantiers:1, devis:2, facturation:3}"));
 const demoOpener=app.match(/(?:async )?function loadDemoData\(\)\s*\{[^}]*\}/)?.[0]||"";
 check("demo opener no writes",demoOpener.includes("/demo.html")&&!demoOpener.includes(".insert("));
 const pricing=landing.match(/<section id="pricing"[\s\S]*?<\/section>/)?.[0]||"";
 check("single Intégral price", (pricing.match(/class="price"/g)||[]).length===1
   && /class="price">29,90 € <small>\/ mois<\/small>/.test(pricing));
 check("trial without card",pricing.includes("30 jours gratuits sans carte bancaire"));
 check("trial opens signup",pricing.includes('href="/app.html?intent=signup"'));
 class E{constructor(tag){this.tagName=tag;this.children=[];this.textContent="";this.attrs={};}append(...a){this.children.push(...a)}replaceChildren(){this.children=[]}setAttribute(k,v){this.attrs[k]=v}}
 const dom=Object.fromEntries(["view","feedback","nav","reset"].map(k=>[k,new E("div")]));
 const document={getElementById:k=>dom[k],createElement:k=>new E(k)};
 const demoCode=demo.match(/<script>([\s\S]*?)<\/script>/)[1];
 check("demo no external writes",!/\bfetch\s*\(|supabase|localStorage|sessionStorage|XMLHttpRequest|sendBeacon/i.test(demoCode));
 const api=new Function("document","FormData",demoCode+"\nreturn {state:()=>d};")(document,class{get(k){return k==="title"?"Test démo":"1000";}});
 const find=(el,p)=>p(el)?el:el.children.map(x=>find(x,p)).find(Boolean);
 const nav=(name)=>find(dom.nav,x=>x.tagName==="button"&&x.textContent===name).onclick();
 nav("Chantiers");find(dom.view,x=>x.tagName==="button"&&x.textContent==="Avancement +10 %").onclick();check("demo site progress interaction",api.state().sites[0].progress===75);
 nav("Factures");find(dom.view,x=>x.tagName==="button"&&x.textContent.includes("Régler 500")).onclick();check("demo payment interaction",api.state().invoices[0].paid===1700);
 nav("Devis");find(dom.view,x=>x.tagName==="button"&&x.textContent.includes("Accepter")).onclick();check("demo quote status interaction",api.state().quotes[0].status==="Accepté");
 find(dom.view,x=>x.tagName==="form").onsubmit({preventDefault(){}});check("demo quote creation interaction",api.state().quotes.length===3&&api.state().quotes[2].amount===1000);
 nav("Stock");find(dom.view,x=>x.tagName==="button"&&x.textContent==="Entrée +5").onclick();check("demo stock interaction",api.state().stock[0].qty===7);
 dom.reset.onclick();check("demo reset",api.state().invoices[0].paid===1200&&api.state().quotes.length===2&&api.state().sites[0].progress===65);
 return results;
}
const root=path.join(__dirname,'..');
const results=runTests(...['app.html','index.html','demo.html','sw.js'].map(p=>fs.readFileSync(path.join(root,p),'utf8')));
console.log(results.length+' tests passed\n'+results.join('\n'));
