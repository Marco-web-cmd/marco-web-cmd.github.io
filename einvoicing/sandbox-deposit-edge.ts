// Administrator-only. Fixed fictional invoice, no customer data, no production onboarding.
import {mapBatiPilotInvoice} from "./batipilot-adapter.mjs";
import {sandboxInvoiceFixture} from "./sandbox-fixture.mjs";
const FIXTURE="BP-SANDBOX-2026-001", BASE="https://api.superpdp.tech", CLIENT="01a245ac-0a18-736c-ba3c-e2058d6077de";
const reply=(status:number,data:Record<string,unknown>)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
function equal(a:string,b:string){if(!a||!b||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function admin(req:Request){let modern=false;try{const k=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;modern=typeof k==="string"&&k.startsWith("sb_secret_")&&equal(req.headers.get("apikey")??"",k);}catch{}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";return modern|| (!!legacy&&equal(req.headers.get("authorization")??"","Bearer "+legacy));}
const request=(url:string,init:RequestInit={})=>fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(15000)});
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return reply(405,{ok:false,error:"METHOD_NOT_ALLOWED"});
 if(!admin(req))return reply(403,{ok:false,error:"FORBIDDEN"});
 let input;try{input=await req.json();}catch{return reply(400,{ok:false,error:"INVALID_JSON"});}
 const action=input?.action??"status";
 if(!["status","submit"].includes(action))return reply(400,{ok:false,error:"INVALID_ACTION"});
 if(action==="submit"&&input.confirm!=="SEND_BATIPILOT_FICTIONAL_INVOICE")return reply(400,{ok:false,error:"EXPLICIT_CONFIRMATION_REQUIRED"});
 const db=Deno.env.get("SUPABASE_URL"),role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!db||!role)return reply(503,{ok:false,error:"DB_CONFIGURATION_MISSING"});
 const table=db+"/rest/v1/bp_einvoice_sandbox_deposits";
 const dbheaders={apikey:role,Authorization:"Bearer "+role,"Content-Type":"application/json"};
 const selector="?fixture_id=eq."+FIXTURE;
 let stage="status",claimed=false,hash="";
 const getStatus=async()=>{const r=await request(table+selector+"&select=fixture_id,state,provider_document_id,payload_sha256,updated_at",{headers:dbheaders});if(!r.ok)throw Error("DB_READ_FAILED");const rows=await r.json();if(!Array.isArray(rows)||rows.length>1)throw Error("DB_READ_SCHEMA");return rows[0]??null;};
 const mark=async(state:string,providerId:string|null)=>{
  const r=await request(table+selector+"&payload_sha256=eq."+hash+"&state=eq.submitting",{method:"PATCH",headers:{...dbheaders,Prefer:"return=representation"},body:JSON.stringify({state,provider_document_id:providerId,updated_at:new Date().toISOString()})});
  if(!r.ok)return false;const rows=await r.json();return Array.isArray(rows)&&rows.length===1;
 };
 try{
  const previous=await getStatus();
  if(action==="status")return reply(200,{ok:true,environment:"sandbox",fixture:FIXTURE,deposit:previous?{state:previous.state,provider_document_id:previous.provider_document_id,updated_at:previous.updated_at}:null});
  if(previous)return reply(409,{ok:false,error:"DUPLICATE_BLOCKED",state:previous.state,provider_document_id:previous.provider_document_id,do_not_retry:true});
  stage="local_generation";const fixture=sandboxInvoiceFixture();
  if(fixture.invoice.numero!==FIXTURE||fixture.settings.company!=="Burger Queen"||fixture.client.nom!=="Tricatel"||!fixture.settings.siret.startsWith("000000002")||!fixture.client.siret.startsWith("000000001"))return reply(409,{ok:false,stage,error:"FIXTURE_GUARD"});
  const result=mapBatiPilotInvoice(fixture);
  if(!result.ok||!("xml" in result)||typeof result.xml!=="string"||!result.xml.trim())
   return reply(422,{ok:false,stage,issues:result.issues});
  const xml=result.xml;hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(xml)))).map(x=>x.toString(16).padStart(2,"0")).join("");
  const id=Deno.env.get("SUPERPDP_CLIENT_ID"),secret=Deno.env.get("SUPERPDP_CLIENT_SECRET");
  if(id!==CLIENT||!secret)return reply(409,{ok:false,error:"SANDBOX_CLIENT_REQUIRED"});
  stage="oauth";const tr=await request(BASE+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",client_id:id,client_secret:secret})});
  if(!tr.ok)return reply(502,{ok:false,stage,upstream_status:tr.status});const token=(await tr.json()).access_token;
  if(typeof token!=="string"||!token)return reply(502,{ok:false,stage,error:"INVALID_TOKEN"});
  const headers={Authorization:"Bearer "+token};
  stage="company";const cr=await request(BASE+"/v1.beta/companies/me",{headers});if(!cr.ok)return reply(502,{ok:false,stage,upstream_status:cr.status});
  if(String((await cr.json()).formal_name??"").trim().toLowerCase()!=="burger queen")return reply(409,{ok:false,stage,error:"UNEXPECTED_COMPANY"});
  stage="validation";const vf=new FormData();vf.append("file",xml);const vr=await request(BASE+"/v1.beta/validation_reports",{method:"POST",body:vf});
  if(!vr.ok)return reply(502,{ok:false,stage,upstream_status:vr.status});
  if((await vr.json())?.data?.[0]?.is_valid!==true)return reply(422,{ok:false,stage,error:"INVALID_INVOICE"});
  // Atomic unique INSERT; no network submission until its commit is confirmed.
  stage="claim";const claim=await request(table+"?on_conflict=fixture_id",{method:"POST",headers:{...dbheaders,Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({fixture_id:FIXTURE,payload_sha256:hash,state:"submitting"})});
  if(!claim.ok)return reply(502,{ok:false,stage,error:"CLAIM_NOT_CONFIRMED",do_not_retry:true});
  const claimedRows=await claim.json();
  if(!Array.isArray(claimedRows)||claimedRows.length!==1||claimedRows[0].fixture_id!==FIXTURE||claimedRows[0].payload_sha256!==hash||claimedRows[0].state!=="submitting")return reply(409,{ok:false,error:"DUPLICATE_OR_UNCONFIRMED_CLAIM",do_not_retry:true});
  claimed=true;
  stage="submit";const form=new FormData();form.append("file",new Blob([xml],{type:"application/xml"}),"BP-SANDBOX-2026-001.xml");
  const sr=await request(BASE+"/v1.beta/invoices",{method:"POST",headers,body:form});
  if(!sr.ok){const recorded=await mark("uncertain",null);return reply(502,{ok:false,stage,upstream_status:sr.status,submission:"uncertain",recorded,do_not_retry:true});}
  const data=await sr.json();const providerId=data?.id??data?.data?.id??null;
  if((typeof providerId!=="string"&&typeof providerId!=="number")||!String(providerId).trim()){const recorded=await mark("uncertain",null);return reply(202,{ok:false,stage,submission:"http_accepted_id_unconfirmed",recorded,do_not_retry:true});}
  stage="record";if(!await mark("submitted",String(providerId)))return reply(202,{ok:false,stage,submission:"http_accepted_record_unconfirmed",provider_document_id:String(providerId),do_not_retry:true});
  return reply(200,{ok:true,environment:"sandbox",source:"BatiPilot",fixture:FIXTURE,validation_passed:true,submission:"submitted",provider_document_id:String(providerId),delivery_confirmed:false,do_not_retry:true});
 }catch{if(claimed){try{await mark("uncertain",null);}catch{}}return reply(502,{ok:false,stage,error:"REQUEST_FAILED",do_not_retry:claimed||stage==="claim",submission:claimed?"uncertain":"not_confirmed"});}
});
