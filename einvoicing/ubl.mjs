// Prototype: no network or production transmission. Regulatory validation required.
import {preflightInvoice} from "./preflight.mjs";
export function generateUbl(input) {
  const check=preflightInvoice(input);
  const issue=(...codes)=>({ok:false,issues:codes});
  if(!check.ready)return issue(...check.issues);
  const {invoice:i,seller:s,buyer:b}=input;
  const str=x=>String(x??"").trim();
  const digits=x=>str(x).replace(/\s/g,"");
  const validXml=x=>!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(String(x));
  const esc=x=>{if(!validXml(x))throw Error("INVALID_XML_CHARACTER");return String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));};
  const c=(k,v,a="")=>`<cbc:${k}${a}>${esc(v)}</cbc:${k}>`;
  const g=(k,v)=>`<cac:${k}>${v}</cac:${k}>`;
  const cents=x=>Math.round(Number(x)*100);
  const amount=(k,n)=>c(k,(n/100).toFixed(2),' currencyID="EUR"');
  const decimal=x=>{const n=Number(x);if(!Number.isFinite(n)||Math.abs(n*1000000-Math.round(n*1000000))>0.00001)throw Error("QUANTITY_PRECISION");return n.toFixed(6).replace(/\.?0+$/,"");};
  if(!["B1","S1","M1"].includes(i.billingFramework))return issue("BILLING_FRAMEWORK_REQUIRED");
  for(const [role,a] of [["SELLER",s],["BUYER",b]]){
    const siren=digits(a.siret).slice(0,9);
    if(a.routingScheme!=="0225"||!new RegExp("^"+siren+"(?:_[A-Za-z0-9._-]+)?$").test(str(a.routingId)))return issue(role+"_ROUTING_UNSUPPORTED");
    if(a.vatNumber&&(!/^FR[A-Z0-9]{2}\d{9}$/.test(digits(a.vatNumber))||!digits(a.vatNumber).endsWith(siren)))return issue(role+"_VAT_ID_MISMATCH");
  }
  if(digits(s.siret).slice(0,9)===digits(b.siret).slice(0,9))return issue("SAME_LEGAL_ENTITY");
  if(i.lines.length>1000)return issue("TOO_MANY_LINES");
  if(i.lines.some(l=>!/^[A-Z0-9]{2,3}$/.test(str(l.unitCode))))return issue("UNIT_CODE_REQUIRED");
  try{
    const party=a=>{
      const siren=digits(a.siret).slice(0,9);
      return g("Party",c("EndpointID",str(a.routingId),' schemeID="0225"')+
        g("PartyIdentification",c("ID",siren,' schemeID="0002"'))+
        g("PartyName",c("Name",a.name))+
        g("PostalAddress",c("StreetName",a.street)+c("CityName",a.city)+c("PostalZone",a.postalCode)+g("Country",c("IdentificationCode","FR")))+
        (a.vatNumber?g("PartyTaxScheme",c("CompanyID",digits(a.vatNumber))+g("TaxScheme",c("ID","VAT"))):"")+
        g("PartyLegalEntity",c("RegistrationName",a.name)+c("CompanyID",siren,' schemeID="0002"')+(a.legalForm?c("CompanyLegalForm",a.legalForm):"")));
    };
    const reverse=i.taxTreatment==="FR_BTP_REVERSE_CHARGE";
    const cat=(k,rate)=>g(k,c("ID",reverse?"AE":"S")+c("Percent",Number(rate))+(reverse&&k==="TaxCategory"?c("TaxExemptionReasonCode","VATEX-EU-AE")+c("TaxExemptionReason","Autoliquidation"):"")+g("TaxScheme",c("ID","VAT")));
    const groups=new Map();
    for(const l of i.lines)groups.set(Number(l.vatRate),(groups.get(Number(l.vatRate))??0)+cents(l.netAmount));
    const net=cents(check.computed.net),tax=cents(check.computed.tax),gross=cents(check.computed.gross);
    const subtotals=[...groups].sort((a,b)=>a[0]-b[0]).map(([rate,n])=>g("TaxSubtotal",amount("TaxableAmount",n)+amount("TaxAmount",Math.round(n*rate/100))+cat("TaxCategory",rate))).join("");
    const lines=i.lines.map((l,n)=>g("InvoiceLine",c("ID",n+1)+c("InvoicedQuantity",decimal(l.quantity),` unitCode="${esc(l.unitCode)}"`)+amount("LineExtensionAmount",cents(l.netAmount))+g("Item",c("Name",l.description)+cat("ClassifiedTaxCategory",l.vatRate))+g("Price",amount("PriceAmount",cents(l.unitPrice))))).join("");
    const xml='<?xml version="1.0" encoding="UTF-8"?>\n<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">'+
      c("UBLVersionID","2.1")+c("CustomizationID","urn:cen.eu:en16931:2017")+c("ProfileID",i.billingFramework)+c("ID",i.number)+c("IssueDate",i.date)+c("DueDate",i.dueDate)+c("InvoiceTypeCode",i.type==="Acompte"?"386":"380")+
      c("Note","#PMD#"+i.latePaymentTerms)+c("Note","#PMT#"+i.recoveryFeeTerms)+c("Note","#AAB#"+i.earlyPaymentDiscountTerms)+(s.legalForm?c("Note","#REG#"+s.legalForm):"")+c("DocumentCurrencyCode","EUR")+
      (i.buyerReference?c("BuyerReference",i.buyerReference):"")+(i.orderReference?g("OrderReference",c("ID",i.orderReference)):"")+
      g("AccountingSupplierParty",party(s))+g("AccountingCustomerParty",party(b))+
      g("PaymentTerms",c("Note",i.paymentTerms))+
      g("TaxTotal",amount("TaxAmount",tax)+subtotals)+
      g("LegalMonetaryTotal",amount("LineExtensionAmount",net)+amount("TaxExclusiveAmount",net)+amount("TaxInclusiveAmount",gross)+amount("PayableAmount",gross))+lines+"</Invoice>";
    return {ok:true,xml,issues:[],validation:"NOT_SUBMITTED_TO_REGULATORY_VALIDATOR",transmitted:false};
  }catch(e){return issue(e.message==="INVALID_XML_CHARACTER"||e.message==="QUANTITY_PRECISION"?e.message:"SERIALIZATION_FAILED");}
}
