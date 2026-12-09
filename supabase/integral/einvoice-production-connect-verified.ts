// Live per-account connection. No invoice or tax writes in this release.
const BASE="https://api.superpdp.tech", ORIGINS=new Set(["https://bati-pilot.fr","https://www.bati-pilot.fr"]);
const req=(url:string,init:RequestInit={})=>fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(15000)});
const digits=(v:unknown)=>String(v??"").replace(/\s/g,"");
const safeText=(v:unknown)=>typeof v==="string"?v.slice(0,300):null;
const validId=(x:unknown)=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0||typeof x==="string"&&/^[1-9]\d{0,15}$/.test(x);
Deno.serve(async(request:Request)=>{
 const origin=request.headers.get("origin")??"",cors:Record<string,string>={"Cache-Control":"no-store","Vary":"Origin"};
 if(ORIGINS.has(origin)){cors["Access-Control-Allow-Origin"]=origin;cors["Access-Control-Allow-Headers"]="authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version";cors["Access-Control-Allow-Methods"]="POST, OPTIONS";}
 const reply=(status:number,data:Record<string,unknown>)=>Response.json(data,{status,headers:cors});
 if(origin&&!ORIGINS.has(origin))return reply(403,{ok:false,error:"ORIGIN_NOT_ALLOWED"});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(request.method!=="POST")return reply(405,{ok:false,error:"METHOD_NOT_ALLOWED"});
 const bearer=request.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(bearer))return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
 const db=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!db||!anon||!role)return reply(503,{ok:false,error:"SERVER_CONFIGURATION"});
 const priv={apikey:role,Authorization:"Bearer "+role,"Content-Type":"application/json"};
 const rpc=async(name:string,args:Record<string,unknown>)=>{const r=await req(db+"/rest/v1/rpc/"+name,{method:"POST",headers:priv,body:JSON.stringify(args)});if(!r.ok)throw Error("STORAGE_FAILED");return r.json();};
 let stage="auth";
 try{
  const a=await req(db+"/auth/v1/user",{headers:{apikey:anon,Authorization:bearer}});
  if(!a.ok)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const user=await a.json();if(typeof user.id!=="string"||!/^[a-f0-9-]{36}$/i.test(user.id)||user.is_anonymous===true)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const owner=user.id;
  const raw=await request.text();if(raw.length>8192)return reply(413,{ok:false,error:"INPUT_TOO_LARGE"});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{ok:false,error:"INVALID_JSON"});}
  const action=input?.action??"status";
  if(!["connect","status","verify","list","download","disconnect","directory"].includes(action))return reply(400,{ok:false,error:"INVALID_ACTION"});
  if(action==="connect"&&(!user.email_confirmed_at||await rpc("bp_pa_may_write",{p_owner:owner})!==true))return reply(403,{ok:false,error:"ACTIVE_OWNER_REQUIRED"});
  if(action==="disconnect"){await rpc("bp_einvoice_connection_disconnect",{p_owner:owner});return reply(200,{ok:true,connected:false});}
  const saved=action==="connect"?null:await rpc("bp_einvoice_connection_load",{p_owner:owner});
  if(action!=="connect"&&!saved)return reply(200,{ok:true,connected:false});
  if(action==="status")return reply(200,{ok:true,connected:true,company:saved.company,siren:saved.siren,live_connection_not_checked:true});
  stage="identity";
  const ss=await req(db+"/rest/v1/settings?select=siret&user_id=eq."+encodeURIComponent(owner)+"&limit=2",{headers:priv});
  if(!ss.ok)return reply(502,{ok:false,stage,error:"SETTINGS_UNAVAILABLE"});
  const rows=await ss.json(),siret=digits(rows?.[0]?.siret),siren=siret.slice(0,9);
  if(!Array.isArray(rows)||rows.length!==1||!/^\d{14}$/.test(siret)||/^00000000[12]$/.test(siren))return reply(422,{ok:false,stage,error:"COMPLETE_COMPANY_SIRET"});
  if(saved&&saved.siren!==siren)return reply(409,{ok:false,stage,error:"COMPANY_CHANGED_RECONNECT"});
  const id=action==="connect"?input.client_id:saved.credentials?.client_id,secret=action==="connect"?input.client_secret:saved.credentials?.client_secret;
  if(typeof id!=="string"||!id.trim()||id.length>200||typeof secret!=="string"||!secret.trim()||secret.length>4096||(action==="connect"&&input.confirm!=="PRODUCTION_API_ACCOUNT"))return reply(400,{ok:false,error:"CREDENTIALS_REQUIRED"});
  stage="oauth";
  const tr=await req(BASE+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",client_id:id,client_secret:secret})});
  if(!tr.ok)return reply(422,{ok:false,stage,error:"CREDENTIALS_REJECTED",upstream_status:tr.status});
  const token=(await tr.json()).access_token;if(typeof token!=="string"||!token)return reply(502,{ok:false,stage,error:"INVALID_TOKEN"});
  const headers={Authorization:"Bearer "+token};
  stage="company";const cr=await req(BASE+"/v1.beta/companies/me",{headers});if(!cr.ok)return reply(502,{ok:false,stage,error:"COMPANY_UNAVAILABLE"});
  const info=await cr.json(),number=digits(info.number??info.siren??info.company_number),company=safeText(info.formal_name??info.name);
  if(number!==siren||!company||info.sandbox===true||info.is_sandbox===true||["sandbox","test"].includes(info.environment)||["burger queen","tricatel"].includes(company.trim().toLowerCase()))return reply(422,{ok:false,stage,error:"COMPANY_OR_ENVIRONMENT_MISMATCH"});
  const productionConfirmed=info.sandbox===false||info.is_sandbox===false||info.environment==="production";
  if(action==="verify")return reply(200,{ok:true,connected:true,company,siren,identity_verified:true,production_confirmed:productionConfirmed,environment:productionConfirmed?"production":"unconfirmed"});
  if(action==="connect"){stage="save";if(await rpc("bp_einvoice_connection_save",{p_owner:owner,p_siren:siren,p_company:company,p_client_id:id,p_client_secret:secret})!==true)return reply(502,{ok:false,stage,error:"SAVE_FAILED"});return reply(200,{ok:true,connected:true,company,siren,identity_verified:true,production_confirmed:productionConfirmed,environment:productionConfirmed?"production":"unconfirmed"});}
  if(action==="list"){
   const direction=input.direction;if(direction!=="in"&&direction!=="out")return reply(400,{ok:false,error:"INVALID_DIRECTION"});
   stage="list";const r=await req(BASE+"/v1.beta/invoices?direction="+direction+"&limit=30&order=desc",{headers});if(!r.ok)return reply(502,{ok:false,stage,error:"LIST_FAILED",upstream_status:r.status});
   const v=await r.json();if(!Array.isArray(v?.data))return reply(502,{ok:false,stage,error:"LIST_SCHEMA_UNKNOWN"});
   const list=v.data.filter((x:any)=>validId(x.id)&&x.direction===direction).map((x:any)=>({id:String(x.id),direction,created_at:safeText(x.created_at),external_id:safeText(x.external_id),status:safeText(x.events?.at?.(-1)?.status_code)??safeText(x.events?.at?.(-1)?.status_text)??null}));
   return reply(200,{ok:true,connected:true,company,siren,direction,identity_verified:true,production_confirmed:productionConfirmed,items:list,returned:list.length,has_more:v.has_after===true||v.has_before===true});
  }
  if(action==="download"){
   if(!validId(input.invoice_id))return reply(400,{ok:false,error:"INVALID_INVOICE_ID"});
   stage="download";const r=await req(BASE+"/v1.beta/invoices/"+String(input.invoice_id)+"?format=original",{headers});
   if(!r.ok)return reply(502,{ok:false,stage,error:"DOWNLOAD_FAILED",upstream_status:r.status});
   const type=r.headers.get("content-type")??"";
   if(!/^(application\/(pdf|xml|octet-stream)|text\/xml)(;|$)/i.test(type))return reply(502,{ok:false,stage,error:"UNEXPECTED_FILE_TYPE"});
   if(Number(r.headers.get("content-length")??0)>10000000)return reply(413,{ok:false,error:"FILE_TOO_LARGE"});
   const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>10000000)return reply(413,{ok:false,error:"FILE_TOO_LARGE"});
   const pdf=bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70;
   if(!pdf&&!/^\s*(?:<\?xml|<[A-Za-z_])/.test(new TextDecoder().decode(bytes.slice(0,300))))return reply(502,{ok:false,error:"UNEXPECTED_FILE_CONTENT"});
   let binary="";for(let n=0;n<bytes.length;n+=8192)binary+=String.fromCharCode(...bytes.subarray(n,n+8192));
   return reply(200,{ok:true,file_base64:btoa(binary),mime:pdf?"application/pdf":"application/xml",filename:"facture-"+String(input.invoice_id)+(pdf?".pdf":".xml")});
  }
  if(action==="directory"){
   const target=digits(input.siren);if(!/^\d{9}$/.test(target))return reply(400,{ok:false,error:"INVALID_SIREN"});
   stage="directory";const r=await req(BASE+"/v1.beta/french_directory/entries?number="+target,{headers});if(!r.ok)return reply(502,{ok:false,stage,error:"DIRECTORY_FAILED"});
   const v=await r.json();if(!Array.isArray(v?.data))return reply(502,{ok:false,error:"DIRECTORY_SCHEMA_UNKNOWN"});
   return reply(200,{ok:true,entries:v.data.slice(0,30).map((x:any)=>({addressing_identifier:safeText(x.addressing_identifier)})).filter((x:any)=>x.addressing_identifier)});
  }
  return reply(400,{ok:false,error:"INVALID_ACTION"});
 }catch{return reply(502,{ok:false,stage,error:"REQUEST_FAILED"});}
});