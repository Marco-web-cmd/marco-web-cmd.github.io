// Aggregate-only consent-based public measurement. No user identifiers, cookies, or stored referrers.
const origin="https://bati-pilot.fr";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
const pages=new Set(["home","diagnostic","partners","chantier","migration","demo","pricing","checklist"]);
const events=new Set(["page_view","diagnostic_complete","download","trial_click","partner_contact","estimate_complete","migration_preview","checklist_export","diagnostic_click"]);
const sources=new Set(["direct","instagram","facebook","tiktok","youtube","search","linkedin","partner","other"]);
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==origin)return reply(403,{ok:false});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{ok:false});
 try{
  const reader=req.body?.getReader();if(!reader)return reply(400,{ok:false});
  const chunks:Uint8Array[]=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>512){await reader.cancel();return reply(413,{ok:false});}chunks.push(value);}
  const raw=new Uint8Array(total);let at=0;for(const c of chunks){raw.set(c,at);at+=c.length;}
  const b=JSON.parse(new TextDecoder().decode(raw));
  if(!b||Object.keys(b).sort().join(",")!=="consent,event,page,source"||b.consent!==true||!pages.has(b.page)||!events.has(b.event)||!sources.has(b.source))return reply(400,{ok:false});
  const u=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!u||!key)return reply(503,{ok:false});
  const r=await fetch(u+"/rest/v1/rpc/bp_growth_record",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify({p_page:b.page,p_event:b.event,p_source:b.source}),signal:AbortSignal.timeout(6000)});
  if(!r.ok)return reply(503,{ok:false});
  const ok=await r.json();return reply(ok===true?200:429,{ok:ok===true});
 }catch{return reply(400,{ok:false});}
});