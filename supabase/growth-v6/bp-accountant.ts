// Authenticated accountant portal. Actor identity is resolved server-side; never trust a client-supplied actor.
const origin="https://bati-pilot.fr";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
const actions=new Set(["list","invite","accept","revoke","report","audit"]);
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==origin)return reply(403,{ok:false,error:"ORIGIN"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{ok:false,error:"METHOD"});
 try{
  const auth=req.headers.get("authorization")||"";
  if(!/^Bearer [A-Za-z0-9._-]+$/.test(auth))return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!anon||!key)return reply(503,{ok:false,error:"UNAVAILABLE"});
  const u=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth},signal:AbortSignal.timeout(6000)});
  if(!u.ok)return reply(401,{ok:false,error:"LOGIN_REQUIRED"});
  const user=await u.json();if(!user.id||!user.email_confirmed_at||user.is_anonymous===true)return reply(403,{ok:false,error:"VERIFIED_ACCOUNT_REQUIRED"});
  const reader=req.body?.getReader();if(!reader)return reply(400,{ok:false,error:"PAYLOAD"});
  const chunks:Uint8Array[]=[];let total=0;while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>2048){await reader.cancel();return reply(413,{ok:false,error:"PAYLOAD"});}chunks.push(value);}
  const raw=new Uint8Array(total);let at=0;for(const c of chunks){raw.set(c,at);at+=c.length;}
  const b=JSON.parse(new TextDecoder().decode(raw));if(!b||!actions.has(b.action)||!b.payload||typeof b.payload!=="object"||Array.isArray(b.payload)||Object.keys(b).sort().join(",")!=="action,payload")return reply(400,{ok:false,error:"PAYLOAD"});
  const allowed:Record<string,string[]>={list:[],invite:["email","confirm"],accept:["id"],revoke:["id"],audit:["id"],report:["id","from","to","export"]};
  if(Object.keys(b.payload).some(k=>!allowed[b.action].includes(k)))return reply(400,{ok:false,error:"PAYLOAD"});
  const r=await fetch(url+"/rest/v1/rpc/bp_accountant_action",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify({p_actor:user.id,p_action:b.action,p_payload:b.payload}),signal:AbortSignal.timeout(10000)});
  if(!r.ok)return reply(503,{ok:false,error:"UNAVAILABLE"});
  const data=await r.json();return reply(data.ok===true?200:403,data);
 }catch{return reply(400,{ok:false,error:"INVALID_REQUEST"});}
});