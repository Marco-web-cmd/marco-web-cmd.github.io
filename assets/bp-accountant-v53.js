/* BatiPilot accountant portal: verified session, bounded read-only reports, no local data persistence. */
(function(root){
'use strict';
function csvCell(v){if(typeof v==='number'&&Number.isFinite(v))return String(v);let s=v===null||v===undefined?'':String(v);if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
const sales=['numero','date','echeance','client','total_ht','total_tva','total_ttc','statut','type_facture'];
const costs=['numero','date','fournisseur','montant','categorie','payee'];
const payments=['facture','date','montant','mode'];
function csv(rows,cols){return '\ufeff'+cols.map(csvCell).join(';')+'\r\n'+rows.map(r=>cols.map(k=>csvCell(r[k])).join(';')).join('\r\n');}
function period(a,b){return /^\d{4}-\d{2}-\d{2}$/.test(a)&&/^\d{4}-\d{2}-\d{2}$/.test(b)&&Date.parse(b)>=Date.parse(a)&&(Date.parse(b)-Date.parse(a))/86400000<=366;}
if(typeof module!=='undefined'&&module.exports)module.exports={csvCell,csv,period,sales,costs,payments};
if(!root.document)return;
const d=root.document,$=id=>d.getElementById(id);
const url='https://zewyecoxpmycqdziuqzc.supabase.co',key=$('bp-anon').content;
const sb=root.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit',storageKey:'batipilot_auth_v1',storage:root.localStorage}});
let generation=0,activeGrant=null,busy=false;
const errors={LOGIN_REQUIRED:'Connectez-vous.',VERIFIED_ACCOUNT_REQUIRED:'Confirmez votre adresse e-mail.',OWNER_REQUIRED:'Le titulaire de l’entreprise doit créer l’invitation.',NOT_AUTHORIZED:'Accès absent, expiré ou révoqué.',INVALID_INVITATION:'Vérifiez l’adresse et l’autorisation.',LIMIT_REACHED:'Limite de dix accès en cours.',NARROW_PERIOD:'Trop de documents : sélectionnez une période plus courte.',INVALID_PERIOD:'Période invalide (366 jours maximum).',UNAVAILABLE:'Service temporairement indisponible.'};
function status(s){$('bp-status').textContent=s;}
function el(tag,txt){const node=d.createElement(tag);if(txt!==undefined)node.textContent=txt;return node;}
function btn(text,fn){const b=el('button',text);b.type='button';b.className='secondary';b.addEventListener('click',()=>guard(fn));return b;}
function clearReport(){activeGrant=null;$('bp-report').hidden=true;$('bp-report-data').replaceChildren();$('bp-report-title').textContent='Documents';}
async function rpc(action,payload={}){
 const gen=generation,{data,error}=await sb.auth.getSession();if(error||!data.session)throw Error('Connectez-vous.');
 const r=await fetch(url+'/functions/v1/bp-accountant',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,payload}),signal:AbortSignal.timeout(action==='invite'?45000:15000)});
 const body=await r.json();if(gen!==generation)throw Error('Session modifiée.');if(!r.ok||!body.ok)throw Error(errors[body.error]||'Opération non confirmée.');return body;
}
async function guard(fn){if(busy)return;busy=true;try{await fn()}catch(e){status(e.message||'Opération non confirmée.')}finally{busy=false;}}
function row(parent,txt){const x=el('div');x.className='card';x.append(el('strong',txt));parent.append(x);return x;}
function dateText(s){return s?new Date(s).toLocaleString('fr-FR'):'—'}
async function refresh(){
 generation++;clearReport();const {data,error}=await sb.auth.getUser();
 $('bp-owned').replaceChildren();$('bp-received').replaceChildren();
 if(error||!data.user){$('bp-login').hidden=false;$('bp-private').hidden=true;status('Connectez-vous avec une adresse vérifiée.');return;}
 $('bp-login').hidden=true;$('bp-private').hidden=false;$('bp-invite').hidden=true;
 if(!data.user.email_confirmed_at){status('Confirmez votre adresse e-mail pour accéder au portail.');return;}
 const r=await rpc('list');$('bp-invite').hidden=!r.can_invite;
 if(!r.owned.length)$('bp-owned').append(el('p','Aucun accès créé.'));
 for(const g of r.owned){const x=row($('bp-owned'),g.invited_email);x.append(el('p',({pending:'En attente',active:'Actif',revoked:'Révoqué'})[g.state]+' · '+dateText(g.updated_at)));
 if(g.state!=='revoked')x.append(btn('Révoquer',async()=>{if(!root.confirm('Retirer cet accès aux documents ?'))return;await rpc('revoke',{id:g.id});await refresh();status('Accès révoqué.');}));
 x.append(btn('Journal',async()=>{const a=await rpc('audit',{id:g.id});const t=el('pre',a.events.map(v=>v.action+' · '+dateText(v.at)).join('\n')||'Aucun événement');t.style.whiteSpace='pre-wrap';x.append(t);}));
 }
 if(!r.received.length)$('bp-received').append(el('p','Aucune invitation ni entreprise autorisée pour cette adresse.'));
 for(const g of r.received){const x=row($('bp-received'),g.company);x.append(el('p',g.state==='pending'?'Invitation en attente · expire '+dateText(g.expires_at):'Lecture seule autorisée'));
 if(g.state==='pending')x.append(btn('Accepter',async()=>{if(!root.confirm('Accepter l’accès en lecture aux données de gestion de cette entreprise ?'))return;await rpc('accept',{id:g.id});await refresh();status('Invitation acceptée.');}));
 else{x.append(btn('Consulter',async()=>{activeGrant={id:g.id,company:g.company};$('bp-report').hidden=false;$('bp-report-title').textContent='Documents · '+g.company;await showReport(false);}));
 x.append(btn('Quitter le dossier',async()=>{if(!root.confirm('Renoncer à cet accès ?'))return;await rpc('revoke',{id:g.id});await refresh();}));}
 }
 status('Données d’accès actualisées.');
}
function table(container,title,rows,cols){container.append(el('h3',title+' · '+rows.length+' document(s)'));if(!rows.length){container.append(el('p','Aucun document sur cette période.'));return;}const wrap=el('div');wrap.className='scroll';const tab=el('table'),head=el('tr');for(const k of cols)head.append(el('th',k));tab.append(head);for(const r of rows){const tr=el('tr');for(const k of cols)tr.append(el('td',r[k]===null||r[k]===undefined?'—':String(r[k])));tab.append(tr);}wrap.append(tab);container.append(wrap);}
function download(name,content){const a=el('a');const u=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);}
async function showReport(exportType){if(!activeGrant)throw Error('Choisissez une entreprise.');const g=activeGrant,from=$('bp-from').value,to=$('bp-to').value;if(!period(from,to))throw Error('Choisissez une période valide (366 jours maximum).');$('bp-report-data').replaceChildren();const r=await rpc('report',{id:g.id,from,to,export:!!exportType});if(activeGrant?.id!==g.id)return;const data=$('bp-report-data');data.append(el('p',r.pa_connected?'Un raccordement PA est enregistré. Sa validation réelle doit être vérifiée.':'Aucun raccordement PA enregistré.'));table(data,'Factures clients',r.outgoing,sales);table(data,'Dépenses fournisseurs',r.incoming,costs);if($('bp-export-payments'))$('bp-export-payments').hidden=!r.payments_authorized;if(r.payments_authorized)table(data,'Règlements enregistrés (date de paiement)',r.payments||[],payments);if(exportType==='reglements'&&!r.payments_authorized)throw Error('Autorisation règlements non accordée.');if(exportType)download('batipilot-'+exportType+'-'+from+'-'+to+'.csv',exportType==='ventes'?csv(r.outgoing,sales):exportType==='reglements'?csv(r.payments||[],payments):csv(r.incoming,costs));status('Lecture autorisée; accès journalisé. Export de gestion, pas FEC réglementaire.');}
$('bp-auth').addEventListener('submit',e=>{e.preventDefault();guard(async()=>{const f=e.currentTarget,mail=f.elements.email.value.trim(),password=f.elements.password.value;const {error}=await sb.auth.signInWithPassword({email:mail,password});f.elements.password.value='';if(error)throw Error('Connexion impossible. Vérifiez vos identifiants et la confirmation de votre adresse.');await refresh();})});
$('bp-register').addEventListener('click',()=>guard(async()=>{const f=$('bp-auth');if(!f.checkValidity())return f.reportValidity();const {error}=await sb.auth.signUp({email:f.elements.email.value.trim(),password:f.elements.password.value,options:{emailRedirectTo:'https://bati-pilot.fr/espace-comptable.html'}});f.elements.password.value='';if(error)throw Error('Inscription non confirmée.');status('Vérifiez votre boîte e-mail pour confirmer votre compte. Aucun abonnement n’est requis pour consulter les dossiers autorisés.');}));
$('bp-logout').addEventListener('click',()=>guard(async()=>{generation++;clearReport();await sb.auth.signOut({scope:'local'});await refresh();}));
$('bp-refresh').addEventListener('click',()=>guard(refresh));
$('bp-invite').addEventListener('submit',e=>{e.preventDefault();guard(async()=>{const f=e.currentTarget;if(!f.elements.confirm.checked)return;const email=f.elements.email.value.trim();const scope2=!!f.elements.send_email,send_email=scope2&&f.elements.send_email.checked;const result=await rpc('invite',{email,confirm:scope2?'AUTHORIZE_READ_ONLY_FINANCE_AND_PAYMENTS':'AUTHORIZE_READ_ONLY_FINANCE',send_email});f.reset();await refresh();status(result.notification==='accepted'?'Invitation enregistrée et e-mail accepté par le prestataire (livraison non confirmée).':send_email?'Invitation enregistrée. Envoi non confirmé ou limité; communiquez le lien manuellement, sans répéter la demande.':'Invitation enregistrée. Communiquez le lien bati-pilot.fr/espace-comptable.html au comptable.');});});
$('bp-read').addEventListener('click',()=>guard(()=>showReport(false)));
$('bp-export-sales').addEventListener('click',()=>guard(()=>showReport('ventes')));
$('bp-export-costs').addEventListener('click',()=>guard(()=>showReport('achats')));
$('bp-export-payments')?.addEventListener('click',()=>guard(()=>showReport('reglements')));
const today=new Date(),dateISO=d=>d.toISOString().slice(0,10);$('bp-to').value=dateISO(today);$('bp-from').value=dateISO(new Date(Date.UTC(today.getFullYear(),today.getMonth(),1)));
sb.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){generation++;clearReport();$('bp-owned').replaceChildren();$('bp-received').replaceChildren();$('bp-private').hidden=true;$('bp-login').hidden=false;}});
guard(refresh);
})(typeof window==='undefined'?{}:window);
