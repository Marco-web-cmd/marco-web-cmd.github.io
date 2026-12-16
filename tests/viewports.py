"""Local viewport matrix. Usage: python3 tests/viewports.py test-results/after"""
import json
import os
import sys
from pathlib import Path
from browser_ultimate import BrowserTests

WIDTHS = (320, 360, 375, 390, 412, 430, 768, 1024, 1440)
OUT = Path(sys.argv[1])
OUT.mkdir(exist_ok=True, parents=True)
METRICS = """() => {
  window.perfBP={cls:0,lcp:null};
  for (const type of ['largest-contentful-paint','layout-shift']) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    new PerformanceObserver(list=>list.getEntries().forEach(e=>{
      if(type==='largest-contentful-paint') perfBP.lcp=e.startTime;
      else if(!e.hadRecentInput) perfBP.cls+=e.value;
    })).observe({type,buffered:true});
  }
}"""
def capture(page, name, engine, width):
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(220)
    info = page.evaluate("""() => ({
      ...perfBP, width:innerWidth, overflow:document.documentElement.scrollWidth-innerWidth,
      bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)+performance.getEntriesByType('navigation')[0].transferSize,
      clipped:[...document.querySelectorAll('input,button,select,a[href]')].filter(el=>{
        const b=el.getBoundingClientRect();
        return b.width && b.height && (b.right>innerWidth+1 || b.left<-1) &&
          getComputedStyle(el).visibility!=='hidden' && !el.closest('[aria-hidden=true]');
      }).map(el=>el.id||el.textContent.trim().slice(0,20)).slice(0,8)
    })""")
    if width in (320,390,1440):
        page.screenshot(path=OUT / f'{engine}-{width}-{name}.png')
    return dict(info, screen=name, engine=engine)

def run():
    data, errors = [], []
    BrowserTests.setUpClass()
    try:
        pw=BrowserTests.pw
        for engine in os.getenv('BP_ENGINES','chromium').split(','):
            browser = getattr(pw, engine).launch(executable_path=os.getenv('BP_TEST_'+engine.upper()))
            try:
                for width in WIDTHS:
                    test = BrowserTests()
                    test.browser = browser
                    page = test.visit({'viewport':{'width':width,'height':844}})
                    page.on('pageerror', lambda e: errors.append(str(e)))
                    page.add_init_script('('+METRICS+')()')
                    try:
                        page.goto(test.base+'/')
                        page.locator('main h1').wait_for()
                        data.append(capture(page,'accueil',engine,width))
                        page.goto(test.base+'/app.html?intent=signup')
                        page.locator('#tab-signup').wait_for()
                        data.append(capture(page,'inscription',engine,width))
                        page.get_by_role('button',name='Se connecter',exact=True).first.click()
                        data.append(capture(page,'connexion',engine,width))
                        page.evaluate("""() => {
                          $('auth-screen').style.display='none';
                          $('app').classList.add('visible');
                          D.clients=[]; D.chantiers=[]; D.factures_client=[];
                          D.devis_docs=[]; D.settings.tva=20;
                          modalFactureClientCreate();
                        }""")
                        page.locator('#fc-ht').fill('10.25')
                        data.append(capture(page,'facture',engine,width))
                        page.evaluate("closeModal();USER={id:'owner'};modalDevisCreate()")
                        data.append(capture(page,'devis',engine,width))
                        page.evaluate('modalAnalysePlan()')
                        page.locator('#mt-length').wait_for(timeout=4000)
                        data.append(capture(page,'metre',engine,width))
                        page.evaluate("""() => {
                          closeModal();_appLoaded=true;D.page='planning';
                          D.chantiers=[{id:'site',nom:'Rénovation test',etat:'En cours',client:'Client test',
                            date_debut:today(),date_fin:today(),equipe:'Équipe A',avancement:25,metrics:[]}];
                          D.materiaux=[];D.bl_items=[];D.stocks=[{id:'stock',libelle:'Enduit',qte:8,unite:'kg'}];
                          switchMode('conducteur');
                        }""")
                        data.append(capture(page,'terrain',engine,width))
                        if page.evaluate('''() => {
                            const a=$('bp-support-btn').getBoundingClientRect();
                            return [...document.querySelectorAll('.terrain-btn')].some(btn=>{
                              const b=btn.getBoundingClientRect();
                              return a.width>0&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
                            });
                        }'''):
                            errors.append(f'{engine} {width} assistance sur action terrain')
                        for screen,action in [('note','ctModalNote()'),('commande','ctModalCommander()'),
                                              ('prelevement','ctModalPrelever()')]:
                            page.evaluate('closeModal();'+action)
                            data.append(capture(page,screen,engine,width))
                        page.goto(test.base+'/app.html')
                        page.locator('#tab-login').wait_for()
                        test.dashboard_fixture(page)
                        data.append(capture(page,'bureau',engine,width))
                        page.locator('#topbar .bp-appearance').click(timeout=5000)
                        data.append(capture(page,'nuit',engine,width))
                        page.evaluate("go('chantiers')")
                        data.append(capture(page,'chantiers',engine,width))
                    finally:
                        test.doCleanups()
                        (OUT/'report.json').write_text(json.dumps(dict(data=data,errors=errors),indent=2))
            finally:
                browser.close()
    finally:
        BrowserTests.doClassCleanups()
    failures=[(r['engine'],r['width'],r['screen'],r['overflow']) for r in data if r['overflow']>1]
    print(len(data),'screens. Overflow',failures,'errors',errors)
    if failures or errors:
        sys.exit(1)

if __name__ == '__main__':
    run()
