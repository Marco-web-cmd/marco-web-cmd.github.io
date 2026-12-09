/* BatiPilot CAD extraction. Reads stored dimension entities; never estimates from pixels. */
(function(root){
'use strict';
const maxBytes=5*1024*1024,maxText=32*1024*1024;
const units={0:'Non définie',1:'pouces',2:'pieds',4:'mm',5:'cm',6:'m',7:'km',8:'micropouces',9:'mils',10:'yards',14:'dm'};
const types={0:'Linéaire',1:'Alignée',2:'Angulaire',3:'Diamètre',4:'Rayon',5:'Angulaire (3 points)',6:'Ordonnée',8:'Longueur d’arc'};
function number(s){if(typeof s!=='string'||!s.trim()||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(s.trim()))return null;const n=Number(s);return Number.isFinite(n)&&Math.abs(n)<1e12?n:null;}
function clean(s,n=180){return typeof s==='string'?s.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):'';}
function extract(text){
 if(typeof text!=='string'||text.length>maxText||text.includes('\0'))throw Error('DXF ASCII invalide ou trop volumineux.');
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);if(lines.at(-1)==='')lines.pop();if(lines.length%2||lines.length>3000000)throw Error('Structure DXF invalide.');
 let section='',entity=null,headerVar='',unitCode=null,dimFactor=null,found=false,eof=false,count=0,skipped=0,blocks=0,rows=[];
 function flush(){
  if(!entity)return;const e=entity;entity=null;
  if(e.kind==='INSERT')blocks++;
  if(e.kind!=='DIMENSION'&&e.kind!=='ARC_DIMENSION')return;
  count++;if(rows.length>=1000){skipped++;return;}
  const t=number(e.type),kind=e.kind==='ARC_DIMENSION'?8:t===null?-1:(t&15);
  const angular=kind===2||kind===5;
  const raw=number(e.measure),override=clean(e.override),suppressed=e.override===' ',custom=!!override&&override!=='<>',unknown=!(kind in types);
  rows.push({handle:clean(e.handle,40),layer:clean(e.layer)||'0',layout:clean(e.layout)|| (String(e.paper||'').trim()==='1'?'Présentation':'Modèle'),type:types[kind]||'Type non reconnu',angular,raw,override,suppressed,custom,unknown,unit:angular?'angle : convention à vérifier':'unité du dessin à vérifier'});
 }
 for(let i=0;i<lines.length;i+=2){
  const c=lines[i].trim(),v=lines[i+1];if(!/^\d{1,4}$/.test(c))throw Error('Code DXF invalide.');
  const n=Number(c),s=v.trim();
  if(n===0){flush();if(s==='SECTION'){section='pending';headerVar='';}else if(s==='ENDSEC'){section='';}else if(s==='EOF'){eof=true;break;}else if(section==='ENTITIES')entity={kind:s};continue;}
  if(section==='pending'&&n===2){section=s;if(section==='ENTITIES')found=true;continue;}
  if(section==='HEADER'){if(n===9)headerVar=s;else if(headerVar==='$INSUNITS'&&n===70)unitCode=number(s);else if(headerVar==='$DIMLFAC'&&n===40)dimFactor=number(s);continue;}
  if(section==='ENTITIES'&&entity){const field={5:'handle',8:'layer',410:'layout',67:'paper',70:'type',42:'measure',1:'override'}[n];if(field&&entity[field]===undefined)entity[field]=v;}
 }
 flush();if(!found||!eof)throw Error('Section ENTITIES ou fin de fichier manquante.');
 return {unitCode,unit:units[unitCode]||'Non définie ou non prise en charge',dimFactor,count,skipped,blocks,rows};
}
function classify(file){if(!file||!file.size||file.size>maxBytes)throw Error('Fichier CAO de 5 Mio maximum.');const ext=String(file.name||'').toLowerCase().split('.').pop();if(!['dwg','dxf'].includes(ext))throw Error('DWG ou DXF attendu.');return ext;}
function csv(result){const cell=x=>'"'+String(x??'').replace(/^[\s]*[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';return '\uFEFF'+[['Calque','Présentation','Type','Valeur brute','Unité du dessin (à confirmer)','Texte de cote','Avertissement','Identifiant CAO'],...result.rows.map(r=>[r.layer,r.layout,r.type,r.raw,r.angular?'Angle : convention à vérifier':result.unit,r.override,r.suppressed?'Texte masqué':r.custom?'Texte personnalisé : vérifier':r.raw===null?'Valeur absente':r.unknown?'Type non reconnu':'Valeur brute : vérifier échelle et style',r.handle])].map(r=>r.map(cell).join(';')).join('\r\n');}
if(typeof module!=='undefined'&&module.exports)module.exports={extract,classify,csv};
if(root&&typeof root.postMessage==='function'&&typeof root.document==='undefined'){
 const BASE='https://cdn.jsdelivr.net/npm/dwgdxf@2.1.0/dist/wasm/';
 async function get(name,size,hash){
  const r=await fetch(BASE+name,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});if(!r.ok)throw Error('Moteur CAO indisponible.');
  const bytes=await r.arrayBuffer();if(bytes.byteLength!==size)throw Error('Moteur CAO non vérifié.');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');if(digest!==hash)throw Error('Moteur CAO non vérifié.');return bytes;
 }
 root.onmessage=async({data})=>{try{
  const {buffer,format}=data;if(!(buffer instanceof ArrayBuffer)||buffer.byteLength>maxBytes||!['dwg','dxf'].includes(format))throw Error('Fichier invalide.');
  let bytes=new Uint8Array(buffer);
  if(format==='dwg'){
   if(!/^AC10\d{2}$/.test(new TextDecoder().decode(bytes.slice(0,6))))throw Error('En-tête DWG non reconnu.');
   const [js,wasm]=await Promise.all([get('dwgdxf.js',8358,'185e9ddd1e31d09bb0608ee6444d58c8dd4c13cf21378de37cae7a8096e78e1e'),get('dwgdxf_bg.wasm',2210363,'eb8482315b19e1434e77cb47caabb722e3f3d4f33b5d6a91b6117615dce7d755')]);
   const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));try{const m=await import(url);await m.default({module_or_path:wasm});bytes=m.convertDwgToDxf(bytes);}finally{URL.revokeObjectURL(url);}
  }
  if(bytes.byteLength>maxText)throw Error('Plan converti trop volumineux.');
  const text=new TextDecoder('utf-8').decode(bytes);const result=extract(text);root.postMessage({ok:true,result,csv:csv(result)});
 }catch(e){root.postMessage({ok:false,error:'Lecture CAO impossible : '+clean(e?.message,220)});}};
}
})(typeof self==='undefined'?null:self);
