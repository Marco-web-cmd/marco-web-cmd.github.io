import Stripe from "https://esm.sh/stripe@13.3.0?target=deno";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.49.1";
const key=Deno.env.get("BP_STRIPE_SECRET_KEY")||"",secret=Deno.env.get("BP_STRIPE_WEBHOOK_SECRET")||"",price=Deno.env.get("BP_STRIPE_INTEGRAL_PRICE_ID")||"",mode=Deno.env.get("BP_STRIPE_MODE")||"";
const enabled=Deno.env.get("BP_BILLING_ENABLED")==="1"&&["live","test"].includes(mode)&&(key.startsWith("sk_"+mode+"_")||key.startsWith("rk_"+mode+"_"))&&secret.startsWith("whsec_")&&price.startsWith("price_");
Deno.serve(async(req)=>{
 if(req.method!=="POST")return new Response("Method not allowed",{status:405});
 const signature=req.headers.get("stripe-signature");
 if(!signature)return new Response("Signature required",{status:400});
 if(!secret.startsWith("whsec_")||!["live","test"].includes(mode)||!(key.startsWith("sk_"+mode+"_")||key.startsWith("rk_"+mode+"_")))return new Response("Billing configuration missing",{status:503});
 const stripe=new Stripe(key,{apiVersion:"2023-10-16",httpClient:Stripe.createFetchHttpClient()});
 let event:Stripe.Event;
 try{const raw=await req.text();if(raw.length>1000000)return new Response("Too large",{status:413});event=await stripe.webhooks.constructEventAsync(raw,signature,secret,300,Stripe.createSubtleCryptoProvider());}
 catch{return new Response("Invalid signature",{status:400});}
 if(event.livemode!==(mode==="live"))return new Response("Wrong mode",{status:400});
 // Non-financial proof of delivery: a signed update of the configured catalog price.
 if(event.type==="price.updated"&&(event.data.object as any)?.id===price){console.info("BatiPilot verified Stripe catalog webhook",event.id);return Response.json({received:true,signature_verified:true});}
 if(!enabled)return new Response("Billing not enabled",{status:503});
 try{
 const o:any=event.data.object;let sid:string|undefined;
 const risk=["charge.dispute.created","charge.refunded","radar.early_fraud_warning.created","checkout.session.async_payment_failed"].includes(event.type);
 const idOf=(x:any):string|undefined=>typeof x==="string"?x:typeof x?.id==="string"?x.id:undefined;
 if(risk){
  if(event.type==="checkout.session.async_payment_failed"){
   if(o.mode!=="subscription")return Response.json({received:true});sid=idOf(o.subscription);
  }else{
   const chargeId=event.type==="charge.refunded"?idOf(o):idOf(o.charge);
   if(chargeId){const ch=await stripe.charges.retrieve(chargeId);const invId=idOf(ch.invoice);if(invId){const inv=await stripe.invoices.retrieve(invId);sid=idOf(inv.subscription);}}
  }
 }else if(event.type==="checkout.session.completed"||event.type==="checkout.session.async_payment_succeeded"){if(o.mode!=="subscription"||o.payment_status!=="paid")return Response.json({received:true});sid=typeof o.subscription==="string"?o.subscription:undefined;}
 else if(["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted"].includes(event.type))sid=o.id;
 else if(["invoice.payment_failed","invoice.paid"].includes(event.type))sid=typeof o.subscription==="string"?o.subscription:undefined;
 if(!sid)return Response.json({received:true});
 const sub=await stripe.subscriptions.retrieve(sid);
 if(sub.metadata.bp_offer!=="integral"||sub.items.data.length!==1||sub.items.data[0].price.id!==price||sub.items.data[0].quantity!==1)return Response.json({received:true});
 const owner=sub.metadata.bp_owner,cid=typeof sub.customer==="string"?sub.customer:sub.customer.id;
 if(!/^[0-9a-f-]{36}$/i.test(owner))throw Error("owner");
 const customer=await stripe.customers.retrieve(cid);
 if(customer.deleted||customer.metadata.bp_owner!==owner)throw Error("customer");
 const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",{auth:{persistSession:false,autoRefreshToken:false}});
 if(risk){
  const {data,error}=await db.rpc("bp_integral_billing_risk",{p_owner:owner,p_customer:cid,p_subscription:sid,p_event:event.id,p_type:event.type,p_event_at:event.created});
  if(error||data!==true)throw Error("incident journal");
  return Response.json({received:true,review_required:true});
 }
 // Do not convert an unpaid initial or asynchronously processing subscription into a paid entitlement.
 const invoiceId=idOf(sub.latest_invoice);
 const latest=invoiceId?await stripe.invoices.retrieve(invoiceId):null;
 const paid=sub.status==="active"&&latest?.status==="paid"&&latest.paid===true;
 if(!paid&&["incomplete","incomplete_expired","trialing","active"].includes(sub.status)){
  return Response.json({received:true,awaiting_payment:true});
 }
 const {data,error}=await db.rpc("bp_integral_billing_apply",{p_owner:owner,p_customer:cid,p_subscription:sid,p_active:paid,p_event:event.id,p_event_at:event.created});
 if(error||data!==true)throw Error("reconcile");
 return Response.json({received:true});
 }catch(e){console.error("billing event reconciliation failed",event.id);return new Response("Retry required",{status:500});}
});
