import Stripe from "https://esm.sh/stripe@13.3.0?target=deno";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.1";
const url=Deno.env.get("SUPABASE_URL")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const key=Deno.env.get("BP_STRIPE_SECRET_KEY")||"",priceId=Deno.env.get("BP_STRIPE_INTEGRAL_PRICE_ID")||"",mode=Deno.env.get("BP_STRIPE_MODE")||"";
const enabled=Deno.env.get("BP_BILLING_ENABLED")==="1"&&["live","test"].includes(mode)&&(key.startsWith("sk_"+mode+"_")||key.startsWith("rk_"+mode+"_"))&&priceId.startsWith("price_");
const origins=new Set(["https://bati-pilot.fr","https://www.bati-pilot.fr"]);
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")||"";
 const cors={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://bati-pilot.fr","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
 const reply=(status:number,obj:unknown)=>Response.json(obj,{status,headers:cors});
 if(origin&&!origins.has(origin))return reply(403,{error:"Origine non autorisée"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Méthode non autorisée"});
 const auth=req.headers.get("authorization")||"";
 if(!auth.startsWith("Bearer "))return reply(401,{error:"Session requise"});
 try{
 const authResp=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:auth},signal:AbortSignal.timeout(8000)});
 if(!authResp.ok)return reply(401,{error:"Session invalide"});
 const user=await authResp.json();
 if(!user.id||!user.email_confirmed_at)return reply(403,{error:"Confirmez votre adresse email"});
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:member,error:me}=await db.from("team_members").select("id").eq("member_user_id",user.id).eq("status","active").maybeSingle();
 if(me)throw Error("membership lookup");if(member)return reply(403,{error:"Seul le titulaire de l’entreprise peut gérer son abonnement"});
 const {data:setting,error:se}=await db.from("settings").select("user_id,company,siret,stripe_customer_id,stripe_subscription_id,subscription_status").eq("user_id",user.id).maybeSingle();
 if(se||!setting)return reply(409,{error:"Terminez la configuration de votre entreprise"});
 const action=(await req.json()).action;
 const configured=["live","test"].includes(mode)&&(key.startsWith("sk_"+mode+"_")||key.startsWith("rk_"+mode+"_"))&&priceId.startsWith("price_")&&(Deno.env.get("BP_STRIPE_WEBHOOK_SECRET")||"").startsWith("whsec_");
 if(action==="verify"){
  if(!configured)return reply(503,{error:"Configuration Stripe incomplète"});
  const check=new Stripe(key,{apiVersion:"2023-10-16",httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:0,timeout:10000});
  const [pr,portal]=await Promise.all([check.prices.retrieve(priceId),check.billingPortal.configurations.list({active:true,is_default:true,limit:1})]);
  const tariff=pr.active&&pr.currency==="eur"&&pr.unit_amount===2990&&pr.recurring?.interval==="month"&&pr.recurring.interval_count===1&&pr.livemode===(mode==="live");
  const cancellation=portal.data.some(x=>x.features.subscription_cancel.enabled&&x.features.subscription_cancel.mode==="at_period_end"&&x.features.invoice_history.enabled);
  return reply(tariff&&cancellation?200:503,{ok:tariff&&cancellation,tariff,portal:cancellation,webhook_secret_present:true,enabled:enabled&&configured,live:mode==="live"});
 }
 if(!enabled||!configured)return reply(503,{error:"Paiement en cours de validation"});
 const stripe=new Stripe(key,{apiVersion:"2023-10-16",httpClient:Stripe.createFetchHttpClient()});
 let cid=setting.stripe_customer_id;
 if(action==="portal"){
  if(!cid)return reply(409,{error:"Aucun abonnement lié"});
  const customer=await stripe.customers.retrieve(cid);
  if(customer.deleted||customer.metadata.bp_owner!==user.id)return reply(409,{error:"Compte de facturation à vérifier"});
  const portal=await stripe.billingPortal.sessions.create({customer:cid,return_url:"https://bati-pilot.fr/app.html"});
  return reply(200,{url:portal.url});
 }
 if(action!=="checkout")return reply(400,{error:"Action inconnue"});
 const company=String(setting.company||"").trim(),siret=String(setting.siret||"").replace(/\s/g,"");
 if(!company||!/^\d{14}$/.test(siret))return reply(422,{error:"Renseignez le nom et le SIRET de votre entreprise dans les paramètres avant de souscrire."});
 const price=await stripe.prices.retrieve(priceId);
 if(!price.active||price.currency!=="eur"||price.unit_amount!==2990||price.recurring?.interval!=="month"||price.recurring.interval_count!==1||price.livemode!==(mode==="live"))return reply(503,{error:"Tarif indisponible"});
 if(!cid){
  const customer=await stripe.customers.create({email:user.email,name:company,metadata:{bp_owner:user.id}},{idempotencyKey:"bp-integral-customer-"+user.id});
  cid=customer.id;
  const {data:bound,error}=await db.from("settings").update({stripe_customer_id:cid}).eq("user_id",user.id).is("stripe_customer_id",null).select("stripe_customer_id").maybeSingle();
  if(error)throw Error("customer binding");
  if(!bound){const {data:current}=await db.from("settings").select("stripe_customer_id").eq("user_id",user.id).single();cid=current?.stripe_customer_id;}
  if(!cid)throw Error("customer binding");
 }
 const customer=await stripe.customers.retrieve(cid);
 if(customer.deleted||customer.metadata.bp_owner!==user.id)return reply(409,{error:"Compte de facturation à vérifier"});
 const subs=await stripe.subscriptions.list({customer:cid,status:"all",limit:100});
 if(subs.data.some(s=>!["canceled","incomplete_expired"].includes(s.status)))return reply(409,{error:"Un abonnement existe déjà. Utilisez le portail de facturation."});
 const open=await stripe.checkout.sessions.list({customer:cid,status:"open",limit:10});
 const existing=open.data.find(s=>s.client_reference_id===user.id&&s.metadata?.bp_offer==="integral"&&s.url);
 if(existing)return reply(200,{url:existing.url});
 // Checkout version pinned separately to support the invoice footer on every subscription invoice.
 const params=new URLSearchParams({
 "mode":"subscription","customer":cid,"client_reference_id":user.id,
 "line_items[0][price]":priceId,"line_items[0][quantity]":"1",
 "metadata[bp_owner]":user.id,"metadata[bp_offer]":"integral",
 "subscription_data[metadata][bp_owner]":user.id,"subscription_data[metadata][bp_offer]":"integral",
 "subscription_data[invoice_settings][footer]":"TVA non applicable, art. L. 223 et s. du code des impositions sur les biens et services (CIBS).",
 "subscription_data[invoice_settings][custom_fields][0][name]":"SIRET client",
 "subscription_data[invoice_settings][custom_fields][0][value]":siret,
 "billing_address_collection":"required","customer_update[address]":"auto","customer_update[name]":"auto",
 "integration_identifier":"batipilot-integral-qvprmxtk",
 "success_url":"https://bati-pilot.fr/app.html?billing=success","cancel_url":"https://bati-pilot.fr/app.html?billing=cancel"});
 const result=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{Authorization:"Bearer "+key,"Stripe-Version":"2026-11-18.endive","Idempotency-Key":"bp-integral-checkout-v2-"+user.id+"-"+Math.floor(Date.now()/86400000),"Content-Type":"application/x-www-form-urlencoded"},body:params,signal:AbortSignal.timeout(20000)});
 if(!result.ok){console.error("billing checkout request rejected",result.status);return reply(503,{error:"Impossible d’ouvrir le paiement pour le moment"});}
 const session=await result.json();if(typeof session.url!=="string"||new URL(session.url).origin!=="https://checkout.stripe.com")throw Error("checkout url");
 return reply(200,{url:session.url});
 }catch(e){console.error("billing request failed",e instanceof Error?e.name:"unknown");return reply(503,{error:"Facturation temporairement indisponible"});}
});
