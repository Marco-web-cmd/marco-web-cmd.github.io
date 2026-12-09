/* BatiPilot public helpers: deterministic local tools + explicit, aggregate-only measurement. */
(function(root){
'use strict';
const allowed=new Set(['direct','instagram','facebook','tiktok','youtube','search','linkedin','partner','other']);
const source=q=>{const p=new URLSearchParams(q);const vals=p.getAll('utm_source');return vals.length===1&&allowed.has(vals[0])?vals[0]:vals.length?'other':'direct'};
const keys=['identity','pa','receive','issue','accountant'];
function diagnostic(v){
 if(!['micro','pme','eti','unknown'].includes(v.size)||!['vat','franchise','exempt','unknown'].includes(v.tax)||!['b2b','b2c','mixed','international','unknown'].includes(v.clients))throw Error('Complétez votre situation.');
 const yes=keys.filter(k=>v[k]===true),todo=[];
 const scope=['vat','franchise'].includes(v.tax);
 const unknown=v.tax==='exempt'||v.tax==='unknown'||v.size==='unknown';
 if(unknown)todo.push('Faire confirmer le champ de la réforme et la taille de l’entreprise par votre expert-comptable ou la DGFiP.');
 if(scope){todo.push('Réception : depuis le 1er septembre 2026 pour les entreprises assujetties concernées.');todo.push('Émission et e-reporting : '+(v.size==='eti'?'depuis le 1er septembre 2026 pour les grandes entreprises et ETI.':v.size==='unknown'?'échéance à confirmer selon la taille de l’entreprise.':'à partir du 1er septembre 2027 pour les PME et microentreprises concernées.'));if(v.tax==='franchise')todo.push('La franchise en base de TVA ne dispense pas de la réforme.');}
 if(scope&&['b2b','mixed'].includes(v.clients))todo.push('Prévoir les factures électroniques pour les transactions B2B domestiques dans le champ.');
 if(scope&&['b2c','mixed','international'].includes(v.clients))todo.push('Faire vérifier le e-reporting des transactions et des paiements selon la nature des opérations.');
 if(!v.identity)todo.push('Vérifier SIREN, SIRET, adresse et informations fiscales.');
 if(!v.pa)todo.push('Choisir une plateforme agréée et organiser le raccordement.');
 if(!v.receive)todo.push('Tester la réception et le traitement d’une facture fournisseur.');
 if(!v.issue)todo.push('Préparer les formats, statuts, corrections et cas BTP avec votre prestataire.');
 if(!v.accountant)todo.push('Définir les échanges avec votre comptable : pièces, paiements et responsabilité des transmissions.');
 if(yes.length===5)todo.push('Faire valider un parcours réel avec votre prestataire et votre comptable; ces réponses ne constituent pas une certification.');
 return {done:yes.length,total:keys.length,scope,unknown,todo};
}
function estimate(v){
 for(const k of ['surface','layers','coverage','laborHours','hourCost','materialUnit','other','overhead','margin','team'])if(!Number.isFinite(v[k])||v[k]<0||v[k]>10000000)throw Error('Vérifiez les valeurs numériques.');
 if(v.surface<=0||v.layers<=0||v.coverage<=0||v.team<1||v.margin>=100||v.overhead>1000)throw Error('Surface, rendement et équipe positifs; marge inférieure à 100 %.');
 const qty=v.surface*v.layers/v.coverage,material=qty*v.materialUnit,labor=v.laborHours*v.hourCost,direct=material+labor+v.other,overheads=direct*v.overhead/100,cost=direct+overheads,sale=cost/(1-v.margin/100);
 return {qty,material,labor,direct,overheads,cost,sale,profit:sale-cost,days:v.laborHours/(7*v.team)};
}
function csvCell(v){let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
if(typeof module!=='undefined'&&module.exports)module.exports={diagnostic,estimate,source,csvCell};
if(!root.document)return;
const d=root.document,page=d.body.dataset.bpPage;
let consent=false;const sent=new Set();const api='https://zewyecoxpmycqdziuqzc.supabase.co/functions/v1/bp-growth-events';
function event(name){if(!consent||!page||sent.has(name))return;sent.add(name);fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({page,event:name,source:source(root.location.search),consent:true}),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)sent.delete(name)}).catch(()=>sent.delete(name));}
root.BPMeasure=Object.freeze({event});
const box=d.getElementById('bp-measure-consent');
if(box)box.addEventListener('change',()=>{consent=box.checked;if(consent)event('page_view')});
for(const a of d.querySelectorAll('a[data-bp-event]'))a.addEventListener('click',()=>event(a.dataset.bpEvent));
const q=new URLSearchParams(root.location.search),valid=q.getAll('utm_source').length===1&&q.getAll('utm_medium').length===1&&q.getAll('utm_campaign').length===1&&q.getAll('utm_content').length===1&&['instagram','facebook','youtube','tiktok'].includes(q.get('utm_source'))&&q.get('utm_medium')==='organic_social'&&q.get('utm_campaign')==='bati_maestro'&&/^episode_[1-9]\d{0,9}$/.test(q.get('utm_content'));
if(valid){const out=new URLSearchParams();for(const k of ['utm_source','utm_medium','utm_campaign','utm_content'])out.set(k,q.get(k));for(const a of d.querySelectorAll('a[href]')){const path=a.getAttribute('href');if(['/diagnostic-facturation-electronique.html','/partenaires.html','/chantier-intelligent.html','/migration.html'].includes(path))a.href=path+'?'+out;}}
const form=d.getElementById('bp-diagnostic');let report='';
function download(name,text){const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=d.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);event('download');}
if(form){form.addEventListener('submit',e=>{e.preventDefault();try{const v={};for(const k of ['size','tax','clients'])v[k]=form.elements[k].value;for(const k of keys)v[k]=form.elements[k].checked;const r=diagnostic(v);d.getElementById('bp-score').textContent=r.done+' / '+r.total+' étapes déclarées';d.getElementById('bp-progress').value=r.done;report='Diagnostic BatiPilot — préparation déclarative\n'+r.done+'/'+r.total+' étapes déclarées\n\n'+r.todo.map(s=>'• '+s).join('\n')+'\n\nInformation générale, non certification. Source : impots.gouv.fr, vérifiée le 9 décembre 2026.';d.getElementById('bp-result').textContent=report;d.getElementById('bp-result-box').hidden=false;d.getElementById('bp-result-box').scrollIntoView({block:'start'});event('diagnostic_complete')}catch(err){d.getElementById('bp-result').textContent=err.message;d.getElementById('bp-result-box').hidden=false;}});d.getElementById('bp-download').addEventListener('click',()=>{if(report)download('diagnostic-batipilot.txt',report)});}
const estimator=d.getElementById('bp-estimate');
if(estimator){estimator.addEventListener('submit',e=>{e.preventDefault();try{const v={};for(const k of ['surface','layers','coverage','laborHours','hourCost','materialUnit','other','overhead','margin','team'])v[k]=estimator.elements[k].valueAsNumber;const r=estimate(v),money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n),num=n=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n);report='Estimation indicative — peinture\nSurface saisie : '+num(v.surface)+' m²\nProduit : '+num(r.qty)+' L\nMatériaux : '+money(r.material)+'\nMain-d’œuvre : '+money(r.labor)+'\nDéboursé sec : '+money(r.direct)+'\nFrais généraux : '+money(r.overheads)+'\nCoût estimé : '+money(r.cost)+'\nPrix de vente HT indicatif : '+money(r.sale)+'\nMarge sur vente : '+money(r.profit)+'\nDurée théorique à 7 h/j : '+num(r.days)+' jours\n\nHypothèses fournies par vous; vérifier supports, pertes, temps, TVA et conditions de chantier avant devis.';d.getElementById('bp-result').textContent=report;d.getElementById('bp-result-box').hidden=false;event('estimate_complete')}catch(err){d.getElementById('bp-result').textContent=err.message;d.getElementById('bp-result-box').hidden=false;}});d.getElementById('bp-download').addEventListener('click',()=>{if(report)download('estimation-chantier.txt',report)});}
const contact=d.getElementById('bp-partner-form');if(contact)contact.addEventListener('submit',e=>{e.preventDefault();const company=contact.elements.company.value.trim(),type=contact.elements.type.value,need=contact.elements.need.value.trim();if(!company||!need)return;const body='Bonjour,\n\nJe souhaite échanger au sujet du programme partenaire BatiPilot.\nStructure : '+company+'\nProfil : '+type+'\nBesoin : '+need+'\n\nCordialement';event('partner_contact');root.location.href='mailto:contact@bati-pilot.fr?subject='+encodeURIComponent('Demande de partenariat BatiPilot')+'&body='+encodeURIComponent(body);d.getElementById('bp-contact-status').textContent='Votre logiciel de messagerie s’ouvre. Envoyez le message pour transmettre votre demande; rien n’a été envoyé automatiquement.'});
})(typeof window==='undefined'?{}:window);
