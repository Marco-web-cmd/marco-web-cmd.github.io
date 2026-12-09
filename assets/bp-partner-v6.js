/* Partner pilot: referral is optional self-declared attribution, never an authorization. */
(function(root){
'use strict';
const valid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
function code(search){const q=new URLSearchParams(search),v=q.getAll('bp_ref');return v.length===1&&valid(v[0])?v[0]:null;}
function metadata(consent,search){const c=code(search);return consent===true&&c?{bp_partner_code:c,bp_partner_optin:true}:null;}
if(typeof module!=='undefined'&&module.exports)module.exports={code,metadata};
if(!root.document)return;
root.BPReferral=Object.freeze({code,metadata});
const d=root.document,el=id=>d.getElementById(id);
const consent=el('bp-partner-consent');if(consent&&code(root.location.search)){consent.hidden=false;consent.style.display='flex';}
if(!el('bp-partner-auth'))return;
const key=el('bp-anon').content,url='https://zewyecoxpmycqdziuqzc.supabase.co';
const sb=root.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit',storageKey:'batipilot_auth_v1',storage:root.localStorage}});
let busy=false,generation=0;
const status=s=>el('bp-partner-status').textContent=s;
async function api(action,payload={}){
 const gen=generation,{data,error}=await sb.auth.getSession();if(error||!data.session)throw Error('Connectez-vous avec une adresse vérifiée.');
 const r=await fetch(url+'/functions/v1/bp-partner',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,payload}),signal:AbortSignal.timeout(15000)});
 const body=await r.json();if(gen!==generation)throw Error('Session modifiée.');if(!r.ok||!body.ok)throw Error(body.error==='VERIFIED_ACCOUNT_REQUIRED'?'Confirmez votre adresse e-mail.':'Opération non confirmée.');return body;
}
async function guard(fn){if(busy)return;busy=true;try{await fn()}catch(e){status(e.message||'Opération non confirmée.')}finally{busy=false;}}
async function refresh(){
 generation++;el('bp-partner-profile').replaceChildren();el('bp-partner-link').hidden=true;el('bp-partner-apply').hidden=true;const {data,error}=await sb.auth.getUser();
 if(error||!data.user){el('bp-partner-auth').hidden=false;el('bp-partner-private').hidden=true;status('Connectez-vous ou créez votre compte.');return;}
 el('bp-partner-auth').hidden=true;el('bp-partner-private').hidden=false;if(!data.user.email_confirmed_at){status('Confirmez votre adresse e-mail.');return;}
 const r=await api('status');if(!r.profile){el('bp-partner-apply').hidden=false;status('Vous pouvez déposer votre candidature.');return;}
 const p=r.profile,x=el('bp-partner-profile'),h=d.createElement('h2');h.textContent=p.company;x.append(h);const a=d.createElement('p');a.textContent='État : '+({pending:'en attente de validation',active:'actif',suspended:'suspendu'}[p.state]||'non confirmé');x.append(a);
 const b=d.createElement('p');b.textContent=p.confirmed_accounts+' compte(s) confirmé(s) attribué(s) · '+p.linked_active_subscriptions+' abonnement(s) actif(s) lié(s). Attribution déclarative, pas une preuve de revenu ou de causalité.';x.append(b);
 if(p.state==='active'&&valid(p.code)){el('bp-partner-link').hidden=false;el('bp-partner-refurl').value='https://bati-pilot.fr/app.html?bp_ref='+p.code;}
 status('Données actualisées. Aucun système de commission activé.');
}
el('bp-partner-auth').addEventListener('submit',e=>{e.preventDefault();guard(async()=>{const f=e.currentTarget,{error}=await sb.auth.signInWithPassword({email:f.elements.email.value.trim(),password:f.elements.password.value});f.elements.password.value='';if(error)throw Error('Connexion impossible.');await refresh();})});
el('bp-partner-register').onclick=()=>guard(async()=>{const f=el('bp-partner-auth');if(!f.checkValidity())return f.reportValidity();const {error}=await sb.auth.signUp({email:f.elements.email.value.trim(),password:f.elements.password.value,options:{emailRedirectTo:'https://bati-pilot.fr/espace-partenaire.html'}});f.elements.password.value='';if(error)throw Error('Inscription non confirmée.');status('Vérifiez votre boîte e-mail pour confirmer le compte.');});
el('bp-partner-apply').addEventListener('submit',e=>{e.preventDefault();guard(async()=>{const f=e.currentTarget;if(!f.elements.confirm.checked)return;await api('apply',{company:f.elements.company.value.trim(),kind:f.elements.kind.value,confirm:'PILOT_NO_COMMISSION'});await refresh();status('Candidature enregistrée. Elle doit être validée avant activation du lien.');});});
el('bp-partner-refresh').onclick=()=>guard(refresh);
el('bp-partner-logout').onclick=()=>guard(async()=>{generation++;await sb.auth.signOut({scope:'local'});await refresh();});
el('bp-partner-copy').onclick=()=>guard(async()=>{if(el('bp-partner-link').hidden)return;await navigator.clipboard.writeText(el('bp-partner-refurl').value);status('Lien copié.');});
el('bp-partner-withdraw').onclick=()=>guard(async()=>{if(!root.confirm('Retirer l’attribution de votre inscription à un partenaire ?'))return;await api('withdraw_attribution');status('Attribution retirée. Aucune réattribution automatique.');});
sb.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){generation++;el('bp-partner-profile').replaceChildren();el('bp-partner-link').hidden=true;el('bp-partner-private').hidden=true;el('bp-partner-auth').hidden=false;}});
guard(refresh);
})(typeof window==='undefined'?{}:window);
