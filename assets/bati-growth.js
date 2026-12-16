/* First-party campaign navigation and a local-only margin calculator. No network calls, cookies, or storage. */
(function(root){
 'use strict';
 const navigation=new Set(['/','/app.html','/app.html?intent=signup','/demo.html','/demo.html#devis','/demo.html#chantiers','/demo.html#factures','/rentabilite-chantier.html','/logiciel-peinture-renovation.html','/conseils.html']);
 const allowed=new Set(['instagram','tiktok','youtube','facebook']);
 function campaign(search){
  const q=new URLSearchParams(search),out=new URLSearchParams(),keys=['utm_source','utm_medium','utm_campaign','utm_content'];
  if(keys.some(k=>q.getAll(k).length!==1))return '';
  if(!allowed.has(q.get('utm_source'))||q.get('utm_medium')!=='organic_social'||q.get('utm_campaign')!=='bati_maestro'||!/^episode_[1-9]\d{0,9}$/.test(q.get('utm_content')))return '';
  for(const key of keys)out.set(key,q.get(key));
  return out.toString();
}
 function link(path,search){
  if(!navigation.has(path))return path;
  const c=campaign(search);
  if(!c)return path;
  const [entry,fragment]=path.split('#');
  return entry+(entry.includes('?')?'&':'?')+c+(fragment?'#'+fragment:'');
 }
 function signupMetadata(approved,search){
  if(approved!==true)return null;
  const c=campaign(search);if(!c)return null;
  const q=new URLSearchParams(c);
  return {bp_campaign_source:q.get('utm_source'),bp_campaign_episode:q.get('utm_content'),bp_campaign_optin:true};
 }
 function cents(v){
  if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>10000000||Math.abs(v*100-Math.round(v*100))>0.00001)throw Error('Saisir un montant positif avec deux décimales maximum.');
  return Math.round(v*100);
 }
 function calculate(v){
  const sale=cents(v.sale),materials=cents(v.materials),labor=cents(v.labor),other=cents(v.other),fixed=cents(v.fixed),cost=materials+labor+other,contribution=sale-cost,estimated=contribution-fixed;
  return {sale,cost,contribution,estimated,margin:sale?contribution/sale*100:null,estimatedMargin:sale?estimated/sale*100:null};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={campaign,link,calculate,signupMetadata};
 if(!root.document)return;
 const d=root.document;
 root.BatiCampaign=Object.freeze({signupMetadata});
 const consent=d.getElementById('bp-campaign-consent');
 if(consent&&campaign(root.location.search)){consent.hidden=false;consent.style.display='flex';}
 for(const a of d.querySelectorAll('a[href]')){
  const raw=a.getAttribute('href');
  if(navigation.has(raw))a.setAttribute('href',link(raw,root.location.search));
 }
 const form=d.getElementById('bp-margin-form');
 if(!form)return;
 const currency=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
 const pct=n=>n===null?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(n)+' %';
 function show(){
  try{
   const values={};
   for(const name of ['sale','materials','labor','other','fixed']){
    const field=form.elements[name];if(!field.checkValidity()||field.value.trim()==='')throw Error('Vérifier tous les montants.');
    values[name]=field.valueAsNumber;
   }
   const x=calculate(values);
   for(const key of ['cost','contribution','estimated'])d.getElementById('result-'+key).textContent=currency(x[key]);
   d.getElementById('result-margin').textContent=pct(x.margin);
   d.getElementById('result-estimatedMargin').textContent=pct(x.estimatedMargin);
   d.getElementById('result-error').textContent='';
  }catch(e){for(const key of ['cost','contribution','estimated','margin','estimatedMargin'])d.getElementById('result-'+key).textContent='—';d.getElementById('result-error').textContent=e.message;}
 }
 form.addEventListener('input',show);form.addEventListener('submit',e=>{e.preventDefault();show();});show();
})(typeof window==='undefined'?{}:window);
