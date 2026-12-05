// Sandbox manual connection, scoped to the current BatiPilot user. No invoice writes.
const BASE="https://api.superpdp.tech";
const ORIGINS=new Set(["https://bati-pilot.fr","https://www.bati-pilot.fr"]);
const companyNames=["Burger Queen","Tricatel"];
const request=(url:string,init:RequestInit={})=>fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(12000)});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")??"";
 const cors:Record<string,string>={"Cache-Control":"no-store","Vary":"Origin"};
 if(ORIGINS.has(origin)){cors["Access-Control-Allow-Origin"]=origin;cors["Access-Control-Allow-Headers"]="authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version";cors["Access-Control-Allow-Methods"]="POST, OPTIONS";}
 const reply=(status:number,data:Record<string,unknown>)=>Response.json(data,{status,headers:cors});
 if(origin&&!ORIGINS.has(origin))return reply(403,{ok:false,error:"ORIGIN_NOT_ALLOWED"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{ok:false,error:"METHOD_NOT_ALLOWED"});
 const bearer=req.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(bearer))return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
 const db=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!db||!anon||!role)return reply(503,{ok:false,error:"SERVER_CONFIGURATION"});
 const rpc=async(name:string,args:Record<string,unknown>)=>{
  const r=await request(db+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:role,Authorization:"Bearer "+role,"Content-Type":"application/json"},body:JSON.stringify(args)});
  if(!r.ok)throw Error("STORAGE_FAILED");return await r.json();
 };
 let stage="auth";
 try{
  const auth=await request(db+"/auth/v1/user",{headers:{apikey:anon,Authorization:bearer}});
  if(!auth.ok)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const user=await auth.json();if(typeof user.id!=="string"||user.is_anonymous===true)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const owner=user.id;
  stage="input";const raw=await req.text();if(raw.length>8192)return reply(413,{ok:false,error:"INPUT_TOO_LARGE"});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{ok:false,error:"INVALID_JSON"});}
  const action=input?.action??"status";
  if(!["connect","status","list","disconnect"].includes(action))return reply(400,{ok:false,error:"INVALID_ACTION"});
  if(action==="disconnect"){stage="disconnect";await rpc("bp_einvoice_sandbox_disconnect",{p_owner:owner});return reply(200,{ok:true,connected:false});}
  let company:string,id:string,secret:string;
  if(action==="connect"){
   company=input.company;id=input.client_id;secret=input.client_secret;
   if(input.confirm!=="SANDBOX_ONLY"||!companyNames.includes(company)||typeof id!=="string"||!id.trim()||id.length>200||typeof secret!=="string"||!secret.trim()||secret.length>4096)return reply(400,{ok:false,error:"SANDBOX_CREDENTIALS_REQUIRED"});
  }else{
   stage="load";const saved=await rpc("bp_einvoice_sandbox_load",{p_owner:owner});
   if(!saved)return reply(200,{ok:true,connected:false});
   company=saved.company;id=saved.credentials?.client_id;secret=saved.credentials?.client_secret;
   if(!companyNames.includes(company)||typeof id!=="string"||typeof secret!=="string")return reply(502,{ok:false,error:"INVALID_SAVED_CONNECTION"});
   if(action==="status")return reply(200,{ok:true,connected:true,company,environment:"sandbox_declared",live_connection_not_checked:true});
  }
  stage="oauth";
  const tr=await request(BASE+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",client_id:id,client_secret:secret})});
  if(!tr.ok)return reply(422,{ok:false,stage,error:"CREDENTIALS_REJECTED",upstream_status:tr.status});
  const token=(await tr.json()).access_token;if(typeof token!=="string"||!token)return reply(502,{ok:false,stage,error:"INVALID_TOKEN"});
  const headers={Authorization:"Bearer "+token};
  stage="company";const cr=await request(BASE+"/v1.beta/companies/me",{headers});if(!cr.ok)return reply(502,{ok:false,stage,error:"COMPANY_UNAVAILABLE"});
  const info=await cr.json();if(String(info.formal_name??"").trim().toLowerCase()!==company.toLowerCase())return reply(422,{ok:false,stage,error:"COMPANY_MISMATCH"});
  // Sandbox-only attestation by user; no mutating provider endpoint is used.
  if(action==="connect"){stage="save";if(await rpc("bp_einvoice_sandbox_save",{p_owner:owner,p_company:company,p_client_id:id,p_client_secret:secret})!==true)return reply(502,{ok:false,stage,error:"SAVE_FAILED"});}
  const counts:Record<string,number>={};for(const dir of ["in","out"]){stage="list_"+dir;const r=await request(BASE+"/v1.beta/invoices?direction="+dir+"&limit=10",{headers});if(!r.ok)return reply(502,{ok:false,stage,error:"LIST_FAILED",connection_saved:action==="connect"});const v=await r.json();const rows=Array.isArray(v)?v:Array.isArray(v?.data)?v.data:Array.isArray(v?.invoices)?v.invoices:null;if(!rows)return reply(502,{ok:false,stage,error:"LIST_SCHEMA_UNKNOWN",connection_saved:action==="connect"});counts[dir]=rows.length;}
  return reply(200,{ok:true,connected:true,company,environment:"sandbox_declared",returned_counts:counts,limit:10,invoice_sent:false});
 }catch{return reply(502,{ok:false,stage,error:"REQUEST_FAILED"});}
});