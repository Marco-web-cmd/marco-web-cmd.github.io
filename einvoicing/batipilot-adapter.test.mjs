import test from "node:test";
import assert from "node:assert/strict";
import {mapBatiPilotInvoice} from "./batipilot-adapter.mjs";
function fixture(){return {invoice:{id:"inv",user_id:"u",numero:"DEMO-2",date:"2026-12-05",echeance:"2027-01-05",type_facture:"Facture libre",statut:"Envoyée",total_ht:100,total_tva:20,total_ttc:120,acompte:0,reglements:[],lignes:[{desc:"Pose de test",qte:2,pu:50,total:100}]},settings:{user_id:"u",company:"Test seller",siret:"12345678901234",tva_num:"FR00123456789"},client:{id:"b",user_id:"u",nom:"Test buyer",siret:"98765432101234",adresse:"2 rue Test",ville:"Paris",code_postal:"75002"},snapshot:{invoiceId:"inv",clientId:"b",finalized:true,billingFramework:"S1",paymentTerms:"30 jours",latePaymentTerms:"conditions test",recoveryFeeTerms:"40 EUR",earlyPaymentDiscountTerms:"aucun",seller:{street:"1 rue Test",city:"Paris",postalCode:"75001",country:"FR",routingId:"123456789",routingScheme:"0225"},buyer:{kind:"business",country:"FR",routingId:"987654321",routingScheme:"0225"},lineTax:[{unitCode:"C62",vatRate:20,vatCategory:"S"}]}};}
test("maps existing BatiPilot shape",()=>assert.ok((()=>mapBatiPilotInvoice(fixture()).ok)()));
test("different owner rejected",()=>assert.ok((()=>{const f=fixture();f.client.user_id="other";return !mapBatiPilotInvoice(f).ok;})()));
test("no explicit link rejected",()=>assert.ok((()=>{const f=fixture();delete f.snapshot.clientId;return !mapBatiPilotInvoice(f).ok;})()));
test("no line taxes rejected",()=>assert.ok((()=>{const f=fixture();f.snapshot.lineTax=[];return !mapBatiPilotInvoice(f).ok;})()));
test("draft rejected",()=>assert.ok((()=>{const f=fixture();f.invoice.statut="Brouillon";return !mapBatiPilotInvoice(f).ok;})()));
test("paid invoice rejected",()=>assert.ok((()=>{const f=fixture();f.invoice.reglements=[{montant:100}];return !mapBatiPilotInvoice(f).ok;})()));
test("wrong amounts rejected",()=>assert.ok((()=>{const f=fixture();f.invoice.total_ttc=121;return !mapBatiPilotInvoice(f).ok;})()));
test('reject inconsistent customer identity even with a matching snapshot',()=>{
 const f=fixture();f.invoice.client_id='different';
 assert.deepEqual(mapBatiPilotInvoice(f).issues,['EXPLICIT_LINK_REQUIRED']);
});
test('reject cancelled and already paid documents even without payments',()=>{
 for(const statut of ['Annulée','Payée','Partiellement payée',null]){
  const f=fixture();f.invoice.statut=statut;
  assert.equal(mapBatiPilotInvoice(f).ok,false);
 }
});
test('reject a structured rate that disagrees with the printed rate',()=>{
 const f=fixture();f.invoice.tva_pct=10;
 assert.deepEqual(mapBatiPilotInvoice(f).issues,['PRINTED_VAT_RATE_MISMATCH']);
});
