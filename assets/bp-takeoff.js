/* Local, deterministic takeoff. Geometry uses metres. Never infer a scale from a file. */
(function(root){
'use strict';
function number(value,label,min=0,max=1e6){
  const n=Number(value);
  if(value==null||String(value).trim()===''||!Number.isFinite(n)||n<min||n>max)
    throw Error('À vérifier — '+label);
  return n;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function polygon(points,reference){
  if(points.length<5||points.length>202)throw Error('Indiquez les deux points de référence puis au moins trois sommets.');
  const [a,b,...p]=points,scale=number(reference,'longueur de référence',.001,10000)/distance(a,b);
  if(!Number.isFinite(scale)||distance(a,b)<10)throw Error('Éloignez les points de référence.');
  let area=0,perimeter=0;
  for(let i=0;i<p.length;i++){
    const u=p[i],v=p[(i+1)%p.length];
    if(distance(u,v)<1)throw Error('Deux sommets sont confondus.');
    area+=u.x*v.y-v.x*u.y;perimeter+=distance(u,v);
    for(let j=i+2;j<p.length;j++){
      if(i===0&&j===p.length-1)continue;
      const w=p[j],z=p[(j+1)%p.length];
      const overlap=k=>Math.max(Math.min(u[k],v[k]),Math.min(w[k],z[k]))<=Math.min(Math.max(u[k],v[k]),Math.max(w[k],z[k]));
      if(overlap('x')&&overlap('y')&&cross(u,v,w)*cross(u,v,z)<=0&&cross(w,z,u)*cross(w,z,v)<=0)
        throw Error('Le contour se croise. Corrigez les sommets.');
    }
  }
  return {area:number(Math.abs(area)*scale*scale/2,'surface du contour',.001),perimeter:number(perimeter*scale,'périmètre',.001)};
}
function room(v,shape){
  if(!shape){
    const l=number(v.length,'longueur',.01,1000),w=number(v.width,'largeur',.01,1000);
    shape={area:l*w,perimeter:2*(l+w)};
  }
  const {area,perimeter}=shape,height=number(v.height,'hauteur',.01,1000);
  const gross=perimeter*height,net=gross-number(v.openings,'ouvertures',0,gross);
  return {area,perimeter,gross,net,base:perimeter-number(v.doors,'largeur des passages',0,perimeter),volume:area*height};
}
function paint(r,v){
  const coats=number(v.coats,'couches de finition',1,20);
  if(!Number.isInteger(coats))throw Error('Nombre entier de couches requis.');
  const area=r.net+(v.ceiling?r.area:0),loss=1+number(v.loss,'pertes',0,100)/100;
  const primer=area*loss/number(v.primerYield,'rendement impression',.01);
  const finish=area*coats*loss/number(v.finishYield,'rendement finition',.01);
  const prep=area*number(v.prep,'préparation en min/m²')/60;
  const work=area*(coats+1)*number(v.work,'application en min/m²/couche')/60;
  const materials=primer*number(v.primerCost,'€/L impression')+finish*number(v.finishCost,'€/L finition');
  const labor=(prep+work)*number(v.hourly,'coût horaire');
  const sale=(materials+labor)*number(v.coeff,'coefficient de vente',.01,100);
  if(!Number.isFinite(sale)||sale>1e9)throw Error('Vérifiez les unités et les coûts.');
  return {primer,finish,prep,work,materials,labor,sale};
}
const fields=[
 ['length','Longueur (m)'],['width','Largeur (m)'],['height','Hauteur (m)'],
 ['openings','Ouvertures (m²)',0],['doors','Passages sans plinthes (m)',0]];
const costs=[['coats','Couches de finition'],['loss','Pertes (%)'],['primerYield','Impression (m²/L)'],
 ['finishYield','Finition (m²/L)'],['primerCost','Impression HT (€/L)'],['finishCost','Finition HT (€/L)'],
 ['prep','Préparation (min/m²)'],['work','Application (min/m²/couche)'],['hourly','Main-d’œuvre (€/h)'],['coeff','Coefficient de vente']];
const keys=['ref',...fields.map(([id])=>id),...costs.map(([id])=>id)];
function readSurvey(raw,photo){
  const invalid=()=>{throw Error('Fichier de métré incomplet ou incompatible.');};
  if(!raw||raw.format!=='batipilot.metre.1'||typeof raw.name!=='string'||raw.name.length>80||
    typeof raw.paint!=='boolean'||typeof raw.ceiling!=='boolean'||!raw.inputs||
    !Array.isArray(raw.points)||raw.points.length>202||![0,1,2,3].includes(raw.angle))invalid();
  const inputs={};
  for(const key of keys){
    const value=raw.inputs[key];
    if(typeof value!=='string'||value.length>60||
      (value!==''&&(!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)||!Number.isFinite(Number(value)))))invalid();
    inputs[key]=value;
  }
  if(raw.points.length&&(!photo||!photo.hash||photo.hash!==raw.image)){
    throw Error('Sélectionnez d’abord l’image originale du relevé, puis rechargez le fichier de métré.');
  }
  const points=raw.points.map(p=>{
    const w=raw.angle%2?photo.height:photo.width,h=raw.angle%2?photo.width:photo.height;
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>w||p.y>h)invalid();
    return {x:p.x,y:p.y};
  });
  return {inputs,points,angle:raw.angle,name:raw.name,paint:raw.paint,ceiling:raw.ceiling};
}
// Vary only the length of the calibration segment. This is not a full error bound.
function scaleSensitivity(points,area){
  const d=distance(points[0],points[1]);
  return [area*(d/(d+1))**2,area*(d/(d-1))**2];
}
if(typeof module!=='undefined')module.exports={polygon,room,paint,readSurvey,scaleSensitivity};
if(!root.document)return;
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
const labels={area:'Sol / plafond (m²)',perimeter:'Périmètre (m)',gross:'Murs bruts (m²)',net:'Murs nets (m²)',base:'Plinthes (m)',volume:'Volume (m³)',
 primer:'Impression (L)',finish:'Finition (L)',prep:'Préparation (h)',work:'Application (h)',materials:'Peinture HT (€)',labor:'Main-d’œuvre (€)',sale:'Vente HT indicative (€)'};
const inputs=items=>'<div class="bp-measures">'+items.map(([id,label,value])=>'<label>'+label+'<input id="mt-'+id+'" type="number" step="any" min="0" inputmode="decimal" value="'+(value??'')+'"></label>').join('')+'</div>';
function html(){return `<section class="bp-takeoff">
 <h3>Métré de pièce</h3><p>Dimensions intérieures finies. Vérifiez les ouvertures et les passages, initialisés à zéro.</p>
 <label>Repère de la pièce<input id="mt-name" maxlength="80" placeholder="Ex. Séjour"></label>
 <details><summary>Mesurer sur une image locale</summary>
 <p>JPG ou PNG à plat. Pointez les deux extrémités d’une cote connue, puis les angles de la pièce dans l’ordre sans répéter le premier. Un scan déformé ou une photo en perspective faussent le résultat.</p>
 <input aria-label="Plan local" id="mt-file" type="file" accept="image/jpeg,image/png">
 ${inputs([['ref','Cote connue (m)']])}
 <div class="bp-tools"><button id="mt-zoom" class="btn btn-secondary">Zoom +</button><button id="mt-fit" class="btn btn-secondary">Ajuster</button><button id="mt-rotate" class="btn btn-secondary">Pivoter</button><button id="mt-undo" class="btn btn-secondary">Annuler le point</button><button id="mt-clear" class="btn btn-secondary">Effacer le tracé</button></div>
 <p role="status" id="mt-info"></p><div style="overflow:auto;max-height:50dvh"><canvas hidden id="mt-canvas" style="cursor:crosshair;width:100%;max-width:none"></canvas></div></details>
 <p id="mt-mode">Rectangle saisi en mètres</p>${inputs(fields)}
 <details><summary>Chiffrer la peinture</summary>
 <label><input id="mt-paint" type="checkbox"> Calculer avec une couche d’impression</label>
 <label><input id="mt-ceiling" type="checkbox"> Inclure le plafond</label>
 ${inputs(costs)}<p>Prix hors autres fournitures et frais annexes. Le coefficient multiplie le coût direct. Vérifiez les conditionnements et les rendements.</p></details>
 <button class="btn btn-primary" id="mt-run">Calculer le métré</button>
 <div role="status" id="mt-status"></div><div id="mt-result"></div>
 <details><summary>Enregistrer ou reprendre ce métré</summary>
 <p>Gardez ce fichier privé sur votre appareil. Il contient les saisies, les prix et les points. Pour reprendre un tracé, ouvrez d’abord la même image dans « Mesurer sur une image locale ». L’image reste séparée.</p>
 <button class="btn btn-secondary" id="mt-save" type="button">Télécharger le relevé</button>
 <label>Relevé BatiPilot (.json)<input id="mt-import" type="file" accept=".json,application/json"></label>
 <button class="btn btn-secondary" id="mt-restore" type="button">Remplacer la saisie par ce relevé</button>
 <p role="status" id="mt-storage"></p></details></section>`;}
function mount(panel,apply){
  const el=id=>panel.querySelector('#mt-'+id),canvas=el('canvas'),result=el('result'),status=el('status');
  let photo=null,points=[],zoom=1,angle=0,revision=0,edits=0;
  function reset(){
    edits++;el('storage').textContent='';
    status.textContent='';result.replaceChildren();
    el('length').disabled=el('width').disabled=!!points.length;
    el('mode').textContent=points.length?'Contour calibré · estimation à vérifier':'Rectangle saisi en mètres';
  }
  panel.querySelector('.bp-takeoff').addEventListener('input',e=>{
    if(e.target===el('import')){edits++;el('storage').textContent='';return;}
    if(!result.contains(e.target))reset();
  });
  el('save').onclick=()=>{
    try{
      if(points.length&&!photo?.hash)throw Error('Empreinte de l’image indisponible. Utilisez une connexion sécurisée.');
      const raw={format:'batipilot.metre.1',name:el('name').value,
        inputs:Object.fromEntries(keys.map(k=>[k,el(k).value])),paint:el('paint').checked,
        ceiling:el('ceiling').checked,points,angle:points.length?angle:0,image:points.length?photo.hash:null};
      readSurvey(raw,photo);
      download(new Blob([JSON.stringify(raw)],{type:'application/json'}),'metre-batipilot.json');
      el('storage').textContent='Téléchargement demandé. Conservez le fichier avec le plan original.';
    }catch(e){el('storage').textContent=e.message;}
  };
  el('restore').onclick=async()=>{
    const file=el('import').files[0],version=edits;
    if(!file||file.size>65536){el('storage').textContent='Choisissez un relevé JSON de 64 Ko maximum.';return;}
    try{
      const raw=JSON.parse(await file.text());
      if(version!==edits||!panel.isConnected)return;
      const data=readSurvey(raw,photo);
      revision++;
      for(const [key,value] of Object.entries(data.inputs))el(key).value=value;
      el('paint').checked=data.paint;el('ceiling').checked=data.ceiling;el('name').value=data.name;
      points=data.points;angle=data.angle;zoom=1;
      if(!points.length){photo=null;canvas.hidden=true;el('file').value='';el('info').textContent='';}
      draw();
      if(points.length)canvas.closest('details').open=true;
      el('paint').closest('details').open=data.paint;
      el('storage').textContent='Relevé chargé. Vérifiez le plan et les saisies puis relancez le calcul.';
    }catch(e){el('storage').textContent=e instanceof SyntaxError?'JSON illisible. Saisie conservée.':e.message;}
  };
  function draw(){
    reset();if(!photo)return;
    const w=photo.width,h=photo.height;
    canvas.hidden=false;canvas.width=angle%2?h:w;canvas.height=angle%2?w:h;
    canvas.style.width=zoom*100+'%';
    const ctx=canvas.getContext('2d');ctx.save();
    ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(angle*Math.PI/2);
    ctx.drawImage(photo,-w/2,-h/2);ctx.restore();
    for(const [list,color] of [[points.slice(0,2),'#cc4c00'],[points.slice(2),'#006c79']]){
      ctx.lineWidth=Math.max(2,canvas.width/(175*zoom));ctx.strokeStyle=color;ctx.fillStyle=color;
      ctx.beginPath();list.forEach(p=>ctx.lineTo(p.x,p.y));if(list.length>2)ctx.closePath();ctx.stroke();
      for(const p of list){ctx.beginPath();ctx.arc(p.x,p.y,ctx.lineWidth*2,0,Math.PI*2);ctx.fill();}
    }
    el('info').textContent=points.length<2?'Cote de référence · point '+(points.length+1)+' sur 2':'Contour · '+(points.length-2)+' sommet(s).';
  }
  el('file').onchange=async e=>{
    const v=++revision,f=e.target.files[0];photo=null;points=[];zoom=1;angle=0;canvas.hidden=true;reset();
    if(!f||!['image/jpeg','image/png'].includes(f.type)||f.size>5000000){el('info').textContent='Choisissez un JPG ou PNG de 5 Mo maximum.';return;}
    const url=URL.createObjectURL(f);
    try{
      const img=new Image();img.src=url;await img.decode();
      if(v!==revision||!panel.isConnected)return;
      if(img.width*img.height>16000000)throw Error();
      if(root.crypto?.subtle){
        const digest=await root.crypto.subtle.digest('SHA-256',await f.arrayBuffer());
        if(v!==revision||!panel.isConnected)return;
        img.hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      }
      photo=img;draw();
    }catch{if(v===revision)el('info').textContent='Image illisible ou supérieure à 16 mégapixels.';}
    finally{URL.revokeObjectURL(url);}
  };
  canvas.onclick=e=>{
    if(!photo||points.length>=202)return;
    const b=canvas.getBoundingClientRect();
    points.push({x:(e.clientX-b.left)*canvas.width/b.width,y:(e.clientY-b.top)*canvas.height/b.height});draw();
  };
  el('zoom').onclick=()=>{zoom=Math.min(8,zoom*2);draw();};
  el('fit').onclick=()=>{zoom=1;draw();};
  el('rotate').onclick=()=>{points=points.map(p=>({x:canvas.height-p.y,y:p.x}));angle=(angle+1)%4;draw();};
  el('undo').onclick=()=>{points.pop();draw();};
  el('clear').onclick=()=>{points=[];draw();};
  el('run').onclick=()=>{
    reset();
    try{
      const v=Object.fromEntries([...fields,...costs].map(([key])=>[key,el(key).value]));
      v.ceiling=el('ceiling').checked;
      const r=room(v,points.length?polygon(points,el('ref').value):null);
      const all=el('paint').checked?{...r,...paint(r,v)}:r;
      const origin=points.length?'Tracé calibré sur '+el('ref').value+' m':'Dimensions saisies';
      status.textContent=origin+' · Vérifiez le relevé avant de l’ajouter. Les prix du devis restent à renseigner.';
      if(points.length){
        const [low,high]=scaleSensitivity(points,r.area).map(n=>n.toLocaleString('fr-FR',{maximumFractionDigits:3}));
        status.textContent+=' Un écart de ±1 pixel sur la seule cote de référence donne un sol de '+low+' à '+high+' m². Les erreurs de tracé et les déformations restent à évaluer.';
      }
      const name=el('name').value.trim(),selected=[];
      for(const [key,value] of Object.entries(all)){
        const line=document.createElement('label');
        if(['area','base','net'].includes(key)&&value>0){
          const check=document.createElement('input');check.type='checkbox';line.append(check);
          selected.push({check,desc:[name,labels[key].split(' (')[0]].filter(Boolean).join(' — '),u:key==='base'?'m':'m²',qte:Number(value.toFixed(3)),pu:null});
        }
        line.append(' '+labels[key]+' · '+value.toLocaleString('fr-FR',{maximumFractionDigits:key==='sale'||key==='materials'||key==='labor'?2:3}));
        result.append(line);
      }
      const add=document.createElement('button');add.className='btn btn-primary';add.textContent='Ajouter les mesures cochées';
      add.onclick=()=>{
        const rows=selected.filter(x=>x.check.checked&&x.qte>0).map(({check,...row})=>row);
        if(!rows.length){status.textContent='Cochez les mesures vérifiées à ajouter.';return;}
        apply(rows);
      };
      const csv=document.createElement('button');csv.className='btn btn-secondary';csv.textContent='Exporter le métré CSV';
      csv.onclick=()=>{
        const lines=Object.entries(all).map(([k,v])=>[labels[k],v.toFixed(3).replace('.',','),origin].join(';'));
        download(new Blob(['\uFEFFMesure;Valeur;Source\r\n'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),'metre.csv');
      };
      result.append(add,csv);
    }catch(e){status.textContent=e.message;}
  };
}
root.BPTakeoff=Object.freeze({html,mount});
})(typeof window==='undefined'?{}:window);
