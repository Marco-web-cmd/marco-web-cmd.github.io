// Offline mapping prototype; caller must authenticate and load trusted rows.
import {generateUbl} from "./ubl.mjs";
export function mapBatiPilotInvoice({invoice,settings,client,snapshot}={}){
 const fail=(...issues)=>({ok:false,issues});
 if(!invoice||!settings||!client||!snapshot)return fail("MISSING_CONTEXT");
 // All rows must originate from a server-authorized owner scope. This pure adapter
 // does NOT authenticate the caller or attest a legally finalized snapshot.
 if(!invoice.user_id||invoice.user_id!==settings.user_id||invoice.user_id!==client.user_id)return fail("OWNER_MISMATCH");
 if(!invoice.id||!client.id||(invoice.client_id!=null&&invoice.client_id!==client.id)||snapshot.invoiceId!==invoice.id||snapshot.clientId!==client.id)return fail("EXPLICIT_LINK_REQUIRED");
 if(!Array.isArray(invoice.lignes)||!invoice.lignes.length||!Array.isArray(snapshot.lineTax)||snapshot.lineTax.length!==invoice.lignes.length)return fail("EXPLICIT_LINES_AND_TAX_REQUIRED");
 if(!Array.isArray(invoice.reglements)||invoice.reglements.length||Number(invoice.acompte)!==0)return fail("PAYMENT_CASE_NOT_SUPPORTED");
 if(invoice.statut!=="Envoyée"||snapshot.finalized!==true)return fail("NOT_FINALIZED");
 if(invoice.type_facture!=="Facture libre"&&(!["Acompte","Situation"].includes(invoice.type_facture)||snapshot.incrementalAmountConfirmed!==true))return fail("SPECIAL_INVOICE_NOT_SUPPORTED");
 if(invoice.tva_pct!=null&&snapshot.lineTax.some(t=>t?.vatRate==null||Number(t.vatRate)!==Number(invoice.tva_pct)))
   return fail("PRINTED_VAT_RATE_MISMATCH");
 const seller={...snapshot.seller,id:settings.user_id,name:settings.company,siret:settings.siret,vatNumber:settings.tva_num};
 const buyer={...snapshot.buyer,id:client.id,name:client.nom,siret:client.siret,street:client.adresse,city:client.ville,postalCode:client.code_postal};
 const normalized={seller,buyer,invoice:{
  number:invoice.numero,date:invoice.date,dueDate:invoice.echeance,type:invoice.type_facture,clientId:client.id,currency:"EUR",finalized:true,billingFramework:snapshot.billingFramework,
  paymentTerms:snapshot.paymentTerms,latePaymentTerms:snapshot.latePaymentTerms,recoveryFeeTerms:snapshot.recoveryFeeTerms,earlyPaymentDiscountTerms:snapshot.earlyPaymentDiscountTerms,
  buyerReference:snapshot.buyerReference,orderReference:snapshot.orderReference,
  taxTreatment:snapshot.taxTreatment,reverseChargeEligibilityConfirmed:snapshot.reverseChargeEligibilityConfirmed,incrementalAmountConfirmed:snapshot.incrementalAmountConfirmed,
  totalNet:invoice.total_ht,totalVat:invoice.total_tva,totalGross:invoice.total_ttc,prepaidAmount:invoice.acompte,
  lines:invoice.lignes.map((l,i)=>({description:l?.desc,quantity:l?.qte,unitPrice:l?.pu,netAmount:l?.total,unitCode:snapshot.lineTax[i]?.unitCode,vatRate:snapshot.lineTax[i]?.vatRate,vatCategory:snapshot.lineTax[i]?.vatCategory}))
 }};
 const result=generateUbl(normalized);
 return result.ok?{...result,sourceInvoiceId:invoice.id,source:"BatiPilot",mode:"offline-prototype"}:result;
}
