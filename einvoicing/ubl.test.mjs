import test from "node:test";
import assert from "node:assert/strict";
import {generateUbl} from "./ubl.mjs";
function fixture(){
 return {seller:{id:"s",name:"Test & seller",siret:"12345678901234",street:"1 rue Test",city:"Paris",postalCode:"75001",country:"FR",routingId:"123456789",routingScheme:"0225",vatNumber:"FR00123456789"},buyer:{id:"b",kind:"business",name:"Test buyer",siret:"98765432101234",street:"2 rue Test",city:"Paris",postalCode:"75002",country:"FR",routingId:"987654321",routingScheme:"0225"},invoice:{number:"DEMO-1",date:"2026-12-05",dueDate:"2027-01-05",currency:"EUR",type:"Facture libre",billingFramework:"S1",finalized:true,clientId:"b",paymentTerms:"30 jours",latePaymentTerms:"conditions test",recoveryFeeTerms:"40 EUR",earlyPaymentDiscountTerms:"aucun",prepaidAmount:0,totalNet:150,totalVat:25,totalGross:175,lines:[{description:"A < B",unitCode:"C62",quantity:2,unitPrice:50,netAmount:100,vatCategory:"S",vatRate:20},{description:"B",unitCode:"C62",quantity:1,unitPrice:50,netAmount:50,vatCategory:"S",vatRate:10}]}};
}
test("valid XML output",()=>assert.ok((()=>generateUbl(fixture()).ok)()));
test("escaped XML",()=>assert.ok((()=>generateUbl(fixture()).xml.includes("A &lt; B")&&generateUbl(fixture()).xml.includes("Test &amp; seller"))()));
test("VAT total",()=>assert.ok((()=>generateUbl(fixture()).xml.includes('<cbc:TaxAmount currencyID="EUR">25.00</cbc:TaxAmount>'))()));
test("payable amount",()=>assert.ok((()=>generateUbl(fixture()).xml.includes('<cbc:PayableAmount currencyID="EUR">175.00</cbc:PayableAmount>'))()));
test("tax split",()=>assert.ok((()=> (generateUbl(fixture()).xml.match(/<cac:TaxSubtotal>/g)||[]).length===2)()));
test("draft blocked",()=>assert.ok((()=>{const f=fixture();f.invoice.finalized=false;return !generateUbl(f).ok;})()));
test("wrong route blocked",()=>assert.ok((()=>{const f=fixture();f.buyer.routingId="111222333";return !generateUbl(f).ok;})()));
test("wrong VAT blocked",()=>assert.ok((()=>{const f=fixture();f.seller.vatNumber="FR00987654321";return !generateUbl(f).ok;})()));
test("missing framework blocked",()=>assert.ok((()=>{const f=fixture();delete f.invoice.billingFramework;return !generateUbl(f).ok;})()));
test("special invoice blocked",()=>assert.ok((()=>{const f=fixture();f.invoice.type="Acompte";return !generateUbl(f).ok;})()));
test("not transmitted",()=>assert.ok((()=>generateUbl(fixture()).transmitted===false)()));
test("control chars blocked",()=>assert.ok((()=>{const f=fixture();f.invoice.lines[0].description="bad\u0000";return !generateUbl(f).ok;})()));
