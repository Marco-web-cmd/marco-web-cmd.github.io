// Fictional data only. Never use as a real invoice or upload to production.
export function sandboxInvoiceFixture(){
 return {
 invoice:{id:"sandbox-invoice",user_id:"sandbox-owner",numero:"BP-SANDBOX-2026-001",date:"2026-12-05",echeance:"2027-01-04",type_facture:"Facture libre",statut:"Envoyée",total_ht:150,total_tva:25,total_ttc:175,acompte:0,reglements:[],lignes:[{desc:"Pose de démonstration",qte:2,pu:50,total:100},{desc:"Prestation de démonstration",qte:1,pu:50,total:50}]},
 settings:{user_id:"sandbox-owner",company:"Burger Queen",siret:"00000000200000",tva_num:"FR18000000002"},
 client:{id:"sandbox-buyer",user_id:"sandbox-owner",nom:"Tricatel",siret:"00000000100000",adresse:"2 rue de démonstration",ville:"Paris",code_postal:"75002"},
 snapshot:{invoiceId:"sandbox-invoice",clientId:"sandbox-buyer",finalized:true,billingFramework:"S1",paymentTerms:"30 jours",latePaymentTerms:"Pénalités de retard : trois fois le taux d'intérêt légal",recoveryFeeTerms:"Indemnité forfaitaire de 40 EUR pour frais de recouvrement",earlyPaymentDiscountTerms:"Pas d'escompte pour paiement anticipé",seller:{street:"1 rue de démonstration",city:"Paris",postalCode:"75001",country:"FR",routingId:"000000002",routingScheme:"0225"},buyer:{kind:"business",country:"FR",routingId:"000000001",routingScheme:"0225"},lineTax:[{unitCode:"C62",vatRate:20,vatCategory:"S"},{unitCode:"C62",vatRate:10,vatCategory:"S"}]}
 };
}
