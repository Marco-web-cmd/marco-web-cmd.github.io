import test from "node:test";
import assert from "node:assert/strict";
import {classifyReporting,preparePaymentRecord} from "./reporting.mjs";
function scope(){return {sellerEstablishedFR:true,sellerTaxablePerson:true,scopeConfirmed:true,outgoing:true,exemptUnder261To261E:false,publicSector:false,customerClass:"domesticB2B",vatDueBasis:"collection"};}
function data(){return {scope:scope(),invoice:{id:"i",number:"F1",providerDocumentId:"pa1",date:"2026-12-01",finalized:true,grossCents:17500},payment:{id:"p",invoiceId:"i",date:"2026-12-05",amountCents:10000,vatBreakdown:[{rate:20,amountCents:7000},{rate:10,amountCents:3000}]}};}
test("B2B services via lifecycle",()=>assert.ok((()=>classifyReporting(scope()).paymentChannel==="invoice_lifecycle")()));
test("B2C transaction and payment",()=>assert.ok((()=>{const r=classifyReporting({...scope(),customerClass:"domesticB2C"});return r.transactionReporting&&!r.eInvoice&&r.paymentReporting;})()));
test("reverse charge excludes payment reporting",()=>assert.ok((()=>!classifyReporting({...scope(),vatDueBasis:"reverseCharge"}).paymentReporting)()));
test("debits excluded from payment reporting",()=>assert.ok((()=>!classifyReporting({...scope(),vatDueBasis:"debits"}).paymentReporting)()));
test("cross-border needs review",()=>assert.ok((()=>!classifyReporting({...scope(),customerClass:"crossBorderB2B"}).ok)()));
test("unknown scope blocked",()=>assert.ok((()=>!classifyReporting({...scope(),scopeConfirmed:false}).ok)()));
test("payment record generated",()=>assert.ok((()=>preparePaymentRecord(data()).ok)()));
test("unallocated amount rejected",()=>assert.ok((()=>{const x=data();x.payment.vatBreakdown[0].amountCents=6000;return !preparePaymentRecord(x).ok;})()));
test("provider reference required",()=>assert.ok((()=>{const x=data();delete x.invoice.providerDocumentId;return !preparePaymentRecord(x).ok;})()));
test("duplicate VAT category rejected",()=>assert.ok((()=>{const x=data();x.payment.vatBreakdown[1].rate=20;return !preparePaymentRecord(x).ok;})()));
test("unlinked payment rejected",()=>assert.ok((()=>{const x=data();x.payment.invoiceId="other";return !preparePaymentRecord(x).ok;})()));
test("no transmission",()=>assert.ok((()=>preparePaymentRecord(data()).transmitted===false)()));