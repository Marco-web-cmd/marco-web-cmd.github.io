import test from "node:test";
import assert from "node:assert/strict";
import {preflightInvoice} from "./preflight.mjs";
const fixture=()=>({seller:{id:"s",name:"Test seller",siret:"12345678901234",street:"1 rue Test",city:"Paris",postalCode:"75001",country:"FR",routingId:"test-seller",vatNumber:"FR00123456789"},buyer:{id:"b",kind:"business",name:"Test buyer",siret:"98765432101234",street:"2 rue Test",city:"Paris",postalCode:"75002",country:"FR",routingId:"test-buyer"},invoice:{number:"DEMO-1",date:"2026-12-05",dueDate:"2027-01-05",currency:"EUR",type:"Facture libre",finalized:true,clientId:"b",paymentTerms:"30 jours",latePaymentTerms:"conditions test",recoveryFeeTerms:"40 EUR",earlyPaymentDiscountTerms:"aucun",prepaidAmount:0,totalNet:150,totalVat:25,totalGross:175,lines:[{description:"A",unitCode:"C62",quantity:2,unitPrice:50,netAmount:100,vatCategory:"S",vatRate:20},{description:"B",unitCode:"C62",quantity:1,unitPrice:50,netAmount:50,vatCategory:"S",vatRate:10}]}});
test("ordinary multi-rate B2B fixture",()=>assert.equal(preflightInvoice(fixture()).ready,true));
test("mismatched totals",()=>{const f=fixture();f.invoice.totalGross=180;assert.ok(preflightInvoice(f).issues.includes("TOTALS_MISMATCH"));});
test("unlinked buyer",()=>{const f=fixture();f.invoice.clientId="other";assert.ok(preflightInvoice(f).issues.includes("BUYER_LINK_REQUIRED"));});
test("draft",()=>{const f=fixture();f.invoice.finalized=false;assert.ok(preflightInvoice(f).issues.includes("NOT_FINALIZED"));});
test("reverse charge blocked",()=>{const f=fixture();f.invoice.lines[0].vatCategory="AE";assert.ok(preflightInvoice(f).issues.includes("LINE_0_VAT_NOT_SUPPORTED"));});
test("deposit blocked",()=>{const f=fixture();f.invoice.type="Acompte";assert.ok(preflightInvoice(f).issues.includes("SPECIAL_INVOICE_NOT_SUPPORTED"));});
test("private customer blocked",()=>{const f=fixture();f.buyer.kind="consumer";assert.ok(preflightInvoice(f).issues.includes("B2B_ONLY"));});
test("missing terms blocked",()=>{const f=fixture();delete f.invoice.recoveryFeeTerms;assert.ok(preflightInvoice(f).issues.includes("PAYMENT_TERMS"));});
test("impossible date blocked",()=>{const f=fixture();f.invoice.date="2026-02-30";assert.ok(preflightInvoice(f).issues.includes("INVOICE_DATES"));});
test('round a half cent exactly at six-digit quantity precision',()=>{
 const f=fixture();
 Object.assign(f.invoice.lines[0],{quantity:1.005,unitPrice:1,netAmount:1.01});
 Object.assign(f.invoice,{totalNet:51.01,totalVat:5.2,totalGross:56.21});
 assert.equal(preflightInvoice(f).ready,true);
});
test('invalid lines are reported without exceptions or type coercion',()=>{
 for(const row of [null,{unitPrice:true},{quantity:1.0000001},{unitPrice:'   '},{vatRate:true}]){
  const f=fixture();
  f.invoice.lines[0]=row&&{...f.invoice.lines[0],...row};
  assert.equal(preflightInvoice(f).ready,false);
 }
});
