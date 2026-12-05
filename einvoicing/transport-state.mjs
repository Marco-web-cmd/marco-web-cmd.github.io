// Pure state transition prototype. No I/O, no auth, no database, no compliance claim.
export function transitionTransport(doc, cmd){
  const reject=code=>({ok:false,code});
  const text=x=>typeof x==="string"&&x.trim().length>0;
  if(!doc||!cmd||!text(doc.id)||!text(doc.ownerId)||!text(doc.connectionId)||!text(doc.depositRef)||!Number.isSafeInteger(doc.revision)||doc.revision<0)return reject("INVALID_RECORD");
  if(!["sandbox","production"].includes(doc.environment)||doc.direction!=="out"||!/^[a-f0-9]{64}$/.test(doc.payloadSha256??""))return reject("INVALID_DOCUMENT_CONTEXT");
  // These values must come from an authenticated backend, never directly from browser input.
  if(cmd.ownerId!==doc.ownerId||cmd.connectionId!==doc.connectionId||cmd.environment!==doc.environment)return reject("FORBIDDEN");
  if(cmd.expectedRevision!==doc.revision)return reject("STALE_REVISION");
  if(cmd.payloadSha256!==doc.payloadSha256||cmd.depositRef!==doc.depositRef)return reject("DOCUMENT_CHANGED");
  const next={...doc,revision:doc.revision+1};
  const move=(state,extra={})=>({ok:true,next:{...next,transportState:state,...extra},effect:"none"});
  switch(cmd.action){
    case "validate":
      if(doc.transportState!=="prepared"||cmd.validated!==true||!text(cmd.validationRef))return reject("VALIDATION_REQUIRED");
      return move("validated",{validationRef:cmd.validationRef});
    case "claim_submission":
      if(doc.transportState!=="validated"||!text(doc.validationRef))return reject("SUBMISSION_NOT_ALLOWED");
      // Caller MUST persist this transition with a revision compare-and-swap before I/O.
      // Never send if the transaction lost the claim.
      return {...move("submitting"),effect:"send_only_after_atomic_commit"};
    case "record_acceptance":
      if(doc.transportState!=="submitting"||!text(cmd.providerDocumentId))return reject("SUBMISSION_NOT_CONFIRMED");
      return move("submitted",{providerDocumentId:cmd.providerDocumentId});
    case "record_uncertainty":
      if(doc.transportState!=="submitting")return reject("INVALID_TRANSITION");
      return move("uncertain");
    case "reconcile_found":
      if(!["uncertain","submitting"].includes(doc.transportState)||!text(cmd.providerDocumentId)||cmd.providerVerified!==true||!text(cmd.reconciliationRef))return reject("RECONCILIATION_REQUIRED");
      if(doc.providerDocumentId&&doc.providerDocumentId!==cmd.providerDocumentId)return reject("PROVIDER_ID_CONFLICT");
      return move("submitted",{providerDocumentId:cmd.providerDocumentId,reconciliationRef:cmd.reconciliationRef});
    case "record_definitive_rejection":
      // A timeout, 5xx or unknown HTTP response is NOT definitive evidence of rejection.
      if(!["submitting","uncertain"].includes(doc.transportState)||cmd.providerVerified!==true||!text(cmd.reconciliationRef))return reject("REJECTION_NOT_PROVEN");
      return move("rejected",{reconciliationRef:cmd.reconciliationRef});
    default:return reject("UNKNOWN_ACTION");
  }
}
