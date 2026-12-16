import {mapBatiPilotInvoice} from "./batipilot-adapter.mjs";
const BASE="https://api.superpdp.tech", origins=new Set(["https://bati-pilot.fr","https://www.bati-pilot.fr"]);
const req=(url:string,init:RequestInit={})=>fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(20000)});
const uuid=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const digits=(x:unknown)=>String(x??"").replace(/\s/g,"");
const short=(x:unknown)=>typeof x==="string"&&x.trim().length>0&&x.length<=1000;
Deno.serve(async(request:Request)=>{
 const origin=request.headers.get("origin")??"",cors:Record<string,string>={"Cache-Control":"no-store","Vary":"Origin"};
 if(origins.has(origin)){cors["Access-Control-Allow-Origin"]=origin;cors["Access-Control-Allow-Headers"]="authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version";cors["Access-Control-Allow-Methods"]="POST, OPTIONS";}
 const reply=(status:number,data:Record<string,unknown>)=>Response.json(data,{status,headers:cors});
 if(origin&&!origins.has(origin))return reply(403,{ok:false,error:"ORIGIN_NOT_ALLOWED"});
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(request.method!=="POST")return reply(405,{ok:false,error:"METHOD_NOT_ALLOWED"});
 const bearer=request.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(bearer))return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
 const db=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!db||!anon||!role)return reply(503,{ok:false,error:"SERVER_CONFIGURATION"});
 const priv={apikey:role,Authorization:"Bearer "+role,"Content-Type":"application/json"};
 const rpc=async(name:string,args:Record<string,unknown>)=>{const r=await req(db+"/rest/v1/rpc/"+name,{method:"POST",headers:priv,body:JSON.stringify(args)});if(!r.ok)throw Error("STORAGE_FAILED");return r.json();};
 const get=async(path:string)=>{const r=await req(db+"/rest/v1/"+path,{headers:priv});if(!r.ok)throw Error("DATABASE_READ_FAILED");return r.json();};
 let stage="auth",claimed=false,owner="",invoiceId="",hash="";
 const mark=(state:string,provider:string|null)=>rpc("bp_einvoice_mark",{p_owner:owner,p_invoice:invoiceId,p_hash:hash,p_state:state,p_provider:provider});
 try{
  const a=await req(db+"/auth/v1/user",{headers:{apikey:anon,Authorization:bearer}});
  if(!a.ok)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});const user=await a.json();if(!uuid(user.id)||user.is_anonymous===true)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});owner=user.id;
  const raw=await request.text();if(raw.length>100000)return reply(413,{ok:false,error:"INPUT_TOO_LARGE"});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{ok:false,error:"INVALID_JSON"});}
  const action=input?.action;invoiceId=input?.invoice_id;
  if(!["preview","submit","status"].includes(action)||!uuid(invoiceId))return reply(400,{ok:false,error:"INVALID_INPUT"});
  if(action==="submit"&&(!user.email_confirmed_at||await rpc("bp_pa_may_write",{p_owner:owner})!==true))return reply(403,{ok:false,error:"ACTIVE_OWNER_REQUIRED"});
  stage="journal";const journal=await get("bp_einvoice_issued?select=state,provider_document_id,invoice_number,payload_sha256,updated_at,xml&owner_id=eq."+owner+"&invoice_id=eq."+invoiceId+"&limit=1");
  if(journal[0]){const {xml,...metadata}=journal[0];return reply(action==="submit"?409:200,{ok:action!=="submit",error:action==="submit"?"ALREADY_CLAIMED":undefined,existing:true,...metadata,...(action==="preview"?{xml}:{}),do_not_retry:true});}
  if(action==="status")return reply(200,{ok:true,existing:false});
  if(!uuid(input.client_id)||input.confirm_identity!==true)return reply(400,{ok:false,error:"CONFIRM_CUSTOMER_IDENTITY"});
  stage="source";const [invoices,settings,clients]=await Promise.all([get("factures_client?select=*&id=eq."+invoiceId+"&user_id=eq."+owner+"&limit=1"),get("settings?select=*&user_id=eq."+owner+"&limit=2"),get("clients?select=*&id=eq."+input.client_id+"&user_id=eq."+owner+"&limit=1")]);
  if(invoices.length!==1||settings.length!==1||clients.length!==1)return reply(404,{ok:false,error:"SOURCE_NOT_FOUND"});
  const f=invoices[0],s=settings[0],b=clients[0],siren=digits(s.siret).slice(0,9);
  if(f.client_id&&f.client_id!==input.client_id)return reply(409,{ok:false,error:"INVOICE_CUSTOMER_MISMATCH"});
  if(f.statut!=="Brouillon"||!["Facture libre","Acompte","Situation"].includes(f.type_facture))return reply(422,{ok:false,error:"UNSUPPORTED_DRAFT_TYPE"});
  if(f.type_facture!=="Facture libre"&&input.incremental_amount_confirmed!==true)return reply(422,{ok:false,error:"CONFIRM_INCREMENTAL_AMOUNT_NOT_CUMULATIVE"});
  if(!Array.isArray(f.lignes)||!f.lignes.length||!Array.isArray(f.reglements)||f.reglements.length||Number(f.acompte)!==0)return reply(422,{ok:false,error:"DETAILED_UNPAID_INVOICE_REQUIRED"});
  if(!/^\d{14}$/.test(digits(s.siret))||!/^\d{14}$/.test(digits(b.siret))||!short(f.numero)||String(f.numero).length>200)return reply(422,{ok:false,error:"IDENTITY_OR_NUMBER_REQUIRED"});
  // Explicit per-line units and tax; no inferred VAT or silently changed totals.
  if(!Array.isArray(input.line_tax)||input.line_tax.length!==f.lignes.length)return reply(422,{ok:false,error:"EXPLICIT_LINE_TAX_REQUIRED"});
  const reverse=input.tax_treatment==="FR_BTP_REVERSE_CHARGE";
  if(input.tax_treatment!=="STANDARD"&&!reverse)return reply(422,{ok:false,error:"TAX_TREATMENT_REQUIRED"});
  if(reverse&&input.reverse_charge_confirmed!==true)return reply(422,{ok:false,error:"REVERSE_CHARGE_ELIGIBILITY_REQUIRED"});
  const snapshot={invoiceId:f.id,clientId:b.id,finalized:true,billingFramework:input.billing_framework,paymentTerms:input.payment_terms,latePaymentTerms:input.late_terms,recoveryFeeTerms:input.recovery_terms,earlyPaymentDiscountTerms:input.discount_terms,taxTreatment:reverse?"FR_BTP_REVERSE_CHARGE":"STANDARD",reverseChargeEligibilityConfirmed:reverse&&input.reverse_charge_confirmed===true,incrementalAmountConfirmed:input.incremental_amount_confirmed===true,
   seller:{street:input.seller_street,city:input.seller_city,postalCode:input.seller_postal,country:"FR",routingId:input.seller_routing,routingScheme:"0225",legalForm:input.seller_legal_form},
   buyer:{kind:"business",country:"FR",routingId:input.buyer_routing,routingScheme:"0225",vatNumber:input.buyer_vat},
   lineTax:input.line_tax.map((x:any)=>({unitCode:x?.unitCode,vatCategory:reverse?"AE":"S",vatRate:x?.vatRate}))};
  const generated=mapBatiPilotInvoice({invoice:{...f,statut:"Envoyée"},settings:s,client:b,snapshot});
  if(!generated.ok||!("xml" in generated)||typeof generated.xml!=="string"||!generated.xml.trim())
   return reply(422,{ok:false,error:"PREFLIGHT_FAILED",issues:generated.issues});
  const xml=generated.xml;hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(xml)))).map(x=>x.toString(16).padStart(2,"0")).join("");
  if(action==="preview")return reply(200,{ok:true,xml,payload_sha256:hash,number:f.numero,total_gross:f.total_ttc,validation:"LOCAL_ONLY"});
  if(input.confirm!=="EMIT_PRODUCTION_AND_ACCEPT_PROVIDER_FEES"||input.payload_sha256!==hash)return reply(409,{ok:false,error:"PREVIEW_AND_EXPLICIT_CONFIRMATION_REQUIRED"});
  stage="connection";const saved=await rpc("bp_einvoice_connection_load",{p_owner:owner});
  if(!saved||saved.siren!==siren)return reply(422,{ok:false,error:"CONNECT_PRODUCTION_FIRST"});
  const id=saved.credentials?.client_id,secret=saved.credentials?.client_secret;if(typeof id!=="string"||typeof secret!=="string")return reply(502,{ok:false,error:"INVALID_CREDENTIALS"});
  const tr=await req(BASE+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",client_id:id,client_secret:secret})});
  if(!tr.ok)return reply(422,{ok:false,error:"CREDENTIALS_REJECTED"});
  const token=(await tr.json()).access_token;if(typeof token!=="string"||!token)return reply(502,{ok:false,error:"INVALID_TOKEN"});
  const headers={Authorization:"Bearer "+token};
  stage="company";const cr=await req(BASE+"/v1.beta/companies/me",{headers});if(!cr.ok)return reply(502,{ok:false,error:"COMPANY_UNAVAILABLE"});const info=await cr.json();
  if(digits(info.number??info.siren??info.company_number)!==siren||info.sandbox===true||info.is_sandbox===true||["sandbox","test"].includes(info.environment)||/^00000000[12]$/.test(siren))return reply(422,{ok:false,error:"COMPANY_OR_ENVIRONMENT_MISMATCH"});
  // Production emission requires affirmative environment identification, not just absence of a sandbox flag.
  if(!(info.sandbox===false||info.is_sandbox===false||info.environment==="production"))return reply(422,{ok:false,error:"PRODUCTION_ENVIRONMENT_NOT_CONFIRMED"});
  stage="validation";const vf=new FormData();vf.append("file",xml);const vr=await req(BASE+"/v1.beta/validation_reports",{method:"POST",body:vf});
  if(!vr.ok)return reply(502,{ok:false,stage,error:"VALIDATOR_UNAVAILABLE"});
  if((await vr.json())?.data?.[0]?.is_valid!==true)return reply(422,{ok:false,stage,error:"REGULATORY_VALIDATION_FAILED"});
  stage="claim";if(await rpc("bp_einvoice_claim",{p_owner:owner,p_invoice:invoiceId,p_siren:siren,p_expected:f,p_xml:xml,p_hash:hash})!==true)return reply(409,{ok:false,error:"DUPLICATE_OR_SOURCE_CHANGED",do_not_retry:true});
  claimed=true;stage="submit";const form=new FormData();form.append("file",new Blob([xml],{type:"application/xml"}),"invoice.xml");
  const sr=await req(BASE+"/v1.beta/invoices",{method:"POST",headers,body:form});
  if(!sr.ok){await mark("uncertain",null);return reply(502,{ok:false,stage,error:"DEPOSIT_UNCERTAIN",upstream_status:sr.status,do_not_retry:true});}
  const data=await sr.json(),provider=data?.id??data?.data?.id??null;
  if((typeof provider!=="number"&&typeof provider!=="string")||!String(provider).trim()){await mark("uncertain",null);return reply(202,{ok:false,stage,error:"DEPOSIT_ID_UNCONFIRMED",do_not_retry:true});}
  stage="record";if(await mark("submitted",String(provider))!==true)return reply(202,{ok:false,stage,error:"DEPOSIT_RECORD_UNCONFIRMED",provider_document_id:String(provider),do_not_retry:true});
  return reply(200,{ok:true,state:"submitted",provider_document_id:String(provider),delivery_confirmed:false,do_not_retry:true});
 }catch{if(claimed){try{await mark("uncertain",null);}catch{}}return reply(502,{ok:false,stage,error:"REQUEST_FAILED",do_not_retry:claimed||stage==="claim"});}
});
