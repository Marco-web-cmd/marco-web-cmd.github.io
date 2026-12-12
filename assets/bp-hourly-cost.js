/* BatiPilot hourly cost estimator: local calculations only. */
(function(root){'use strict';
function calculate(v){
 const vals=["pay","fixed","other","hours","margin"];
 if(vals.some(k=>typeof v[k]!=="number"||!Number.isFinite(v[k])||v[k]<0||v[k]>10000000))throw Error("Vérifiez les valeurs saisies.");
 if(v.hours<=0||v.hours>744)throw Error("Saisissez un nombre d’heures facturables entre 1 et 744.");
 if(v.hours<1||v.margin>=100)throw Error("La marge doit être inférieure à 100 %.");
 const cost=(v.pay+v.fixed+v.other)/v.hours;
 return {cost,rate:cost/(1-v.margin/100)};
}
if(typeof module!=='undefined'&&module.exports)module.exports={calculate};
if(root.document)root.BatiPilotHourlyCost=Object.freeze({calculate});
if(!root.document)return;
const d=root.document,f=d.getElementById('bp-hourly');if(!f)return;
const currency=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n);
function show(){try{const v={};for(const k of ['pay','fixed','other','hours','margin']){const el=f.elements[k];if(!el.checkValidity()||el.value==='')throw Error('Complétez les champs avec des valeurs valides.');v[k]=el.valueAsNumber;}const x=calculate(v);d.getElementById('cost').textContent=currency(x.cost);d.getElementById('rate').textContent=currency(x.rate);d.getElementById('error').textContent='';}catch(e){d.getElementById('cost').textContent='—';d.getElementById('rate').textContent='—';d.getElementById('error').textContent=e.message;}}
f.addEventListener('input',show);f.addEventListener('submit',e=>{e.preventDefault();show();});show();
})(typeof window==='undefined'?{}:window);
