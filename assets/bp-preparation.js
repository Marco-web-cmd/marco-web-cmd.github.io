/* Approved chantier preparation helper. Estimated material needs are never purchases. */
(function(root){
'use strict';
function rows(raw){
 const lines=String(raw||'').split(/\r?\n/).filter(s=>s.trim());
 if(lines.length>50)throw Error('50 besoins maximum.');
 const n=(v,p)=>{const s=v.trim().replace(',','.');if(!new RegExp('^\\d+(?:\\.\\d{1,'+p+'})?$').test(s))throw Error('Quantité ou prix invalide.');return Number(s);};
 let total=0;return lines.map(line=>{const a=line.split('|').map(s=>s.trim());if(a.length!==4||!a[0]||a[0].length>150||a[2].length>20||/[<>"]/.test(a[0]+a[2]))throw Error('Format : désignation | quantité | unité | prix achat HT.');const qte=n(a[1],3),pu=n(a[3],2);if(qte<.001||qte>1e6||pu>1e7)throw Error('Valeur hors limites.');total+=Math.round(Math.round(qte*1000)*Math.round(pu*100)/1000);if(total>1e9)throw Error('Total matériaux hors limites.');return {desc:a[0],qte,u:a[2],pu};});
}
function plan(v){
 const materials=rows(v.raw),start=v.start||'',end=v.end||'';
 if(Boolean(start)!==Boolean(end)||(start&&(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end||start<'2000-01-01'||end>'2100-12-31')))throw Error('Dates de planning incohérentes.');
 return {materials,start,end,team:v.team||'Non assigné',other:v.other,overhead:v.overhead,target_margin:v.margin};
}
function item(label,unit,price){label=String(label||'').trim();unit=String(unit||'').trim();if(!label||label.length>150||unit.length>20||/[<>":|\x00-\x1f]/.test(label+unit)||!String(price).trim())throw Error('Ouvrage invalide.');const p=Number(String(price).replace(',','.'));if(!Number.isFinite(p)||p<0||p>1e7||Math.abs(p*100-Math.round(p*100))>1e-5)throw Error('Prix invalide.');return {label,unit,sale_price:p};}
if(typeof module!=='undefined'&&module.exports)module.exports={rows,plan,item};
if(!root.document)return;
root.BPPreparation=Object.freeze({
 html(ctx){
 const opts=['Non assigné',...(ctx.teams?.()||[])].filter(x=>typeof x==='string').map(x=>'<option value="'+ctx.escape(x)+'">'+ctx.escape(x)+'</option>').join('');
 return '<section class="form-group" style="border:1px solid var(--border);padding:12px;border-radius:8px"><strong>Bibliothèque de prix de mon entreprise</strong><p>Prix de vente HT saisis par vous, à vérifier.</p><label for="bpc-cat">Ouvrage enregistré</label><select id="bpc-cat"><option value="">Nouvel ouvrage</option></select><label for="bpc-cat-label">Désignation</label><input id="bpc-cat-label" maxlength="150"><label for="bpc-cat-unit">Unité</label><input id="bpc-cat-unit" maxlength="20"><label for="bpc-cat-price">Prix de vente HT</label><input id="bpc-cat-price" type="number" step="0.01" min="0"><label for="bpc-cat-qty">Quantité de la prestation</label><input id="bpc-cat-qty" type="number" step="0.001" min="0.001" value="1"><div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="btn btn-secondary" id="bpc-cat-save">Enregistrer ouvrage</button><button type="button" class="btn btn-secondary" id="bpc-cat-add">Ajouter au devis</button><button type="button" class="btn btn-ghost" id="bpc-cat-delete">Supprimer ouvrage</button></div><p id="bpc-cat-status" role="status"></p></section><div class="form-group"><label for="bpc-start">Date de début prévue</label><input id="bpc-start" type="date"><label for="bpc-end">Date de fin prévue</label><input id="bpc-end" type="date"><label for="bpc-team">Équipe prévue</label><select id="bpc-team">'+opts+'</select><label for="bpc-materials">Besoins prévisionnels : désignation | quantité | unité | prix achat HT</label><textarea id="bpc-materials" rows="5" placeholder="Peinture | 10 | L | 12,50"></textarea><p>Le plan de besoins ne crée ni commande ni consommation de stock.</p></div>';
 },
 read(el){return plan({raw:el('materials').value,start:el('start').value,end:el('end').value,team:el('team').value,other:Number(el('other').value),overhead:Number(el('overhead').value),margin:Number(el('margin').value)});},
 mount(ctx,el,current,invalidate){
 const d=root.document,owner=ctx.owner();let list=[],busy=false;
 const val=k=>el(k).value.trim(),status=el('cat-status');
 async function guard(fn){if(busy||!current())return;busy=true;try{await fn();}catch(e){if(current())status.textContent=e.message;}finally{busy=false;}}
 async function load(){const r=await ctx.catalog.list(owner);if(!current())return;list=r;const sel=el('cat');sel.replaceChildren();const blank=d.createElement('option');blank.value='';blank.textContent='Nouvel ouvrage';sel.append(blank);for(const x of list){const o=d.createElement('option');o.value=x.id;o.textContent=x.label+' · '+ctx.money(x.sale_price)+' / '+x.unit;sel.append(o);}}
 el('cat').onchange=()=>{const r=list.find(x=>x.id===val('cat'));el('cat-label').value=r?.label||'';el('cat-unit').value=r?.unit||'';el('cat-price').value=r?.sale_price??'';};
 const fields=()=>item(val('cat-label'),val('cat-unit'),val('cat-price'));
 el('cat-save').onclick=()=>guard(async()=>{await ctx.catalog.save(fields(),val('cat')||null,owner);if(current()){await load();status.textContent='Ouvrage enregistré.';}});
 el('cat-delete').onclick=()=>guard(async()=>{const id=val('cat');if(!id||!root.confirm('Supprimer cet ouvrage sans modifier les devis ?'))return;await ctx.catalog.remove(id,owner);if(current()){await load();el('cat').onchange();status.textContent='Ouvrage supprimé.';}});
 el('cat-add').onclick=()=>guard(async()=>{const r=fields(),q=val('cat-qty');if(!/^\d+(?:[.,]\d{1,3})?$/.test(q)||Number(q.replace(',','.'))<=0)throw Error('Quantité invalide.');el('lines').value=(val('lines')+'\n'+[r.label,q,r.unit,r.sale_price].join(' | ')).trim();invalidate();status.textContent='Prestation ajoutée; vérifiez quantité et prix.';});
 for(const k of ['start','end','team','materials'])el(k).addEventListener('input',invalidate);
 guard(load);
 }
});
})(typeof window==='undefined'?{}:window);
