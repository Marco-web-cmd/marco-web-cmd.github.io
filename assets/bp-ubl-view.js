/* Printable view for BatiPilot's own UBL 2.1 invoices. No network or provider actions. */
(function(root){
  'use strict';
  const ns='urn:oasis:names:specification:ubl:schema:xsd:';
  const basic=ns+'CommonBasicComponents-2',aggregate=ns+'CommonAggregateComponents-2';
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function requireValue(ok){if(!ok)throw Error('Document UBL incomplet ou incohérent.');}
  const children=(node,tag,uri=aggregate)=>Array.from(node.children).filter(c=>c.namespaceURI===uri&&c.localName===tag);
  function one(node,tag,uri=aggregate){
    const rows=children(node,tag,uri);
    requireValue(rows.length===1);
    return rows[0];
  }
  function text(node,tag){
    const el=one(node,tag,basic);
    requireValue(!el.children.length&&el.textContent.trim());
    return el.textContent.trim();
  }
  function cents(node,tag){
    const raw=text(node,tag);
    requireValue(one(node,tag,basic).getAttribute('currencyID')==='EUR'&&/^\d+\.\d{2}$/.test(raw));
    return BigInt(raw.replace('.',''));
  }
  const money=n=>new Intl.NumberFormat('fr-FR').format(n/100n)+','+String(n%100n).padStart(2,'0')+' €';
  const units=new Map(Object.entries({C62:'unité(s)',MTK:'m²',MTR:'m',MTQ:'m³',HUR:'h',DAY:'jour(s)',KGM:'kg',LTR:'L'}));
  function dateFR(value){
    requireValue(/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value).toISOString().slice(0,10)===value);
    return value.split('-').reverse().join('/');
  }
  function party(node,label){
    const p=one(node,'Party'),address=one(p,'PostalAddress'),legal=one(p,'PartyLegalEntity');
    const vat=children(p,'PartyTaxScheme')[0];
    const lines=[text(legal,'RegistrationName'),text(address,'StreetName'),
      text(address,'PostalZone')+' '+text(address,'CityName'),'SIREN '+text(legal,'CompanyID')];
    if(vat)lines.push('TVA '+text(vat,'CompanyID'));
    return '<section><h2>'+label+'</h2>'+lines.map(escape).join('<br>')+'</section>';
  }
  async function render(response,expected){
    const xml=response?.xml;
    requireValue(typeof xml==='string'&&xml.length<5000000&&!/<!DOCTYPE|<!ENTITY/i.test(xml));
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(xml));
    const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
    requireValue(hash===response.payload_sha256);
    const doc=new DOMParser().parseFromString(xml,'application/xml'),invoice=doc.documentElement;
    requireValue(invoice.localName==='Invoice'&&invoice.namespaceURI===ns+'Invoice-2');
    const number=text(invoice,'ID'),total=one(invoice,'LegalMonetaryTotal'),tax=one(invoice,'TaxTotal');
    const ht=cents(total,'TaxExclusiveAmount'),vat=cents(tax,'TaxAmount'),ttc=cents(total,'TaxInclusiveAmount');
    const due=cents(total,'PayableAmount');
    requireValue(text(invoice,'DocumentCurrencyCode')==='EUR'&&ht+vat===ttc&&due===ttc&&cents(total,'LineExtensionAmount')===ht);
    if(expected){
      requireValue(number===expected.number&&ht===BigInt(expected.ht)&&vat===BigInt(expected.vat)&&ttc===BigInt(expected.ttc));
    }
    const items=children(invoice,'InvoiceLine'),groups=children(tax,'TaxSubtotal');
    requireValue(items.length>=1&&items.length<=1000&&groups.length>0);
    const byRate=new Map();
    function category(cat){
      const id=text(cat,'ID'),rate=text(cat,'Percent');
      requireValue((id==='AE'&&rate==='0')||(id==='S'&&['5.5','10','20'].includes(rate)));
      return {id,rate,label:id==='AE'?'Autoliquidation':rate.replace('.',',')+' %'};
    }
    const rows=items.map(line=>{
      const item=one(line,'Item'),qty=text(line,'InvoicedQuantity'),unit=one(line,'InvoicedQuantity',basic).getAttribute('unitCode');
      const price=cents(one(line,'Price'),'PriceAmount'),amount=cents(line,'LineExtensionAmount');
      requireValue(/^\d+(?:\.\d{1,6})?$/.test(qty)&&unit);
      const [whole,fraction='']=qty.split('.');
      const scaled=BigInt(whole+fraction.padEnd(6,'0'));
      requireValue(scaled>0n&&(scaled*price+500000n)/1000000n===amount);
      const {rate,label}=category(one(item,'ClassifiedTaxCategory'));
      byRate.set(rate,(byRate.get(rate)||0n)+amount);
      return '<tr><td>'+escape(text(item,'Name'))+'</td><td>'+escape(qty.replace('.',',')+' '+(units.get(unit)||unit))+'</td><td>'+
        money(price)+'</td><td>'+label+'</td><td>'+money(amount)+'</td></tr>';
    }).join('');
    let base=0n,taxSum=0n;
    const rates=groups.map(group=>{
      const {rate,label}=category(one(group,'TaxCategory'));
      const net=cents(group,'TaxableAmount'),value=cents(group,'TaxAmount');
      requireValue(byRate.get(rate)===net&&(net*BigInt(Number(rate)*10)+500n)/1000n===value);
      byRate.delete(rate);base+=net;taxSum+=value;
      return '<div>TVA · '+label+' sur '+money(net)+' <strong>'+money(value)+'</strong></div>';
    }).join('');
    requireValue(byRate.size===0&&base===ht&&taxSum===vat);
    const terms=children(invoice,'Note',basic).map(el=>escape(el.textContent.replace(/^#[A-Z]+#/,''))).join('<br>');
    const kind=text(invoice,'InvoiceTypeCode')==='386'?'Facture d’acompte':'Facture';
    const operation=({B1:'Livraisons de biens',S1:'Prestations de services',M1:'Opération mixte'})[text(invoice,'ProfileID')];
    requireValue(typeof operation==='string');
    return '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
      '<title>'+escape(number)+'</title><style>@page{size:A4;margin:16mm}body{max-width:820px;margin:auto;font:14px/1.5 Arial,sans-serif;color:#142b41;overflow-wrap:anywhere}'+
      'main{padding:18px}header{border-top:5px solid #aa4819;padding:12px 0}h1{font-size:23px;margin:6px 0}h2{font-size:14px;color:#8b360f}'+
      '.parties{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:12px 0 24px}table{width:100%;border-collapse:collapse;font-size:12px}'+
      'td,th{padding:9px 5px;text-align:right;border-bottom:1px solid #c9d2dc}td:first-child,th:first-child{text-align:left}tr,.summary{break-inside:avoid}'+
      '.summary{text-align:right;margin:24px 0}.summary strong{display:inline-block;min-width:110px}.due{font-size:18px;font-weight:bold}footer{font-size:12px}'+
      '@media screen and (max-width:550px){.parties{grid-template-columns:1fr}td,th{padding:6px 2px;font-size:11px}}@media print{button{display:none}}</style>'+
      '<main><header><button onclick="window.print()">Imprimer ou enregistrer en PDF</button><p>'+
      (response.existing?'Copie du XML conservé · statut à vérifier':'Aperçu de contrôle · document non émis')+
      '</p><h1>'+kind+' '+escape(number)+'</h1>'+operation+' · Date du document '+dateFR(text(invoice,'IssueDate'))+
      ' · Échéance le '+dateFR(text(invoice,'DueDate'))+'</header><div class="parties">'+
      party(one(invoice,'AccountingSupplierParty'),'Émetteur')+party(one(invoice,'AccountingCustomerParty'),'Client')+'</div>'+
      '<table><thead><tr><th>Prestation</th><th>Quantité</th><th>PU HT</th><th>TVA</th><th>HT</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      '<div class="summary"><div>Total HT <strong>'+money(ht)+'</strong></div>'+rates+'<div>Total TVA <strong>'+money(vat)+'</strong></div>'+
      '<div>Total TTC <strong>'+money(ttc)+'</strong></div><div class="due">Net à payer <strong>'+money(due)+'</strong></div></div>'+
      '<footer>'+escape(text(one(invoice,'PaymentTerms'),'Note'))+'<br>'+terms+'<p>SHA-256 du XML · '+hash+'</p></footer></main></html>';
  }
  root.BPUblView={render};
})(window);
