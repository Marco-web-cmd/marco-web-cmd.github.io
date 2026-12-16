// Pure preflight for a future FR B2B e-invoice adapter.
// This module neither emits invoices nor asserts legal compliance.
// Explicit invoice identity and per-line taxes are mandatory; never guess from names.
export function preflightInvoice({invoice, seller, buyer} = {}) {
  const issues=[];
  const fail=(code)=>issues.push(code);
  const text=(x)=>typeof x==="string"&&x.trim().length>0;
  const digits=(x)=>String(x??"").replace(/\s/g,"");
  const validDate=(x)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
  const decimal=x=>typeof x==='number'||(typeof x==='string'&&/^\d+(?:\.\d+)?$/.test(x))?Number(x):NaN;
  const money=x=>{
    const n=decimal(x);
    return n>=0&&n<=1e9&&Math.round(n*100)/100===n?Math.round(n*100):null;
  };
  if(!invoice||!seller||!buyer)return {ready:false,issues:["MISSING_CONTEXT"]};
  for(const [role,p] of [["SELLER",seller],["BUYER",buyer]]){
    if(!text(p.name))fail(role+"_NAME");
    if(!/^\d{14}$/.test(digits(p.siret)))fail(role+"_SIRET");
    if(!text(p.street)||!text(p.city)||!/^\d{5}$/.test(String(p.postalCode??""))||p.country!=="FR")fail(role+"_ADDRESS");
    if(!text(p.routingId))fail(role+"_ROUTING");
  }
  if(!/^FR[A-Z0-9]{2}\d{9}$/.test(String(seller.vatNumber??"").replace(/\s/g,"")))fail("SELLER_VAT");
  if(buyer.kind!=="business")fail("B2B_ONLY");
  if(seller.id&&buyer.id&&seller.id===buyer.id)fail("SAME_PARTY");
  if(!text(invoice.number))fail("INVOICE_NUMBER");
  if(!validDate(invoice.date)||!validDate(invoice.dueDate)||invoice.dueDate<invoice.date)fail("INVOICE_DATES");
  if(invoice.currency!=="EUR")fail("EUR_ONLY");
  const special=["Acompte","Situation"].includes(invoice.type);
  if(invoice.type!=="Facture libre"&&(!special||invoice.incrementalAmountConfirmed!==true))fail("SPECIAL_INVOICE_NOT_SUPPORTED");
  if(invoice.finalized!==true)fail("NOT_FINALIZED");
  if(!text(invoice.clientId)||invoice.clientId!==buyer.id)fail("BUYER_LINK_REQUIRED");
  if(!text(invoice.paymentTerms)||!text(invoice.latePaymentTerms)||!text(invoice.recoveryFeeTerms)||!text(invoice.earlyPaymentDiscountTerms))fail("PAYMENT_TERMS");
  if(!Array.isArray(invoice.lines)||!invoice.lines.length)fail("LINES_REQUIRED");
  const reverse=invoice.taxTreatment==="FR_BTP_REVERSE_CHARGE";
  if(reverse&&(!/^FR[A-Z0-9]{2}\d{9}$/.test(String(buyer.vatNumber??"").replace(/\s/g,""))||invoice.reverseChargeEligibilityConfirmed!==true))fail("REVERSE_CHARGE_CONTEXT_REQUIRED");
  let net=0;const taxGroups=new Map();
  for(const [i,l] of (Array.isArray(invoice.lines)?invoice.lines:[]).entries()){
    if(!l||typeof l!=='object'){fail("LINE_"+i+"_INVALID");continue;}
    const n=money(l.netAmount),price=money(l.unitPrice),q=decimal(l.quantity),rate=decimal(l.vatRate);
    // Quantity has at most six decimals in the UBL encoder. Round the exact
    // cent price × millionths product, including decimal half-cent ties.
    const units=Math.round(q*1e6);
    const validQuantity=q>0&&q<=1e6&&units/1e6===q;
    const expected=validQuantity&&price!==null?
      Number((BigInt(price)*BigInt(units)+500000n)/1000000n):null;
    if(!text(l.description)||!text(l.unitCode)||n===null||price===null||expected!==n){fail("LINE_"+i+"_INVALID");continue;}
    if(reverse ? l.vatCategory!=="AE"||rate!==0 : l.vatCategory!=="S"||![5.5,10,20].includes(rate)){fail("LINE_"+i+"_VAT_NOT_SUPPORTED");continue;}
    net+=n;taxGroups.set(rate,(taxGroups.get(rate)??0)+n);
  }
  const tax=[...taxGroups].reduce((sum,[rate,n])=>sum+Math.round(n*rate/100),0);
  if(!Number.isSafeInteger(net+tax)||net<=0)fail("POSITIVE_NET_REQUIRED");
  const prepaid=money(invoice.prepaidAmount);
  if(prepaid===null||prepaid!==0)fail("PREPAYMENT_NOT_SUPPORTED");
  if(money(invoice.totalNet)!==net||money(invoice.totalVat)!==tax||money(invoice.totalGross)!==net+tax)fail("TOTALS_MISMATCH");
  return {ready:issues.length===0,issues,computed:{net:net/100,tax:tax/100,gross:(net+tax)/100}};
}
