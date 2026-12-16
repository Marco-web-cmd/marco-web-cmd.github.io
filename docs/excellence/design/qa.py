from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json
base='http://127.0.0.1:8080/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("BP_TEST_CHROMIUM"))
 p=b.new_page(viewport=dict(width=390,height=844),locale="fr-FR",reduced_motion="reduce")
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("**/*",lambda r:r.fulfill(path="concept-final.html") if r.request.url==base else r.abort())
 p.set_default_timeout(3700)
 p.goto(base)
 p.evaluate('document.fonts.ready')
 checks=[]
 for w in [320,360,375,390,412,430,768,1024,1440]:
    h=900 if w>740 else 844
    p.set_viewport_size(dict(width=w,height=h))
    for name in ['accueil','bureau','terrain']:
        p.evaluate("(name)=>{location.hash=name; display()}",name)
        p.evaluate('document.fonts.ready')
        e=p.evaluate('''() => ({width:document.documentElement.scrollWidth,over:[...document.querySelectorAll("h1, h2,.btn,.bar,.titleline,.offer,.actions,.cell,.row,.demo,.kicker")].filter(a=>a.offsetWidth&&a.scrollWidth>a.clientWidth+1).map(a=>a.className+" "+a.textContent.slice(0,20))})''')
        if e['over'] or e['width']>w:print('check',w,name,e)
        checks.append((w,name,e))
        if w in (390,1440,320):p.screenshot(path=f"{name}{w}.png")
    if w in (390,1440):
        p.get_by_role('checkbox').nth(1).check()
        assert '2 sur 3' in p.inner_text('#counter')
        p.get_by_text("Ajouter une note").click()
        p.fill('#message','Finition mate')
        p.click('#addNote')
        assert p.inner_text('.note')=='Finition mate'
        p.get_by_text("Retour au bureau").click()
        p.locator('.priority button').click()
        assert 'FAC-042' in p.input_value('#draft')
        p.keyboard.press('Escape')
        p.locator('.titleline .btn').click()
        p.fill('#area','45.5')
        assert '137,5' in p.inner_text('#subtotal'),p.inner_text('#subtotal')
        p.keyboard.press('Escape')
        for src in ['bureau','accueil']:
            p.evaluate("(name)=>{location.hash=name;display()}",src)
            p.get_by_text("Voir la version actuelle").filter(visible=True).click()
            assert p.evaluate("async()=>{let img=document.querySelector('dialog img');await img.decode();return img.naturalWidth}")==w
            p.keyboard.press("Escape")
        p.locator(".hero .actions a").click()
        p.locator("#desk .bar a[href='#terrain']").click()
        p.wait_for_selector('.site h1')
        p.reload()
        p.evaluate('document.fonts.ready')
 print(len(checks),'vues', 'erreurs',errors)
 assert not errors
 assert all(e['width'] == w and not e['over'] for w, _, e in checks), checks
 Path('controls.json').write_text(json.dumps(checks))
 b.close()
