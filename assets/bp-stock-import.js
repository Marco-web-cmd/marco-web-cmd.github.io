/* Stock import, bounded CSV/JSON mapping, no overwrite. */
(function(root){
'use strict';
const fields={ref:'Référence',libelle:'Désignation',categorie:'Catégorie',unite:'Unité',qte:'Quantité',prix_achat:'Prix achat HT',seuil:'Seuil',fournisseur:'Fournisseur'};
const aliases={ref:['ref','reference','code','sku'],libelle:['libelle','designation','article','nom','name'],categorie:['categorie','category'],unite:['unite','unit'],qte:['qte','quantite','stock','quantity'],prix_achat:['prix_achat','prix achat','prix ht','prix','purchase price'],seuil:['seuil','seuil alerte','minimum'],fournisseur:['fournisseur','supplier']};
const norm=x=>String(x??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function parse(text,format,csv){
 if(typeof text!=='string'||text.length>500000)throw Error('Fichier trop volumineux.');
 let headers,rows;
 if(format==='json'){const x=JSON.parse(text);if(!Array.isArray(x)||!x.length||x.length>100||x.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('JSON : tableau de 1 à 100 objets attendu.');headers=[...new Set(x.flatMap(r=>Object.keys(r)))];rows=x.map(r=>headers.map(k=>r[k]??''));}
 else{rows=csv(text);if(rows.length<2||rows.length>101)throw Error('CSV : 1 à 100 lignes de données.');headers=rows.shift();}
 if(!headers.length||headers.length>80||headers.some(h=>typeof h!=='string'||h.length>150))throw Error('Colonnes invalides.');
 const mapping={};for(const k of Object.keys(fields))mapping[k]=headers.findIndex(h=>aliases[k].includes(norm(h)));
 return {headers,rows,mapping};
}
function number(v,precision,optional=false){let s=String(v??'').trim().replace(',','.');if(!s&&optional)return 0;if(!new RegExp('^\\d+(?:\\.\\d{1,'+precision+'})?$').test(s))throw Error('Nombre invalide ou manquant.');const n=Number(s);if(!Number.isFinite(n)||n>(precision===2?10000000:1000000))throw Error('Nombre hors limites.');return n;}
function plan(data,mapping,existing){
 for(const k of ['ref','libelle','qte','prix_achat'])if(!Number.isInteger(mapping[k])||mapping[k]<0||mapping[k]>=data.headers.length)throw Error('Associez référence, désignation, quantité et prix achat.');
 const selected=Object.values(mapping).filter(x=>x>=0);if(new Set(selected).size!==selected.length)throw Error('Une colonne ne peut pas alimenter deux champs.');
 const seen=new Set(existing.map(r=>norm(r.ref)).filter(Boolean)),valid=[],errors=[];
 data.rows.forEach((row,i)=>{try{
 const val=k=>mapping[k]>=0?row[mapping[k]]??'':'';
 const txt=(k,n,required=false)=>{const a=val(k);if(typeof a!=='string'&&typeof a!=='number')throw Error('Champ texte invalide.');const s=String(a).trim();if((required&&!s)||s.length>n||/[<>"\x00-\x1f\x7f]/.test(s))throw Error('Champ '+fields[k]+' invalide.');return s;};
 const r={ref:txt('ref',80,true),libelle:txt('libelle',150,true),categorie:txt('categorie',80),unite:txt('unite',20),qte:number(val('qte'),3),prix_achat:number(val('prix_achat'),2),seuil:number(val('seuil'),3,true),fournisseur:txt('fournisseur',120)};
 const ref=norm(r.ref);if(seen.has(ref))throw Error('Référence en doublon.');seen.add(ref);valid.push(r);
 }catch(e){errors.push({line:i+2,message:e.message});}});
 return {valid,errors};
}
if(typeof module!=='undefined'&&module.exports)module.exports={parse,plan,number};
if(!root.document)return;
root.BPStockImport=Object.freeze({open:function(ctx){
 if(!ctx.allowed())return ctx.notify('Import réservé au titulaire actif.','error');
 const d=root.document,owner=ctx.owner(),el=id=>d.getElementById('bpsi-'+id);
 ctx.modal('Importer des articles de stock','<p>CSV UTF-8 (export Excel) ou tableau JSON, 100 articles par lot. Les références existantes ne sont jamais écrasées. Quantités et prix doivent être vérifiés. Annulation possible uniquement pour un lot encore intact et sans mouvement ni référence matière détectée.</p><button class="btn btn-secondary" id="bpsi-template">Télécharger le modèle CSV</button><div class="form-group"><label for="bpsi-file">Fichier CSV / JSON (500 Ko maximum)</label><input id="bpsi-file" type="file" accept=".csv,.json,text/csv,application/json"></div><div id="bpsi-mapping"></div><div id="bpsi-preview"></div><p id="bpsi-status" role="status"></p><div id="bpsi-history"></div>','<button class="btn btn-secondary" onclick="closeModal()">Fermer</button>',true);
 let data=null,draft=null,busy=false;
 const status=el('status'),preview=el('preview'),mapping=el('mapping'),history=el('history');
 const current=()=>ctx.allowed()&&ctx.owner()===owner&&status.isConnected;
 async function guard(fn){if(busy||!current())return;busy=true;try{await fn();}catch(e){if(current())status.textContent=e.message||'Opération non confirmée.';}finally{busy=false;}}
 function errorMessage(e){const code=String(e?.message||'');if(code.includes('DUPLICATE_REFERENCE'))return 'Une référence existe désormais. Relancez la prévisualisation.';if(code.includes('IMPORT_USED_OR_CHANGED'))return 'Annulation refusée : au moins un article a été modifié, supprimé ou utilisé.';return 'Opération non confirmée. Réessayez sans modifier le lot.';}
 async function rpc(action,payload){const {data,error}=await ctx.rpc(action,payload);if(error||!data?.ok)throw Error(errorMessage(error));return data;}
 function invalidate(){draft=null;preview.replaceChildren();}
 function add(parent,tag,txt){const x=d.createElement(tag);x.textContent=txt;parent.append(x);return x;}
 async function showPreview(){
  if(!data)return;const m=Object.fromEntries(Object.keys(fields).map(k=>[k,Number(el('map-'+k).value)])),existing=await ctx.read(owner);if(!current())return;
  const p=plan(data,m,existing);preview.replaceChildren();add(preview,'h3',p.valid.length+' nouveaux articles · '+p.errors.length+' lignes ignorées');for(const r of p.valid.slice(0,20))add(preview,'p',r.ref+' — '+r.libelle+' · '+r.qte+' '+r.unite+' · '+r.prix_achat+' € HT');for(const e of p.errors.slice(0,20))add(preview,'p','Ligne '+e.line+' : '+e.message);if(!p.valid.length)return;
  draft={batch:root.crypto.randomUUID(),rows:p.valid};
  const b=add(preview,'button','Confirmer uniquement les '+p.valid.length+' nouvelles lignes');b.type='button';b.className='btn btn-primary';b.onclick=()=>guard(async()=>{if(!draft||!root.confirm('Créer les articles prévisualisés ? Aucun article existant ne sera remplacé.'))return;b.disabled=true;try{const x=await rpc('import',{...draft,confirm:'IMPORT_NEW_STOCK_ONLY'});draft=null;preview.replaceChildren();if(!current())return;status.textContent=x.count+' article(s) importé(s).';try{await ctx.refresh(owner);await showHistory();}catch{if(current())status.textContent=x.count+' article(s) importé(s). Actualisez l’application pour les consulter.';}}finally{if(b.isConnected)b.disabled=false;}});
 }
 async function showHistory(){const r=await rpc('list',{});if(!current())return;history.replaceChildren();add(history,'h3','Historique des imports');if(!r.batches.length)add(history,'p','Aucun lot importé.');for(const x of r.batches){const line=d.createElement('div');line.style.margin='10px 0';add(line,'span',new Date(x.created_at).toLocaleString('fr-FR')+' · '+x.count+' article(s) · '+(x.status==='undone'?'Annulé':'Importé'));if(x.status==='imported'){const b=add(line,'button','Annuler le lot');b.type='button';b.className='btn btn-secondary';b.onclick=()=>guard(async()=>{if(!root.confirm('Supprimer uniquement les articles non modifiés et non utilisés de ce lot ?'))return;await rpc('undo',{batch:x.id,confirm:'UNDO_UNCHANGED_IMPORT_ONLY'});if(current()){await ctx.refresh(owner);status.textContent='Lot annulé.';await showHistory();}});}history.append(line);}}
 el('template').onclick=()=>ctx.download('articles-modele.csv','ref;libelle;categorie;unite;qte;prix_achat;seuil;fournisseur\nP001;Peinture;Peinture;L;10;12,50;2;Exemple\n','text/csv;charset=utf-8');
 el('file').onchange=()=>guard(async()=>{invalidate();mapping.replaceChildren();const f=el('file').files[0];if(!f)return;if(f.size>500000||!/\.(csv|json)$/i.test(f.name))throw Error('CSV ou JSON de 500 Ko maximum.');const text=await f.text();if(!current())return;data=parse(text,/\.json$/i.test(f.name)?'json':'csv',ctx.parseCSV);for(const [k,l] of Object.entries(fields)){const div=d.createElement('div');div.className='form-group';const label=add(div,'label',l),s=d.createElement('select');s.id='bpsi-map-'+k;label.htmlFor=s.id;const o=d.createElement('option');o.value='-1';o.textContent='Non associé';s.append(o);data.headers.forEach((h,i)=>{const x=d.createElement('option');x.value=String(i);x.textContent=h;s.append(x);});s.value=String(data.mapping[k]);s.onchange=invalidate;div.append(s);mapping.append(div);}const b=add(mapping,'button','Prévisualiser');b.type='button';b.className='btn btn-secondary';b.onclick=()=>guard(showPreview);status.textContent='Vérifiez la correspondance des colonnes.';});
 guard(showHistory);
 }});
})(typeof window==='undefined'?{}:window);
