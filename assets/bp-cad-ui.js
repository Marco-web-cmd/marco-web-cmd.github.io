/* Local CAD reader UI, loaded inside the existing document section only. */
(function(root){
'use strict';
if(!root.document)return;
root.BPCad=Object.freeze({
 html(){return '<details class="bp-disclosure" id="bpc-cad-panel"><summary>Plan DWG / DXF <small>Lecture des cotes CAO</small></summary><div class="bp-disclosure-body"><p>Les fichiers restent sur votre appareil. Formats DWG et DXF ASCII, 5 Mio maximum. Le moteur est chargé au premier DWG.</p><label for="bpc-cad-file">Choisir un plan</label><input id="bpc-cad-file" type="file" accept=".dwg,.dxf,application/acad,application/dxf"><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px"><button type="button" class="btn btn-primary" id="bpc-cad-run">Lire les cotes</button><button type="button" class="btn btn-secondary" id="bpc-cad-cancel" hidden>Annuler</button></div><p id="bpc-cad-status" role="status" style="overflow-wrap:anywhere"></p><div id="bpc-cad-result"></div><p class="td-muted">Moteur DWG et code source <a href="https://github.com/ducflair/dwgdxf/tree/v2.1.0" target="_blank" rel="noopener noreferrer">dwgdxf 2.1.0 (MIT)</a> et <a href="https://crates.io/crates/acadrust/0.5.5" target="_blank" rel="noopener noreferrer">acadrust 0.5.5 (MPL 2.0)</a>.</p></div></details>';},
 mount(ctx,el,current,isBusy){
  const d=root.document,output=el('cad-result'),status=el('cad-status'),run=el('cad-run'),cancel=el('cad-cancel'),input=el('cad-file');
  let worker=null,timer=null,observer=null,revision=0;
  function stop(){revision++;if(worker)worker.terminate();worker=null;clearTimeout(timer);if(observer)observer.disconnect();observer=null;run.disabled=false;cancel.hidden=true;}
  function active(){return current()&&status.isConnected&&!!d.getElementById('modal-overlay')?.classList.contains('open');}
  function append(parent,tag,txt){const x=d.createElement(tag);x.textContent=txt;parent.append(x);return x;}
  function render(x,csv){
   output.replaceChildren();
   append(output,'h3',x.count+' objet(s) de cotation dans les entités principales');
   append(output,'p','Unité déclarée du dessin : '+x.unit+'. Les valeurs brutes ne sont pas nécessairement les valeurs affichées (style, facteur de cote, échelle).'+(x.dimFactor!==null?' Facteur global DIMLFAC : '+x.dimFactor+'.':''));
   if(x.blocks)append(output,'p','Des références de blocs existent : leurs cotes imbriquées et les références externes ne sont pas analysées.');
   if(x.skipped)append(output,'p',x.skipped+' cotes supplémentaires non extraites (limite 1000).');
   if(!x.rows.length){append(output,'p','Aucune cote exploitable dans les entités principales. Vérifiez le plan original.');return;}
   const q=d.createElement('input');q.type='search';q.placeholder='Filtrer par calque, type, valeur…';q.setAttribute('aria-label','Filtrer les cotes');output.append(q);
   const list=d.createElement('div');output.append(list);
   let shown=25;
   function draw(){
    list.replaceChildren();const v=q.value.trim().toLocaleLowerCase('fr-FR'),rows=x.rows.filter(r=>[r.layer,r.layout,r.type,r.handle,r.raw,r.override].join(' ').toLocaleLowerCase('fr-FR').includes(v));
    append(list,'p',Math.min(shown,rows.length)+' / '+rows.length+' cotes affichées');
    for(const r of rows.slice(0,shown)){
     const box=d.createElement('section');box.className='bp-cad-row';append(box,'strong',r.type+' · '+(r.raw===null?'Valeur absente':String(r.raw)));
     append(box,'small',[r.layer,r.layout,r.handle?'ID '+r.handle:''].filter(Boolean).join(' · '));
     if(r.override)append(box,'p','Texte de cote : '+r.override);
     if(r.suppressed||r.custom||r.unknown||r.angular||r.raw===null)append(box,'small',r.suppressed?'Texte masqué — à vérifier':r.custom?'Texte personnalisé — à vérifier':r.angular?'Angle : convention à vérifier':'À contrôler sur le plan original');
     list.append(box);
    }
    if(rows.length>shown){const b=append(list,'button','Afficher 25 cotes de plus');b.type='button';b.className='btn btn-secondary';b.onclick=()=>{shown+=25;draw();};}
   }
   q.oninput=()=>{shown=25;draw();};draw();
   const b=append(output,'button','Exporter les cotes en CSV');b.type='button';b.className='btn btn-secondary';b.onclick=()=>{if(!active())return;const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=d.createElement('a');a.href=u;a.download='cotes-plan.csv';d.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);};
  }
  input.onchange=()=>{stop();output.replaceChildren();status.textContent='';};
  cancel.onclick=()=>{stop();status.textContent='Analyse annulée.';};
  run.onclick=async()=>{if(worker||run.disabled||!active()||isBusy())return;const v=++revision;run.disabled=true;cancel.hidden=false;output.replaceChildren();try{
   const overlay=d.getElementById('modal-overlay');if(root.MutationObserver&&overlay){observer=new MutationObserver(()=>{if(!active())stop();});observer.observe(overlay,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});}
   const f=input.files[0],format=String(f?.name||'').toLowerCase().split('.').pop();
   if(!f||!f.size||f.size>5*1024*1024||!['dwg','dxf'].includes(format))throw Error('Choisissez un DWG ou DXF de 5 Mio maximum.');
   status.textContent='Lecture locale en cours…';const buffer=await f.arrayBuffer();if(!active()||revision!==v){if(revision===v)stop();return;}
   worker=new Worker('/assets/bp-cad-worker.js',{type:'module'});timer=setTimeout(()=>{if(revision!==v)return;stop();if(active())status.textContent='Le délai de lecture est dépassé. Essayez un fichier plus léger ou un export DXF.';},45000);
   worker.onmessage=e=>{if(revision!==v)return;stop();if(!active())return;if(!e.data?.ok){status.textContent=e.data?.error||'Lecture impossible.';return;}render(e.data.result,e.data.csv);status.textContent='Lecture terminée. Contrôlez les unités et cotes sur le plan original.';};
   worker.onerror=()=>{if(revision!==v)return;stop();if(active())status.textContent='Moteur CAO indisponible sur cet appareil. Essayez le DXF ou le PDF.';};
   worker.postMessage({buffer,format},[buffer]);
  }catch(e){if(revision===v){stop();if(active())status.textContent=e.message;}}};
 }
});
})(typeof window==='undefined'?{}:window);
