/* Deliberately separate local patch: the app.html exceeds the connector transfer limit.
Run from a clean branch, review git diff before committing. No network or database operation. */
const fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'../app.html');
let html=fs.readFileSync(file,'utf8');
if(html.includes('id="bp-campaign-consent"')){console.log('Campaign signup patch already present');process.exit(0);}
function rep(s,x,y){if(s.split(x).length!==2)throw Error('Unexpected app.html anchor: '+x);return s.replace(x,y);}
html=rep(html,'<button class="btn btn-primary w-full" onclick="doSignup()"','<div class="auth-consent" id="bp-campaign-consent" hidden style="display:none"><input type="checkbox" id="bp-campaign-optin"><label for="bp-campaign-optin">Facultatif : j’accepte que le réseau et l’identifiant de la campagne qui m’a fait découvrir BatiPilot soient associés à mon inscription pour mesurer son efficacité. Aucun impact sur mon accès. Je peux demander le retrait de cette information.</label></div>\n      <button class="btn btn-primary w-full" onclick="doSignup()"');
html=rep(html,'    const res = await SB.auth.signUp({ email, password: pwd });','    const campaign = window.BatiCampaign?.signupMetadata(document.getElementById("bp-campaign-optin")?.checked === true, window.location.search);\n    const res = await SB.auth.signUp(campaign ? { email, password: pwd, options: { data: campaign } } : { email, password: pwd });');
const head=html.indexOf('</head>');if(head<0||head>html.indexOf('<body'))throw Error('Head missing');
html=html.slice(0,head)+'<script defer src="/assets/bati-growth.js"></script>\n'+html.slice(head);
fs.writeFileSync(file,html);
console.log('Campaign signup prepared; review and test before deployment.');
