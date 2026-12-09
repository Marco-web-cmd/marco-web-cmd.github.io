/* Mission 48 — local operational checklist. No persisted answers or identifying data. */
(function(root){
'use strict';
const tasks=[
{id:'reception',label:'Vérifier la réception des factures fournisseurs',role:'Dirigeant',deadline:'Dès maintenant',proof:'Plateforme agréée choisie, annuaire vérifié, réception testée avec un fournisseur.'},
{id:'identite',label:'Contrôler les identifiants de facturation',role:'Administration',deadline:'Avant les premiers essais',proof:'SIREN/SIRET et coordonnées à jour, données clients professionnels contrôlées.'},
{id:'flux',label:'Cartographier les flux clients',role:'Comptable',deadline:'Avant les essais d’émission',proof:'Liste des opérations B2B françaises, particuliers et international; périmètre validé.'},
{id:'situations',label:'Préparer les cas spécifiques du bâtiment',role:'Administration',deadline:'Avant le 1er septembre 2027',proof:'Exemples d’acompte, situation, solde, avoir, sous-traitance et TVA à valider avec le prestataire.'},
{id:'paiements',label:'Organiser le suivi des encaissements',role:'Comptable',deadline:'Avant les essais de transmission',proof:'Dates et montants des règlements rapprochés; obligations d’e-reporting à confirmer.'},
{id:'equipe',label:'Définir les responsabilités et traiter les rejets',role:'Dirigeant',deadline:'Avant mise en service',proof:'Procédure de contrôle, traitement des erreurs, archivage et accès comptable.'},
{id:'recette',label:'Faire une recette autorisée de bout en bout',role:'Prestataire et comptable',deadline:'Avant l’échéance applicable',proof:'Émission, réception, statuts et corrections vérifiés; aucun document fictif en production.'}
];
const roles=['Dirigeant','Administration','Comptable','Prestataire','Prestataire et comptable'];
const statuses=['À faire','En cours','À vérifier','Validé'];
function plan(values){
 return tasks.map(t=>{
  const v=values[t.id]||{};
  if(!roles.includes(v.role)||!statuses.includes(v.status)||typeof v.date!=='string'||(v.date&&!/^\d{4}-\d{2}-\d{2}$/.test(v.date)))throw Error('Paramètres de suivi invalides.');
  return {...t,role:v.role,status:v.status,date:v.date||t.deadline};
 });
}
const cell=x=>'"'+String(x??'').replace(/^[\s]*[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
function csv(rows){return '\uFEFF'+[['Action','Responsable','Échéance','Statut','Preuve attendue'],...rows.map(r=>[r.label,r.role,r.date,r.status,r.proof])].map(r=>r.map(cell).join(';')).join('\r\n');}
if(typeof module!=='undefined'&&module.exports)module.exports={tasks,roles,statuses,plan,csv};
if(!root.document)return;
const d=root.document,host=d.getElementById('bp-checklist-rows');
if(!host)return;
function select(id,options,initial,label){const s=d.createElement('select');s.id=id;s.setAttribute('aria-label',label);for(const v of options){const o=d.createElement('option');o.value=v;o.textContent=v;s.append(o);}s.value=initial;return s;}
for(const t of tasks){const box=d.createElement('section');box.className='card';const h=d.createElement('h3');h.textContent=t.label;const p=d.createElement('p');p.textContent='Preuve attendue : '+t.proof;box.append(h,p);const g=d.createElement('div');g.className='grid';const s=select(t.id+'-role',roles,t.role,'Responsable : '+t.label),stat=select(t.id+'-status',statuses,'À faire','Statut : '+t.label),date=d.createElement('input');date.type='date';date.id=t.id+'-date';date.setAttribute('aria-label','Échéance : '+t.label);
for(const [label,e] of [['Responsable',s],['Statut',stat],['Date cible (sinon '+t.deadline+')',date]]){const c=d.createElement('div'),l=d.createElement('label');l.htmlFor=e.id;l.textContent=label;c.append(l,e);g.append(c);}box.append(g);host.append(box);}
function data(){return plan(Object.fromEntries(tasks.map(t=>[t.id,{role:d.getElementById(t.id+'-role').value,status:d.getElementById(t.id+'-status').value,date:d.getElementById(t.id+'-date').value}])));}
function refresh(){const r=data();d.getElementById('bp-checklist-progress').textContent=r.filter(t=>t.status==='Validé').length+' / '+r.length+' actions déclarées validées';}
host.addEventListener('change',refresh);refresh();
d.getElementById('bp-checklist-export').onclick=()=>{try{const u=URL.createObjectURL(new Blob([csv(data())],{type:'text/csv;charset=utf-8'}));const a=d.createElement('a');a.href=u;a.download='plan-preparation-facturation-btp.csv';d.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);root.BPMeasure?.event('checklist_export');}catch(e){d.getElementById('bp-checklist-progress').textContent=e.message;}};
d.getElementById('bp-checklist-print').onclick=()=>root.print();
})(typeof window==='undefined'?{}:window);
