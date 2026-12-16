// Scoped B2C domestic taxable single-rate transactions and service collections.
// User confirms classification, prior non-reporting and their provider's fees. No automatic retries.
const BASE="https://api.superpdp.tech",origins=new Set(["https://bati-pilot.fr","https://www.bati-pilot.fr"]);
const req=(url:string,init:RequestInit={})=>fetch(url,{...init,redirect:"error",signal:AbortSignal.timeout(20000)});
const uuid=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const digits=(x:unknown)=>String(x??"").replace(/\s/g,"");
function money(x:unknown):number|null{
 if(typeof x!=="number"&&typeof x!=="string")return null;
 const parts=/^(\d{1,10})(?:\.(\d{1,2})0*)?$/.exec(String(x));
 if(!parts)return null;
 const cents=Number(parts[1])*100+Number((parts[2]||"").padEnd(2,"0"));
 return cents<=100_000_000_000?cents:null;
}
const date=(x:unknown)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const euros=(c:number)=>(c/100).toFixed(2);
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
 const get=async(path:string)=>{const r=await req(db+"/rest/v1/"+path,{headers:priv});if(!r.ok)throw Error("DB_READ_FAILED");return r.json();};
 let stage="auth",claimed=false,selector="",kind="",key=0;
 const mark=async(state:string,providerId:string|null)=>{const r=await req(db+"/rest/v1/bp_einvoice_reporting?"+selector+"&state=eq.submitting",{method:"PATCH",headers:{...priv,Prefer:"return=representation"},body:JSON.stringify({state,provider_id:providerId,updated_at:new Date().toISOString()})});if(!r.ok)return false;const rows=await r.json();return Array.isArray(rows)&&rows.length===1;};
 try{
  const a=await req(db+"/auth/v1/user",{headers:{apikey:anon,Authorization:bearer}});
  if(!a.ok)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});const user=await a.json();if(!uuid(user.id)||user.is_anonymous===true)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const owner=user.id,raw=await request.text();if(raw.length>16000)return reply(413,{ok:false,error:"INPUT_TOO_LARGE"});
  let input;try{input=JSON.parse(raw);}catch{return reply(400,{ok:false,error:"INVALID_JSON"});}
  const action=input?.action,invoiceId=input?.invoice_id;
  if(!["preview","submit","status"].includes(action)||!uuid(invoiceId))return reply(400,{ok:false,error:"INVALID_INPUT"});
  if(action==="submit"&&(!user.email_confirmed_at||await rpc("bp_pa_may_write",{p_owner:owner})!==true))return reply(403,{ok:false,error:"ACTIVE_OWNER_REQUIRED"});
  stage="journal";const entries=await get("bp_einvoice_reporting?select=kind,source_key,state,provider_id,payload,updated_at&owner_id=eq."+owner+"&invoice_id=eq."+invoiceId);
  if(action==="status")return reply(200,{ok:true,entries:entries.map((x:any)=>({kind:x.kind,source_key:x.source_key,state:x.state,provider_id:x.provider_id,updated_at:x.updated_at}))});
  if(input.confirm_scope!==true||!["transaction","payment"].includes(input.kind)||!["TLB1","TPS1"].includes(input.category)||!["collection","debits","delivery"].includes(input.vat_basis))return reply(422,{ok:false,error:"CONFIRM_DOMESTIC_B2C_TAXABLE_SCOPE"});
  if((input.category==="TLB1"&&input.vat_basis!=="delivery")||(input.category==="TPS1"&&!["collection","debits"].includes(input.vat_basis)))return reply(422,{ok:false,error:"CATEGORY_TAX_BASIS_MISMATCH"});
  kind=input.kind;
  if(kind==="payment"&&!Number.isSafeInteger(input.payment_index))return reply(422,{ok:false,error:"PAYMENT_REPORT_SCOPE"});
  key=kind==="transaction"?0:input.payment_index+1;
  if(!Number.isSafeInteger(key)||key<0||(kind==="payment"&&(key<1||input.category!=="TPS1"||input.vat_basis!=="collection")))return reply(422,{ok:false,error:"PAYMENT_REPORT_SCOPE"});
  selector="owner_id=eq."+owner+"&invoice_id=eq."+invoiceId+"&kind=eq."+kind+"&source_key=eq."+key;
  const previous=entries.find((x:any)=>x.kind===kind&&x.source_key===key);
  if(previous)return reply(409,{ok:false,error:"ALREADY_REPORTED_OR_UNCERTAIN",state:previous.state,provider_id:previous.provider_id,do_not_retry:true});
  stage="source";const [invoices,settings,b2b]=await Promise.all([get("factures_client?select=*&id=eq."+invoiceId+"&user_id=eq."+owner+"&limit=1"),get("settings?select=siret&user_id=eq."+owner+"&limit=2"),get("bp_einvoice_issued?select=invoice_id&owner_id=eq."+owner+"&invoice_id=eq."+invoiceId+"&limit=1")]);
  if(invoices.length!==1||settings.length!==1)return reply(404,{ok:false,error:"SOURCE_NOT_FOUND"});
  if(b2b.length)return reply(409,{ok:false,error:"B2B_INVOICE_ALREADY_IN_EINVOICE_JOURNAL"});
  const f=invoices[0],siret=digits(settings[0].siret),siren=siret.slice(0,9);
  if(!/^\d{14}$/.test(siret)||/^00000000[12]$/.test(siren))return reply(422,{ok:false,error:"COMPLETE_COMPANY_SIRET"});
  if(!["Envoyée","Partiellement payée","Payée"].includes(f.statut)||f.type_facture!=="Facture libre"||money(f.acompte)!==0||!date(f.date)||typeof f.numero!=="string"||!f.numero.trim())return reply(422,{ok:false,error:"FINALIZED_STANDARD_INVOICE_REQUIRED"});
  const rate=Number(f.tva_pct),net=money(f.total_ht),vat=money(f.total_tva),gross=money(f.total_ttc);
  if(![5.5,10,20].includes(rate)||money(f.tva_pct)!==rate*100||net===null||net<=0||vat===null||gross===null||vat!==Math.round(net*rate/100)||gross!==net+vat)return reply(422,{ok:false,error:"SINGLE_RATE_TOTALS_MISMATCH"});
  let payload:any;
  if(kind==="transaction"){
   payload={date:f.date,currency:"EUR",role_code:"SE",category_code:input.category,tax_exclusive_amount:euros(net),tax_total:euros(vat),tax_subtotals:[{tax_percent:String(rate),taxable_amount:euros(net),tax_total:euros(vat)}]};
  }else{
   const transaction=entries.find((x:any)=>x.kind==="transaction"&&x.source_key===0&&x.state==="submitted");
   if(!transaction||transaction.payload?.category_code!=="TPS1")return reply(422,{ok:false,error:"REPORT_TRANSACTION_FIRST"});
   const payments=f.reglements;
   if(!Array.isArray(payments)||!payments[key-1])return reply(422,{ok:false,error:"PAYMENT_NOT_FOUND"});
   let total=0,amount=0;
   for(const [index,row] of payments.entries()){
    const cents=money(row?.montant);
    if(cents===null||cents<=0||total+cents>gross)return reply(422,{ok:false,error:"PAYMENT_TOTAL_MISMATCH"});
    total+=cents;
    if(index===key-1)amount=cents;
   }
   const payment=payments[key-1];if(!date(payment.date)||payment.date<f.date)return reply(422,{ok:false,error:"PAYMENT_DATE_REVIEW_REQUIRED"});
   payload={date:payment.date,subtotals:[{category_code:"TPS1",tax_percent:String(rate),amount:euros(amount),currency_code:"EUR"}]};
  }
  const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify({invoice:f.id,kind,key,payload,vat_basis:input.vat_basis}))))).map(x=>x.toString(16).padStart(2,"0")).join("");
  if(action==="preview")return reply(200,{ok:true,payload,fingerprint,kind,source_key:key,number:f.numero});
  if(input.confirm!=="REPORT_TO_PRODUCTION_AND_ACCEPT_FEES"||input.fingerprint!==fingerprint)return reply(409,{ok:false,error:"PREVIEW_AND_CONFIRM_REQUIRED"});
  stage="connection";const saved=await rpc("bp_einvoice_connection_load",{p_owner:owner});
  if(!saved||saved.siren!==siren)return reply(422,{ok:false,error:"CONNECT_PRODUCTION_FIRST"});
  const id=saved.credentials?.client_id,secret=saved.credentials?.client_secret;
  if(typeof id!=="string"||typeof secret!=="string")return reply(502,{ok:false,error:"INVALID_CREDENTIALS"});
  const tr=await req(BASE+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",client_id:id,client_secret:secret})});
  if(!tr.ok)return reply(422,{ok:false,error:"CREDENTIALS_REJECTED"});
  const token=(await tr.json()).access_token;if(typeof token!=="string"||!token)return reply(502,{ok:false,error:"INVALID_TOKEN"});
  const headers={Authorization:"Bearer "+token};
  stage="company";const cr=await req(BASE+"/v1.beta/companies/me",{headers});if(!cr.ok)return reply(502,{ok:false,error:"COMPANY_UNAVAILABLE"});const info=await cr.json();
  if(digits(info.number??info.siren??info.company_number)!==siren||info.sandbox===true||info.is_sandbox===true||["sandbox","test"].includes(info.environment)||!(info.sandbox===false||info.is_sandbox===false||info.environment==="production"))return reply(422,{ok:false,error:"PRODUCTION_ENVIRONMENT_NOT_CONFIRMED"});
  if(!["monthly","quarterly","simplified"].includes(info.vat_regime))return reply(422,{ok:false,error:"VERIFY_PROVIDER_VAT_REGIME"});
  if(input.category==="TPS1"&&info.has_vat_on_debits!==(input.vat_basis==="debits"))return reply(422,{ok:false,error:"VERIFY_PROVIDER_VAT_BASIS"});
  stage="claim";if(await rpc("bp_einvoice_reporting_claim",{p_owner:owner,p_invoice:invoiceId,p_siren:siren,p_expected:f,p_kind:kind,p_key:key,p_payload:payload})!==true)return reply(409,{ok:false,error:"DUPLICATE_OR_SOURCE_CHANGED",do_not_retry:true});
  claimed=true;stage="submit";
  const endpoint=kind==="transaction"?"/v1.beta/b2c_transactions":"/v1.beta/b2c_payments";
  const sr=await req(BASE+endpoint,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({data:[payload]})});
  if(!sr.ok){await mark("uncertain",null);return reply(502,{ok:false,stage,error:"REPORT_UNCERTAIN",upstream_status:sr.status,do_not_retry:true});}
  const data=await sr.json(),provider=data?.data?.[0]?.id;
  if((typeof provider!=="number"&&typeof provider!=="string")||!String(provider).trim()){await mark("uncertain",null);return reply(202,{ok:false,error:"REPORT_ID_UNCONFIRMED",do_not_retry:true});}
  stage="record";if(!await mark("submitted",String(provider)))return reply(202,{ok:false,error:"REPORT_RECORD_UNCONFIRMED",provider_id:String(provider),do_not_retry:true});
  return reply(200,{ok:true,state:"submitted",provider_id:String(provider),tax_authority_acceptance_confirmed:false,do_not_retry:true});
 }catch{if(claimed){try{await mark("uncertain",null);}catch{}}return reply(502,{ok:false,stage,error:"REQUEST_FAILED",do_not_retry:claimed||stage==="claim"});}
});
