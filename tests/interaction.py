"""Compare two local copies under Chromium with third parties blocked. No field INP."""
import json
import sys
import time
from pathlib import Path
import browser_ultimate as fixture

BrowserTests = fixture.BrowserTests
OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
ROOT = fixture.ROOT
BASE = Path(sys.argv[2]).resolve()
INIT = """() => {
  window.metrics={lcp:null, cls:0, events:[]};
  for (const type of ['event','largest-contentful-paint','layout-shift']) {
    new PerformanceObserver(list=>{for(const e of list.getEntries()){
      if(type==='event'&&e.interactionId)metrics.events.push(e.duration);
      if(type==='largest-contentful-paint')metrics.lcp=e.startTime;
      if(type==='layout-shift'&&!e.hadRecentInput)metrics.cls+=e.value;
    }}).observe({type,buffered:true,...(type==='event'?{durationThreshold:16}:{})});
  }
}"""


def measure(page, screen):
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(300)
    return page.evaluate("""screen => ({
        screen,lcp:metrics.lcp,cls:metrics.cls,
        bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)+
              performance.getEntriesByType('navigation')[0].transferSize
    })""", screen)


def sample(label, width, repetition):
    case = BrowserTests()
    try:
        page = case.visit({'viewport': {'width': width, 'height': 844}})
        page.add_init_script('('+INIT+')()')
        page.goto(case.base+'/')
        page.locator('main h1').wait_for()
        home = measure(page, 'accueil')
        page.goto(case.base+'/app.html?intent=signup')
        page.locator('#tab-signup').wait_for()
        signup = measure(page, 'inscription')
        for _ in range(3):
            for tab in ('login', 'signup'):
                page.locator(f".auth-tab[onclick*='{tab}']").click()
                page.locator('#tab-'+tab).wait_for()
        page.evaluate("""() => {
          $('auth-screen').style.display='none';$('app').classList.add('visible');
          USER={id:'owner'};D.clients=[];D.chantiers=[];D.devis_docs=[];
          D.settings.tva=10;D.settings.plan='integral';D.settings.subscription_status='active';
          modalDevisCreate();
        }""")
        page.wait_for_timeout(200)
        if repetition == 0:
            page.screenshot(path=OUT/f'{label}-{width}-devis.png')
        start = time.monotonic()
        page.locator('#dv-client').fill('Client fictif')
        first = page.locator('#dv-lines .devis-line').first.locator('input')
        for n, value in enumerate(['Préparation murs', '2.5', 'm²', '4.10']):
            first.nth(n).fill(value)
        page.locator('#dv-tot-ttc').scroll_into_view_if_needed()
        elapsed = round(time.monotonic()-start, 3)
        page.wait_for_timeout(350)
        if repetition == 0:
            page.screenshot(path=OUT/f'{label}-{width}-total.png')
            page.evaluate("""() => {
              closeModal();_appLoaded=true;D.page='planning';
              D.chantiers=[{id:'site',nom:'Rénovation test',etat:'En cours',client:'Client test',
                date_debut:today(),date_fin:today(),equipe:'Équipe A',avancement:25,metrics:[]}];
              D.materiaux=[];D.bl_items=[];D.stocks=[];switchMode('conducteur');
            }""")
            page.wait_for_timeout(250)
            page.screenshot(path=OUT/f'{label}-{width}-terrain.png')
        return dict(version=label, width=width, repetition=repetition, home=home, signup=signup,
                    events=page.evaluate('metrics.events'), elapsed=elapsed)
    finally:
        case.doCleanups()


if __name__ == '__main__':
    samples = []
    copies = [('avant', BASE), ('apres', ROOT)]
    for i in range(3):
        for label, root in (copies[::-1] if i % 2 else copies):
            fixture.ROOT = root
            BrowserTests.setUpClass()
            try:
                for width in (320, 390, 1440):
                    samples.append(sample(label, width, i))
                    (OUT/'interaction.json').write_text(json.dumps(samples, indent=2))
                    print(label, i, width, samples[-1]['signup']['lcp'], flush=True)
            finally:
                BrowserTests.doClassCleanups()
