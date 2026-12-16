// Administrative validation only; accepts no user-supplied invoice or URL.
import {mapBatiPilotInvoice} from "./batipilot-adapter.mjs";
import {sandboxInvoiceFixture} from "./sandbox-fixture.mjs";
const reply=(status:number,data:Record<string,unknown>)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
function equal(a:string,b:string){if(!a||!b||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function admin(req:Request){let modern=false;try{const k=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;modern=typeof k==="string"&&k.startsWith("sb_secret_")&&equal(req.headers.get("apikey")??"",k);}catch{}const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";return modern|| (!!legacy&&equal(req.headers.get("authorization")??"","Bearer "+legacy));}
function ruleCodes(value:unknown,depth=0,codes=new Set<string>()):Set<string>{
 if(depth>8||codes.size>=40||value===null||typeof value!=="object")return codes;
 for(const [k,v] of Object.entries(value)){
   if(typeof v==="string"&&/^(id|code|rule|rule_id|ruleId)$/i.test(k)&&/^(BR[-_]|PEPPOL[-_]|UBL[-_]|EN16931[-_]|XSD[-_])[A-Za-z0-9._:-]{1,100}$/.test(v))codes.add(v);
   else if(typeof v==="object")ruleCodes(v,depth+1,codes);
 }return codes;
}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return reply(405,{ok:false,error:"METHOD_NOT_ALLOWED"});
 if(!admin(req))return reply(403,{ok:false,error:"FORBIDDEN"});
 const generated=mapBatiPilotInvoice(sandboxInvoiceFixture());
 if(!generated.ok||!("xml" in generated)||typeof generated.xml!=="string"||!generated.xml.trim())
  return reply(422,{ok:false,stage:"local_generation",issues:generated.issues,invoice_sent:false});
 const xml=generated.xml;
 try{
  const form=new FormData();form.append("file",xml);
  const r=await fetch("https://api.superpdp.tech/v1.beta/validation_reports",{method:"POST",body:form,redirect:"error",signal:AbortSignal.timeout(20000)});
  if(!r.ok)return reply(502,{ok:false,stage:"validation",upstream_status:r.status,invoice_sent:false});
  const data=await r.json();const valid=data?.data?.[0]?.is_valid;
  if(typeof valid!=="boolean")return reply(502,{ok:false,stage:"validation",error:"UNKNOWN_REPORT_SCHEMA",invoice_sent:false});
  return reply(valid?200:422,{ok:valid,source:"BatiPilot",mode:"fictional_validation_only",format:"UBL",validation_passed:valid,rule_codes:[...ruleCodes(data)],invoice_sent:false});
 }catch{return reply(502,{ok:false,stage:"validation",error:"UPSTREAM_REQUEST_FAILED",invoice_sent:false});}
});
