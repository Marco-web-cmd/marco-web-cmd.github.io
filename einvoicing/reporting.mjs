// Limited domestic outgoing scope; no regulatory payload or transmission. Trusted tax classification required.
export function classifyReporting(x){
 const fail=code=>({ok:false,code});
 if(!x||x.sellerEstablishedFR!==true||x.sellerTaxablePerson!==true)return fail("SELLER_SCOPE_REVIEW");
 if(x.scopeConfirmed!==true||x.outgoing!==true||x.exemptUnder261To261E!==false||x.publicSector!==false)return fail("SCOPE_REVIEW_REQUIRED");
 if(!["domesticB2B","domesticB2C","crossBorderB2B"].includes(x.customerClass))return fail("CUSTOMER_CLASS_REQUIRED");
 if(x.customerClass==="crossBorderB2B"&&x.crossBorderReportingConfirmed!==true)return fail("CROSS_BORDER_REVIEW_REQUIRED");
 if(!["collection","debits","delivery","reverseCharge","notApplicable"].includes(x.vatDueBasis))return fail("VAT_DUE_BASIS_REQUIRED");
 const invoice=x.customerClass==="domesticB2B",transaction=!invoice;
 const payment=x.vatDueBasis==="collection";
 return {ok:true,eInvoice:invoice,transactionReporting:transaction,paymentReporting:payment,paymentChannel:payment?(invoice?"invoice_lifecycle":"payment_reporting"):null,transmitted:false};
}
export function preparePaymentRecord({scope,invoice,payment}={}){
 const fail=code=>({ok:false,code});
 const classification=classifyReporting(scope);
 if(!classification.ok)return classification;
 if(!classification.paymentReporting)return fail("NO_PAYMENT_REPORT_FOR_CONFIRMED_SCOPE");
 const isDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 if(!invoice||!payment||typeof invoice.id!=="string"||!invoice.id||typeof payment.id!=="string"||!payment.id||payment.invoiceId!==invoice.id||invoice.finalized!==true)return fail("VERIFIED_PAYMENT_LINK_REQUIRED");
 if(!isDate(payment.date)||!isDate(invoice.date)||payment.date<invoice.date)return fail("PAYMENT_DATE_REVIEW_REQUIRED");
 if(classification.eInvoice&&(!invoice.number||!invoice.providerDocumentId))return fail("PROVIDER_INVOICE_REFERENCE_REQUIRED");
 if(!Number.isSafeInteger(payment.amountCents)||payment.amountCents<=0||!Number.isSafeInteger(invoice.grossCents)||invoice.grossCents<payment.amountCents)return fail("INVALID_PAYMENT_AMOUNT");
 if(!Array.isArray(payment.vatBreakdown)||!payment.vatBreakdown.length)return fail("EXPLICIT_VAT_ALLOCATION_REQUIRED");
 const rates=new Set();let sum=0;
 for(const row of payment.vatBreakdown){if(![0,5.5,10,20].includes(row.rate)||rates.has(row.rate)||!Number.isSafeInteger(row.amountCents)||row.amountCents<=0)return fail("INVALID_VAT_ALLOCATION");rates.add(row.rate);sum+=row.amountCents;}
 if(sum!==payment.amountCents)return fail("PAYMENT_ALLOCATION_MISMATCH");
 return {ok:true,record:{idempotencyKey:"payment:"+invoice.id+":"+payment.id,channel:classification.paymentChannel,invoiceNumber:invoice.number??null,providerDocumentId:invoice.providerDocumentId??null,paymentDate:payment.date,currency:"EUR",grossCents:sum,vatBreakdown:payment.vatBreakdown.map(r=>({...r}))},transmitted:false};
}
