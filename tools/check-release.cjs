const fs=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {stripTypeScriptTypes}=require('node:module');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const root=join(__dirname,'..');
const read=f=>fs.readFileSync(join(root,f),'utf8');
const release=JSON.parse(read('version.json'));
const sw=read('sw.js');
assert.ok(sw.includes("CACHE_VERSION = 'batipilot-v"+release.service_worker+"'"));
const paths=[...sw.split('var STATIC_ASSETS = [')[1].split('];')[0].matchAll(/^  '([^']+)'/gm)].map(x=>x[1]);
for(const path of paths)assert.ok(fs.existsSync(join(root,path)),path);
assert.equal(new Set(paths).size,paths.length);
const sdk='/assets/vendor/supabase-2.120.1.js';
assert.ok(paths.includes(sdk)&&read('app.html').includes(sdk));
assert.equal(createHash('sha256').update(read(sdk)).digest('hex'),'cd6b2c20154d569a06b18f3e73493db0e2d59b2ae44dd8317a046a8613ca5246');
const files=execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
let scripts=0,typescript=0,scanned=0;
for(const f of files){
  if(!/\.(?:html|[mc]?js|ts|json|sql|css|md|py|yml)$/.test(f))continue;
  const source=read(f);
  scanned++;
  // Only print the filename on failure.
  const sensitive=/(?:sk_(?:live|test)_[a-zA-Z0-9]{20,}|sk-(?:proj-)?[a-zA-Z0-9_-]{32,}|sb_secret_[a-zA-Z0-9_-]{20,}|re_[a-zA-Z0-9_]{28,}|whsec_[a-zA-Z0-9]{25,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
  assert.ok(!sensitive.test(source),f+' — vérifier le fichier en privé');
  for(const [,body] of source.matchAll(/eyJ[\w-]{10,}\.([\w-]{10,})\.[\w-]{10,}/g)){
    assert.ok(!/"role"\s*:\s*"service_role"/.test(Buffer.from(body,'base64url').toString()),f);
  }
  if(f.endsWith('.html')){
    for(const [,attrs,body] of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
      if(/\bsrc\s*=|type\s*=\s*["'](?:module|application\/(?:ld\+)?json)/i.test(attrs))continue;
      try{new Function(body);scripts++;}catch(e){throw Error(f+' — '+e.message);}
    }
    for(const [,src] of source.matchAll(/<script\b[^>]*\bsrc=["'](\/[^"']+)["']/gi))
      assert.ok(fs.existsSync(join(root,src.split('?')[0])),f+' — '+src);
  }else if(/\.[mc]?js$/.test(f)){
    execFileSync(process.execPath,['--check',f],{cwd:root});scripts++;
  }else if(f.endsWith('.ts')){
    stripTypeScriptTypes(source);typescript++;
  }
}
console.log({release:release.version,assets:paths.length,filesScanned:scanned,scripts,typescript});
