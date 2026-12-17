"""Local Chromium exercise of public navigation, quote demo and stock controls."""

import os
import threading
import time
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
AUTH_STUB = """
window.supabase = {createClient: () => ({auth: {
  getSession: async () => ({data:{session:null}}), onAuthStateChange: () => ({})
}})};
"""
CAMPAIGN = "utm_source=instagram&utm_medium=organic_social&utm_campaign=bati_maestro&utm_content=episode_2"


class QuietHTTP(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


class BrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHTTP, directory=ROOT))
        cls.base = f"http://127.0.0.1:{server.server_port}"
        serve = threading.Thread(target=server.serve_forever, daemon=True)
        serve.start()
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.pw = pw
        cls.devices = pw.devices
        binary = os.getenv("BP_TEST_CHROMIUM")
        cls.browser = pw.chromium.launch(executable_path=binary, headless=True)
        cls.addClassCleanup(cls.browser.close)

    def visit(self, options=None):
        context = self.browser.new_context(service_workers="block", reduced_motion="reduce", **(options or {}))
        self.addCleanup(context.close)

        def route(request_route):
            url = request_route.request.url
            if "/assets/vendor/supabase-" in url:
                request_route.fulfill(content_type="text/javascript", body=AUTH_STUB)
            elif url.startswith(self.base + "/") and "/cdn-cgi/" not in url:
                request_route.continue_()
            elif "cdn.jsdelivr.net/npm/@supabase/supabase-js@" in url:
                request_route.fulfill(content_type="text/javascript", body=AUTH_STUB)
            else:
                request_route.abort()

        context.route("**/*", route)
        return context.new_page()

    def test_mobile_loading_brand(self):
        # Keep the initial loading screen visible before session resolution.
        page = self.visit({"viewport": {"width": 390, "height": 844}, "java_script_enabled": False})
        page.goto(self.base + "/app.html")
        logo = page.locator("#loader-logo-img")
        expect(logo).to_be_visible()
        expect(logo).to_have_css("filter", "none")
        self.assertGreater(logo.evaluate("img => img.naturalWidth"), 0)
        expect(page.locator("#loader-logo-text b")).to_have_css("color", "rgb(255, 128, 0)")
        expect(page.locator("#loader .spinner")).to_have_css("border-top-color", "rgb(255, 128, 0)")

    def test_trial_and_login_on_multiple_viewports(self):
        for device, options in [
            ("desktop", {"viewport": {"width": 1440, "height": 900}}),
            ("Android", self.devices["Pixel 7"]),
            ("iPhone", self.devices["iPhone 13"]),
            ("landscape tablet", self.devices["iPad Mini landscape"]),
        ]:
            with self.subTest(device=device):
                page = self.visit(options)
                page.goto(f"{self.base}/?{CAMPAIGN}&email=fixture%40example.test")
                self.assertTrue(page.locator("main h1").is_visible())
                self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
                trial = page.get_by_role("link", name="Démarrer mon essai gratuit")
                trial.click()
                self.assertEqual(parse_qs(urlsplit(page.url).query), {
                    "intent": ["signup"], "utm_source": ["instagram"], "utm_medium": ["organic_social"],
                    "utm_campaign": ["bati_maestro"], "utm_content": ["episode_2"],
                })
                expect(page.locator("#tab-signup")).to_be_visible(timeout=5000)
                expect(page.locator("#tab-login")).to_be_hidden()
                self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
                page.get_by_role("button", name="Se connecter", exact=True).first.click()
                expect(page.locator("#tab-login")).to_be_visible()
                page.close()

    def dashboard_fixture(self, page):
        page.evaluate("""() => {
          $('auth-screen').style.display='none';$('app').classList.add('visible');
          USER={id:'owner',email:'exemple@example.test'};
          Object.assign(D.settings,{company:'Atelier Mercier',plan:'integral',subscription_status:'active',trade:'Peinture'});
          D.clients=[{id:'p',nom:'Famille Bernard'}];
          D.chantiers=['Maison Bernard','Appartement Rivoli','Bureaux Atlas'].map((nom,i)=>({
            id:'c'+i,nom,etat:'En cours',avancement:[72,45,20][i],client:['Famille Bernard','M. Petit','Atelier Atlas'][i],
            equipe:'Équipe A',date_debut:today(),date_fin:today(),budget_mat:3500,devis_ht:8000,devis:9600,
            cout_mat:1200,cout_mo:1700,metrics:[]}));
          D.devis_docs=['Mme Roux','M. Martin','Mme Durand'].map((client,i)=>({id:'d'+i,numero:'DEV-00'+(7-i),
            statut:'Envoyé',client,objet:'Rénovation',total_ht:2000,total_ttc:2400,date:today()}));
          const overdue=new Date(Date.now()-5*86400000).toISOString().slice(0,10);
          D.factures_client=[
            {id:'f',numero:'FAC-042',date:overdue,echeance:overdue,client:'M. Leroy',statut:'Partiellement payée',
             total_ttc:3000,total_ht:2500,acompte:400,reglements:[{montant:200}]},
            {id:'f2',numero:'FAC-043',date:today(),echeance:today(),client:'M. Martin',statut:'Envoyée',
             total_ttc:6000,total_ht:5000,reglements:[]}];
          D.stocks=[{id:'s',libelle:'Enduit',qte:2,unite:'kg',seuil:4}];
          D._loaded=true;D._partial=false;bpV2AutomationTick=()=>{};
          $('mode-switcher').classList.add('visible'); $('sidebar-company').textContent=D.settings.company;
          renderPlanBadgeV9(); initCommercial();go('dashboard');
        }""")

    def test_graphic_priority_theme_and_draft(self):
        page=self.visit({'viewport':{'width':390,'height':844}})
        page.goto(self.base+'/app.html')
        page.locator('#tab-login').wait_for()
        self.dashboard_fixture(page)
        outbound=[]
        page.on("request", lambda r: outbound.append(r.url) if r.method=="POST" else None)
        page.locator('#topbar .bp-appearance').click()
        expect(page.locator("html")).to_have_class("bp-night")
        expect(page.locator("#bp-support-btn")).not_to_be_visible()
        page.locator('.bp-focus button').click()
        draft=page.locator('#bp-reminder').input_value().replace(' ','').replace(chr(8239),'').replace(chr(160),'')
        self.assertIn('2400',draft)
        self.assertIn('FAC-042',draft)
        page.keyboard.press('Escape')
        page.evaluate("D.factures_client[0].reglements.push({montant:2400}); pgDashboardPro()")
        expect(page.locator('[data-invoice]')).to_have_count(0)
        page.evaluate("D.factures_client[0].reglements.pop(); D._partial=true; pgDashboardPro()")
        expect(page.locator('.bp-focus,.bp-metrics,.bp-new-quote')).to_have_count(0)
        page.evaluate("D._partial=false; D.team={is_member:true,role:'viewer'}; pgDashboardPro()")
        expect(page.locator('[data-invoice],.bp-new-quote')).to_have_count(0)
        page.evaluate("D.team=null; pgDashboardPro()")
        page.locator('.bp-new-quote').click()
        expect(page.locator('#dv-client')).to_be_visible()
        # Contraste effectivement rendu, y compris les règles de saisie du formulaire d’origine.
        for field in ('#dv-tva', '#dv-client'):
            contrast = page.locator(field).evaluate("""el=>{
              const css=getComputedStyle(el);
              const light=rgb=>rgb.match(/[0-9.]+/g).slice(0,3).map(v=>v/255)
                .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
                .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0)+.05;
              const a=light(css.color), b=light(css.backgroundColor);
              return Math.max(a,b)/Math.min(a,b);
            }""")
            self.assertGreaterEqual(contrast,4.5)
        page.get_by_text('Adresse du client',exact=True).click()
        expect(page.locator('#dv-adr')).to_be_visible()
        page.keyboard.press('Escape')
        page.evaluate("bpOpenAgent('commercial')")
        expect(page.locator('#bps-messages .bps-msg.bot')).to_have_count(1)
        page.locator('#bp-support-panel .bps-close').click()
        self.assertEqual(outbound,[])
        page.reload()
        expect(page.locator('#topbar .bp-appearance')).to_have_attribute('aria-pressed','true')

    def test_dashboard_to_field_photo_note(self):
        page=self.visit({'viewport':{'width':320,'height':800}})
        page.goto(self.base+'/app.html')
        page.locator('#tab-login').wait_for()
        self.dashboard_fixture(page)
        page.evaluate('_appLoaded=true')
        page.locator('.bp-field-shortcut').click()
        with page.expect_file_chooser(timeout=5000) as pending:
            page.locator('.bp-note-photo').click()
        self.assertEqual(pending.value.element.get_attribute('capture'),'environment')
        expect(page.locator('#ct-note')).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('#ct-topbar .bp-terrain-tools button').last.click()
        expect(page.locator('.bp-today')).to_be_visible()

    def test_direct_demos_on_home(self):
        page=self.visit({'viewport':{'width':360,'height':800}})
        for route,title in [('chantiers','Chantiers'),('factures','Factures')]:
            page.goto(self.base+'/?'+CAMPAIGN)
            page.locator('.bp-gallery a[href$="#'+route+'"]').click()
            self.assertEqual(urlsplit(page.url).query,CAMPAIGN)
            expect(page.locator('#nav [aria-current]')).to_have_text(title)

    def open_quote(self):
        page = self.visit({"viewport":{"width":390,"height":844},"locale":"fr-FR"})
        page.set_default_timeout(6000)
        page.goto(self.base+"/app.html")
        page.locator('#tab-login').wait_for()
        page.evaluate("""() => {
          $('auth-screen').style.display='none';
          $('app').classList.add('visible');
          USER={id:'owner'};
          D.settings={company:'Entreprise test',plan:'integral',subscription_status:'active',tva:10};
          D.clients=[]; D.chantiers=[]; D.devis_docs=[]; D.factures_client=[];
          SB.rpc=async(name,{p_quote:q})=>({data:{devis:{...q,client_id:'client',chantier_id:'site'},
            client:{nom:q.client,id:'client'},chantier:{id:'site',nom:'Site',client:q.client,client_id:'client'}}});
          SB.from=()=>({
            insert(row){this.row={...row,updated_at:'v1'};return this;},
            update(patch){this.row={...D.factures_client[0],...patch,updated_at:'v2'};return this;},
            select(){return this;},eq(){return this;},single(){return {data:this.row};},
            maybeSingle(){return {data:this.row};}
          });
          modalDevisCreate();
        }""")
        return page

    def open_site(self):
        page=self.open_quote()
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        self.addCleanup(self.assertEqual,errors,[])
        page.evaluate("""() => {
          closeModal();_appLoaded=true;D.page='planning';
          D.chantiers=[{id:'site',nom:'Rénovation test',etat:'En cours',client:'Client test',
             date_debut:today(),date_fin:today(),equipe:'Équipe A',avancement:25,metrics:[],
             devis:120,devis_ht:100,budget_mat:100,cout_mat:0,cout_mo:20}];
          USER.id='00000000-0000-4000-8000-000000000001';
          D.materiaux=[];D.bl_items=[];D.stocks=[{id:'stock',libelle:'Enduit',qte:8,prix_achat:9,unite:'kg'}];
          window.rejectTable='';window.writes=[];window.rejectDelete=false;
          SB.from=table=>({
            insert(row){this.row=row;this.op='insert';return this;},
            delete(){this.op='delete';return this;},
            update(patch){this.patch=patch;this.op='update';return this;},
            eq(k,v){if(k==='id')this.id=v;return this;},
            is(){return this;},select(){return this;},single(){return this.maybeSingle();},
            async maybeSingle(){
              writes.push([table,this.op]);await new Promise(r=>setTimeout(r,10));
              if(table===rejectTable)return {error:{message:'Refus de test'}};
              if(this.op==='delete'&&rejectDelete)return {data:null};
              const current=D[table].find(x=>x.id===this.id);
              return {data:this.row||{...current,...this.patch}};
            }
          });
          pgPlanning();switchMode('conducteur');
        }""")
        return page

    def test_field_order_budget_and_delivery(self):
        page=self.open_site()
        page.evaluate("ctModalCommander()")
        for field,value in [('des','Enduit'),('qte','1'),('pu','100.01')]:
            page.locator('#cmd-'+field).fill(value)
        submit=page.locator('.modal-footer .btn-primary')
        submit.click()
        expect(page.locator('#bp-budget-check')).to_contain_text('dépassement')
        self.assertEqual(page.evaluate('writes.length'),0)
        page.locator('#bp-budget-check input').check()
        page.locator('#cmd-pu').fill('101')
        submit.click()
        expect(page.locator('#bp-budget-check input')).not_to_be_checked()
        page.locator('#bp-budget-check input').check()
        page.evaluate("rejectTable='bl_items'")
        submit.click()
        expect(submit).to_be_enabled()
        expect(page.locator('#cmd-des')).to_have_value('Enduit')
        self.assertEqual(page.evaluate('D.bl_items.length'),0)
        page.evaluate("rejectTable='';Promise.all([ctSaveCommande(),ctSaveCommande()])")
        self.assertEqual(page.evaluate('writes.length'),2)
        self.assertEqual(page.evaluate('D.bl_items.length'),1)
        page.evaluate("rejectTable='bl_items';ctToggleLivre(D.bl_items[0].id)")
        self.assertFalse(page.evaluate("D.bl_items[0].livre"))
        page.evaluate("rejectTable='';ctToggleLivre(D.bl_items[0].id)")
        self.assertTrue(page.evaluate("D.bl_items[0].livre"))
        expect(page.locator('#ct-content [title="Marquer non livré"]')).to_be_visible()

    def test_field_note_photo_and_progress(self):
        page=self.open_site()
        page.evaluate("ctModalNote()")
        page.locator('#ct-note-cat').select_option(label='Réserve')
        page.locator('#ct-note').fill('Finition <sol>')
        page.locator('#ct-photo-note').set_input_files({'name':'test.png','mimeType':'image/png','buffer':b'invalid'})
        page.wait_for_function("!$('ct-photo-note').dataset.reading")
        self.assertEqual(page.evaluate("CT.photosData.length"),0)
        page.locator('#ct-photo-note').set_input_files(str(ROOT/'logo.png'))
        page.locator('#ct-photos-note img').click()
        expect(page.locator('#ct-note')).to_have_value('Finition <sol>')
        page.evaluate("rejectTable='bl_items';ctSaveNote()")
        self.assertEqual(page.evaluate('D.bl_items.length'),0)
        expect(page.locator('#ct-photos-note img')).to_be_visible()
        page.evaluate("rejectTable=''")
        page.locator('.modal-footer .btn-primary').click()
        expect(page.locator('#ct-content')).to_contain_text('[Réserve] Finition <sol>')
        self.assertTrue(page.evaluate("D.bl_items[0].photo.startsWith('data:image/jpeg')"))
        page.evaluate("ctModalNote(D.bl_items[0].id)")
        expect(page.locator('#ct-note-cat')).to_have_value('Réserve')
        page.locator('#ct-note').fill('Terminé')
        page.evaluate('ctSaveNote(D.bl_items[0].id)')
        self.assertEqual(page.evaluate('D.bl_items.length'),1)
        page.evaluate("ctGo('terrain');rejectTable='chantiers';ctSaveAvancement(75)")
        expect(page.locator('#ct-av-slider')).to_have_value('25')
        page.evaluate("rejectTable='';ctSaveAvancement(75)")
        expect(page.locator('#ct-av-val')).to_have_text('75%')

    def test_field_appointment_document_and_withdrawal(self):
        page=self.open_site()
        page.evaluate('ctModalRdv()')
        page.locator('#rdv-titre').fill('Réception')
        page.locator('#rdv-lieu').fill('Bureau')
        page.locator('#rdv-notes').fill('Travaux | réserves')
        page.evaluate('ctSaveRdv()')
        page.evaluate('ctModalRdv(D.bl_items[0].id)')
        expect(page.locator('#rdv-lieu')).to_have_value('Bureau')
        expect(page.locator('#rdv-notes')).to_have_value('Travaux | réserves')
        page.evaluate('closeModal();ctModalAddDoc()')
        page.locator('#ct-doc-nom').fill('Plan <salon>')
        page.locator('#ct-doc-url').fill('https://example.test/plan.pdf')
        page.evaluate("rejectTable='bl_items';ctSaveDoc()")
        expect(page.locator('#ct-doc-nom')).to_have_value('Plan <salon>')
        page.evaluate("rejectTable='';ctSaveDoc()")
        expect(page.locator('#ct-content')).to_contain_text('Plan <salon>')
        page.evaluate("ctModalPrelever()")
        page.locator('#prel-stock').select_option('stock')
        expect(page.locator('#prel-des')).to_have_value('Enduit')
        page.locator('#prel-qte').fill('2')
        page.evaluate('ctSavePrelevement()')
        self.assertEqual(page.evaluate('D.bl_items[0].type'),'prelevement')
        self.assertEqual(page.evaluate('D.stocks[0].qte'),8)

    def test_material_rounding_margin_and_failed_delete(self):
        page=self.open_site()
        page.go_back()
        page.evaluate("D.page='appro';pgAppro();modalMat('site')")
        page.locator('#mat-des').fill('Enduit')
        page.locator('#mat-qte').fill('1.5')
        page.locator('#mat-pu').fill('60.01')
        expect(page.locator('#mat-tot')).to_have_value('90.02')
        page.evaluate("saveMat()")
        page.locator('#bp-budget-check input').check()
        page.evaluate("rejectTable='materiaux';saveMat()")
        self.assertEqual(page.evaluate('D.materiaux.length'),0)
        expect(page.locator('#mat-des')).to_have_value('Enduit')
        page.evaluate("rejectTable='';Promise.all([saveMat(),saveMat()])")
        self.assertEqual(page.evaluate('D.materiaux.length'),1)
        self.assertEqual(page.evaluate('D.chantiers[0].marge'),-10.02)
        expect(page.locator('#content')).to_contain_text('-10%')
        page.evaluate("editMat(D.materiaux[0].id,'site')")
        page.locator('#em-pu').fill('10')
        page.evaluate("rejectTable='materiaux';saveMat(D.materiaux[0].id)")
        self.assertEqual(page.evaluate('D.materiaux[0].total'),90.02)
        page.evaluate("rejectTable='';saveMat(D.materiaux[0].id)")
        self.assertEqual(page.evaluate('D.chantiers[0].marge'),65)
        page.evaluate("rejectDelete=true;_execDeleteMat(D.materiaux[0].id,'site')")
        self.assertEqual(page.evaluate('D.materiaux.length'),1)
        page.evaluate("rejectDelete=false;_execDeleteMat(D.materiaux[0].id,'site')")
        self.assertEqual(page.evaluate('D.chantiers[0].marge'),80)

    def test_confirmed_stock_movement_and_guarded_site(self):
        page=self.open_site()
        page.evaluate("""() => {
          window.moves=[];window.rejectMove=true;D.mouvements=[];
          SB.rpc=async(name,args)=>{
            if(name!=='bp_move_stock')throw Error('wrong RPC');
            moves.push(args);
            if(rejectMove)return {error:{message:'conflict'}};
            const user_id=USER.id;
            return {data:{stock:{...D.stocks[0],user_id,qte:args.p_expected+args.p_delta},
              movement:{id:args.p_movement,user_id,qte:Math.abs(args.p_delta)},
              ticket:args.p_ticket?{id:args.p_movement,user_id,mouvement_id:args.p_movement,type:'prelevement',
                designation:'Enduit',chantier_id:args.p_site,date:today()}:null}};
          };
          ctModalPrelever();
        }""")
        page.locator('#prel-stock').select_option('stock')
        page.locator('#prel-debit').check()
        page.locator('#prel-qte').fill('9')
        page.evaluate('ctSavePrelevement()')
        self.assertEqual(page.evaluate('moves.length'),0)
        page.locator('#prel-qte').fill('2.125')
        page.evaluate('ctSavePrelevement()')
        expect(page.locator('#prel-qte')).to_have_value('2.125')
        self.assertEqual(page.evaluate('D.stocks[0].qte'),8)
        page.evaluate("rejectMove=false;Promise.all([ctSavePrelevement(),ctSavePrelevement()])")
        self.assertEqual(page.evaluate('moves.length'),2)
        self.assertTrue(page.evaluate('moves[0].p_movement===moves[1].p_movement'))
        self.assertEqual(page.evaluate('[D.stocks[0].qte,D.mouvements.length,D.bl_items.length]'),[5.875,1,1])
        page.go_back()
        page.evaluate("delChantierSafe('site')")
        expect(page.locator('#modal-overlay')).to_be_hidden()
        page.evaluate("D.page='stock';ajuster('stock','entree')")
        page.locator('#adj-qte').fill('2.125')
        page.evaluate("applyAjust('stock')")
        self.assertEqual(page.evaluate('[D.stocks[0].qte,D.mouvements.length,D.bl_items.length]'),[8,2,1])
        page.evaluate("modalStock('stock')")
        self.assertTrue(page.locator('#st-qte').evaluate('e=>e.readOnly'))

    def test_new_quote_reload_and_offline(self):
        page=self.open_quote()
        page.locator('#dv-client').fill('Client fictif')
        page.locator('#dv-objet').fill('Rénovation')
        fields=page.locator('#dv-lines .devis-line').first.locator('input')
        for n,value in enumerate(['Finition','2.5','m²','']):
            fields.nth(n).fill(value)
        expect(page.locator('#bp-draft-status')).to_contain_text('Copie dans cet onglet')
        page.context.set_offline(True)
        self.assertIsNone(page.evaluate('saveDevis()'))
        self.assertEqual(page.evaluate('D.devis_docs.length'),0)
        page.context.set_offline(False)
        page.reload()
        page.locator('#tab-login').wait_for()
        page.evaluate("""() => {
          $('auth-screen').style.display='none';$('app').classList.add('visible');
          D.settings={tva:10,plan:'integral',subscription_status:'active'};
          D.devis_docs=[];D.chantiers=[];D.clients=[];
          USER={id:'other'};modalDevisCreate();
        }""")
        expect(page.locator('#dv-client')).to_have_value('')
        self.assertEqual(page.get_by_text('Reprendre la saisie').count(),0)
        page.evaluate("closeModal();USER.id='owner';modalDevisCreate()")
        page.get_by_role('button',name='Reprendre la saisie').click()
        expect(page.locator('#dv-objet')).to_have_value('Rénovation')
        expect(fields.nth(1)).to_have_value('2.5')
        expect(fields.nth(3)).to_have_value('')
        fields.nth(3).fill('4.10')
        page.evaluate("SB.rpc=async(name,{p_quote})=>({data:{devis:p_quote}});saveDevis()")
        self.assertEqual(page.evaluate('D.devis_docs[0].total_ttc'),11.28)
        self.assertIsNone(page.evaluate('sessionStorage.getItem(bpQuoteDraftKey())'))

    def test_terrain_support_and_keyboard(self):
        page=self.open_site()
        page.set_viewport_size({'width':320,'height':844})
        expect(page.locator('#bp-support-btn')).to_be_hidden()
        page.locator('.bp-terrain-support').click()
        expect(page.locator('#bp-support-panel')).to_be_visible()
        page.locator('#bp-support-panel .bps-close').click()
        page.locator('.ct-chantier-sel').focus()
        page.keyboard.press('Enter')
        expect(page.get_by_role('heading',name='Choisir un chantier')).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('.terrain-btn.rdv').click()
        expect(page.locator('#rdv-titre')).to_be_visible()

    def test_invoice_edit_rejects_stale_version_and_bad_vat(self):
        page=self.open_site()
        page.go_back()
        page.evaluate("""() => {
          D.factures_client=[{id:'bill',numero:'F-TEST',client:'Client test',statut:'Brouillon',
            date:today(),updated_at:'v1',total_ht:10,total_tva:2,total_ttc:12,tva_pct:20}];
          window.filters={};window.stale=true;
          SB.from=()=>({
            update(patch){this.patch=patch;writes.push(patch);return this;},
            eq(k,v){filters[k]=v;return this;},select(){return this;},
            maybeSingle(){return {data:stale?null:{...D.factures_client[0],...this.patch,updated_at:'v2'}};}
          });
          modalFactureClientEdit('bill');
        }""")
        page.locator('#fce-ttc').fill('0.03')
        page.evaluate("updateFactureClient('bill')")
        self.assertEqual(page.evaluate('writes.length'),0)
        page.locator('#fce-ttc').fill('24')
        page.evaluate("updateFactureClient('bill')")
        expect(page.locator('#fce-ttc')).to_have_value('24')
        self.assertEqual(page.evaluate('D.factures_client[0].total_ttc'),12)
        self.assertEqual(page.evaluate('filters.updated_at'),'v1')
        self.assertEqual(page.evaluate('filters.statut'),'Brouillon')
        page.evaluate("stale=false;updateFactureClient('bill')")
        self.assertEqual(page.evaluate('D.factures_client[0].total_ht'),20)
        self.assertEqual(page.evaluate('D.factures_client[0].total_tva'),4)
        page.evaluate("D.factures_client[0].statut='Envoyée';modalFactureClientEdit('bill')")
        expect(page.locator('#fce-echeance')).to_be_disabled()
        expect(page.locator('#fce-ttc')).to_be_disabled()

    def test_planning_terrain_back(self):
        page=self.open_quote()
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.evaluate("""() => {
          closeModal();_appLoaded=true;D.page='planning';
          D.chantiers=[{id:'site',nom:'Rénovation test',etat:'En cours',client:'Client test',
             date_debut:today(),date_fin:today(),equipe:'Équipe A',avancement:25,metrics:[]}];
          pgPlanning();switchMode('conducteur');
        }""")
        expect(page.locator('#conducteur-app')).to_be_visible()
        expect(page.locator('#ct-chantier-tag')).to_contain_text('Rénovation test')
        page.go_back()
        expect(page.locator('#app')).to_be_visible()
        self.assertEqual(page.evaluate('D.page'),'planning')
        self.assertFalse(page.evaluate("document.body.classList.contains('ct-mode')"))
        self.assertEqual(errors,[])

    def test_pwa_offline_reload(self):
        context=self.browser.new_context(service_workers='allow')
        self.addCleanup(context.close)
        context.route("**/*",lambda r:r.continue_() if r.request.url.startswith(self.base+'/') else r.abort())
        page=context.new_page()
        page.set_default_timeout(10000)
        page.goto(self.base+'/app.html?intent=signup')
        page.locator('#tab-signup').wait_for()
        page.evaluate("navigator.serviceWorker.register('/sw.js')")
        page.wait_for_function('!!navigator.serviceWorker.controller')
        keys=page.evaluate("""async()=> {
          const cache=await caches.open('batipilot-v51');
          return (await cache.keys()).map(x=>new URL(x.url).pathname)
        }""")
        self.assertIn('/assets/vendor/supabase-2.120.1.js',keys)
        context.set_offline(True)
        page.reload()
        expect(page.locator('#tab-signup')).to_be_visible(timeout=8000)
        self.assertEqual(page.evaluate('typeof supabase.createClient'),'function')
        self.assertFalse(page.evaluate("""async()=> (await (await caches.open('batipilot-v51')).keys()).some(x=>x.url.includes('?'))"""))

    def test_password_recovery_requires_valid_callback(self):
        page=self.visit()
        page.route('**/assets/vendor/supabase-*.js',lambda route:route.fulfill(content_type='text/javascript',body="""
          window.supabase={createClient:()=>({auth:{
            getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>{},
            setSession:async v=>{window.usedSession=!!(v.access_token&&v.refresh_token);return {data:{session:{user:{id:'fixture'}}}}}
          }})}
        """))
        page.goto(self.base+'/app.html#type=recovery&access_token=fixture&refresh_token=fixture')
        expect(page.locator('#tab-newpwd')).to_be_visible(timeout=5000)
        self.assertTrue(page.evaluate("window.usedSession && !location.hash"))
        page.goto(self.base+'/app.html?case=missing#type=recovery')
        expect(page.locator('#tab-reset')).to_be_visible()
        expect(page.locator('#tab-newpwd')).to_be_hidden()
        expect(page.locator('#auth-msg')).to_contain_text('Lien expiré')

    def test_signed_out_clears_current_workspace(self):
        page=self.visit()
        page.route('**/assets/vendor/supabase-*.js',lambda route: route.fulfill(content_type='text/javascript',
            body=AUTH_STUB.replace('onAuthStateChange: () => ({})','onAuthStateChange: fn => window.onAuth=fn')))
        page.goto(self.base+'/app.html')
        page.locator('#tab-login').wait_for()
        page.evaluate("""() => {
          USER={id:'a'}; D.clients=[{id:'one',nom:'Fictif'}]; D.team.owner_id='a';
          $('app').classList.add('visible');$('auth-screen').style.display='none';
          modalDevisCreate();window.onAuth('SIGNED_OUT',null);
        }""")
        expect(page.locator('#tab-login')).to_be_visible()
        self.assertTrue(page.evaluate("!USER && !D.clients.length && !D.team.owner_id && !devisLines.length && !$('dv-lines')"))

    def test_workspace_unavailable_and_late_results(self):
        page=self.visit()
        page.goto(self.base+'/app.html')
        page.locator('#tab-login').wait_for()
        page.evaluate("""async() => {
          SB.rpc=async()=>({data:null,error:{message:'unavailable'}});
          await startApp({id:'a'});
        }""")
        expect(page.locator('#auth-msg')).to_contain_text('Entreprise non confirmée')
        expect(page.locator('#app')).to_be_hidden()
        page.evaluate("""async() => {
          let finish;
          const rows=new Promise(resolve=>finish=resolve);
          const query={select(){return this},eq(){return this},gte(){return this},order(){return this},
            range(){return rows},then(ok,ko){return rows.then(ok,ko)}};
          SB.from=()=>query;
          const load=loadLazyData();
          bpClearSessionView();USER={id:'b'};
          finish({data:[{id:'a'}]});
          await load;
        }""")
        self.assertTrue(page.evaluate("!D.employees.length && !D.time_entries.length && !D.notes_chantier.length"))

    def test_copilot_local_and_quota_fallback(self):
        page=self.open_quote()
        page.evaluate("""() => {
          closeModal();
          D.stocks=[{libelle:'Fictif',qte:1,seuil:3}];
          SB.auth.getSession=async()=>({data:{session:{user:USER,access_token:'fixture'}}});
          bpOpenAgent('logistique');
        }""")
        calls=[]
        def quota(route):
            calls.append(1)
            route.fulfill(status=429,headers={'Access-Control-Allow-Origin':self.base},body='{}')
        page.route('**/functions/v1/chat-proxy-v2',quota)
        page.get_by_role('button',name='Bilan local · sans appel IA').click()
        expect(page.locator('#bps-messages')).to_contain_text('1 article au seuil')
        self.assertEqual(len(calls),0)
        page.evaluate("bpsSend('Stock à contrôler ?')")
        expect(page.locator('#bps-messages')).to_contain_text('Limite IA atteinte')
        self.assertEqual(len(calls),1)
        self.assertEqual(page.evaluate('_bpsHistory.length'),0)
        expect(page.locator('#bp-agent-mode')).to_be_enabled()

    def test_edit_quote_once(self):
        page=self.open_quote()
        page.evaluate("""() => {
          D.devis_docs=[{id:'d',numero:'D-01',date:today(),client:'Client test',statut:'Brouillon',
            acompte:0,tva_pct:10,lignes:[{desc:'Sol',u:'m²',qte:2,pu:5,total:10}]}];
          modalDevisEdit('d');
        }""")
        expect(page.locator('#dv-lines .devis-line')).to_have_count(1)
        self.assertEqual(page.evaluate('devisLines.length'),1)
        expect(page.locator('#dv-total-ttc')).to_contain_text('11,00')
        expect(page.locator('#dv-acompte')).to_have_value('0')
        page.locator('#dv-lines input').nth(1).fill('3')
        expect(page.locator('#dv-total-ttc')).to_contain_text('16,50')

    def test_plan_preserves_quote_and_requires_price(self):
        page=self.open_quote()
        page.locator('#dv-client').fill('Client fictif')
        page.locator('#dv-objet').fill('Chambre')
        button=page.get_by_role('button',name='Plans et métrés')
        button.click()
        page.keyboard.press('Escape')
        expect(page.locator('#dv-client')).to_have_value('Client fictif')
        button.click()
        for key,value in dict(length=5,width=4,height=2.5,openings=3,doors=.9).items():
            page.locator('#mt-'+key).fill(str(value))
        page.locator('#mt-run').click()
        row=page.locator('#mt-result label').filter(has_text='Murs nets')
        expect(row).to_contain_text('42')
        row.locator('input').check()
        page.get_by_role('button',name='Ajouter les mesures cochées').click()
        expect(page.locator('#dv-objet')).to_have_value('Chambre')
        expect(page.locator('#dv-lines .devis-line').last.locator('input').nth(1)).to_have_value('42')
        expect(page.locator('#dv-lines .devis-line').last.locator('input').last).to_have_value('')
        self.assertIsNone(page.evaluate('saveDevis()'))
        expect(page.locator('#dv-client')).to_have_value('Client fictif')

    def test_survey_reference_rotation_and_local_restore(self):
        import base64
        import json
        page=self.open_quote()
        page.get_by_role('button',name='Plans et métrés').click()
        page.get_by_text('Mesurer sur une image locale',exact=True).click()
        # Two synthetic reference plans at 40 px/m with a 2.50 m calibration line.
        def image(cut):
            encoded=page.evaluate("""cut=>{
              const c=document.createElement('canvas');c.width=240;c.height=240;
              const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,240,240);
              ctx.strokeStyle='#123';ctx.lineWidth=2;ctx.beginPath();
              ctx.moveTo(20,20);ctx.lineTo(120,20);ctx.stroke();ctx.beginPath();
              ctx.moveTo(20,50);ctx.lineTo(220,50);
              if(cut){ctx.lineTo(220,130);ctx.lineTo(140,130);ctx.lineTo(140,210);}
              else ctx.lineTo(220,210);
              ctx.lineTo(20,210);ctx.closePath();ctx.stroke();
              return c.toDataURL('image/png').split(',')[1];
            }""",cut)
            return {'name':'plan.png','mimeType':'image/png','buffer':base64.b64decode(encoded)}
        plan=image(True)
        other=image(False)
        canvas=page.locator('#mt-canvas')
        page.locator('#mt-file').set_input_files(plan)
        expect(canvas).to_be_visible()
        page.locator('#mt-ref').fill('2.5')
        page.locator('#mt-height').fill('2.5')
        page.locator('#mt-name').fill('Séjour en L')
        canvas.evaluate("c=>c.style.width='240px'")
        for x,y in [(20,20),(120,20),(20,50),(220,50),(220,130),(140,130),(140,210),(20,210)]:
            canvas.click(position={'x':x,'y':y})
            canvas.evaluate("c=>c.style.width='240px'")
        page.locator('#mt-rotate').click()
        page.locator('#mt-run').click()
        expect(page.locator('#mt-status')).to_contain_text('±1 pixel')
        expect(page.locator('#mt-result')).to_contain_text('Sol / plafond (m²) · 16')
        expect(page.locator('#mt-result')).to_contain_text('Périmètre (m) · 18')
        page.get_by_text('Enregistrer ou reprendre ce métré',exact=True).click()
        with page.expect_download() as downloaded:
            page.locator('#mt-save').click()
        path=downloaded.value.path()
        saved=json.loads(path.read_text())
        self.assertEqual(len(saved['image']),64)
        self.assertEqual(saved['angle'],1)
        self.assertLess(path.stat().st_size,2048)
        page.locator('#bp-plan-back').click()
        page.get_by_role('button',name='Plans et métrés').click()
        page.get_by_text('Enregistrer ou reprendre ce métré',exact=True).click()
        page.locator('#mt-name').fill('À conserver')
        page.locator('#mt-import').set_input_files(path)
        page.locator('#mt-restore').click()
        expect(page.locator('#mt-storage')).to_contain_text('image originale')
        page.get_by_text('Mesurer sur une image locale',exact=True).click()
        page.locator('#mt-file').set_input_files(other)
        expect(canvas).to_be_visible()
        page.locator('#mt-restore').click()
        expect(page.locator('#mt-storage')).to_contain_text('image originale')
        expect(page.locator('#mt-name')).to_have_value('À conserver')
        page.locator('#mt-file').set_input_files(plan)
        expect(canvas).to_be_visible()
        page.locator('#mt-restore').click()
        expect(page.locator('#mt-storage')).to_contain_text('Relevé chargé')
        expect(page.locator('#mt-name')).to_have_value('Séjour en L')
        expect(page.locator('#mt-result')).to_be_empty()
        page.locator('#mt-height').fill('3')
        page.locator('#mt-run').click()
        expect(page.locator('#mt-result')).to_contain_text('Murs nets (m²) · 54')
        if os.getenv('BP_TEST_PDF'):
            out=Path(os.environ['BP_TEST_PDF']).parent/'plans'
            out.mkdir(parents=True,exist_ok=True)
            (out/'piece-L.png').write_bytes(plan['buffer'])
            (out/'rectangle.png').write_bytes(other['buffer'])
            (out/'releve-L.json').write_bytes(path.read_bytes())
            page.locator('#mt-result').scroll_into_view_if_needed()
            page.screenshot(path=out/'mesure-apres-reprise.png')

    def check_pdf(self, page, name, amounts):
        from io import BytesIO
        from pypdf import PdfReader
        pdf=page.pdf(format='A4',print_background=True)
        self.assertTrue(pdf.startswith(b'%PDF-'))
        document=PdfReader(BytesIO(pdf))
        self.assertGreater(len(document.pages),0)
        content=''.join(p.extract_text() for p in document.pages)
        for expected in amounts:
            self.assertIn(expected,''.join(content.split()))
        if os.getenv('BP_TEST_PDF'):
            target=Path(os.environ['BP_TEST_PDF'])
            target.mkdir(parents=True,exist_ok=True)
            (target/(name+'.pdf')).write_bytes(pdf)

    def test_ubl_printable_preview_and_hash(self):
        page=self.open_quote()
        page.evaluate("""async() => {
          const {sandboxInvoiceFixture}=await import('/einvoicing/sandbox-fixture.mjs');
          const {mapBatiPilotInvoice}=await import('/einvoicing/batipilot-adapter.mjs');
          const source=sandboxInvoiceFixture();
          const {xml}=mapBatiPilotInvoice(source);
          window.digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
            new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('');
          window.response={ok:true,xml,payload_sha256:await digest(xml)};
          window.actions=[];
          bpEInvoke=async(name,input)=>{
            actions.push(input.action);
            if(input.action==='status')return {ok:true,existing:false};
            if(input.action==='preview')return response;
            throw Error('Unexpected request');
          };
          D.clients=[source.client];D.factures_client=[{...source.invoice,statut:'Brouillon',client_id:source.client.id}];
          bpEIssueModal(source.invoice.id);
        }""")
        for i,rate in enumerate(['20','10']):
            page.locator('#bp-ei-unit-'+str(i)).select_option('C62')
            page.locator('#bp-ei-vat-'+str(i)).select_option(rate)
        page.locator('#bp-ei-identity').check()
        page.locator('#bp-ei-preview').click()
        expect(page.locator('#bp-ei-print')).to_be_enabled()
        with page.expect_popup() as popup:
            page.locator('#bp-ei-print').click()
        doc=popup.value
        expect(doc.locator('h1')).to_contain_text('BP-SANDBOX-2026-001')
        expect(doc.locator('main')).to_contain_text('document non émis')
        self.check_pdf(doc,'aperçu-ubl-fictif',['150,00','25,00','175,00','10%','20%','Tricatel','75001'])
        doc.close()
        page.locator('#bp-ei-send-confirm').check()
        expect(page.locator('#bp-ei-send')).to_be_enabled()
        page.locator('#bp-ei-terms').fill('Nouvelles conditions')
        expect(page.locator('#bp-ei-send')).to_be_disabled()
        expect(page.locator('#bp-ei-send-confirm')).not_to_be_checked()
        expect(page.locator('#bp-ei-print')).to_be_disabled()
        self.assertEqual(page.evaluate('actions'),['status','preview'])
        self.assertTrue(page.evaluate("""async() => {
          const refuse=async input=>{try{await BPUblView.render(input);return false;}catch{return true;}};
          const xml=response.xml.replace('175.00','177.00');
          return await refuse({...response,xml}) && await refuse({xml,payload_sha256:await digest(xml)});
        }"""))

    def test_pdf_of_fictional_quote_and_invoice(self):
        page=self.open_quote()
        for kind in ('devis','facture'):
            html=page.evaluate("""kind => {
              const row={id:'print',numero:'TEST-001',client:'Client fictif',date:today(),statut:'Brouillon',
                total_ht:10.25,total_tva:1.03,total_ttc:11.28,tva_pct:10,acompte:0,
                lignes:[{desc:'Peinture',qte:2.5,u:'m²',pu:4.10,total:10.25}]};
              D.settings.company='EXEMPLE FICTIF';
              if(kind==='devis'){D.devis_docs=[row];return buildDevisHTML(row.id);}
              D.factures_client=[row];return buildFactureHTML(row.id);
            }""",kind)
            doc=page.context.new_page()
            doc.set_content(html)
            self.check_pdf(doc,kind+'-fictif',['10,25','1,03','11,28','Peinture','TEST-001'])
            doc.close()
        page.evaluate("window.open=()=>null;printDevis('print');printFactureClient('print')")
        expect(page.locator('#toast-container')).to_contain_text('fenêtres contextuelles')

    def test_site_documents_and_handler_links(self):
        page=self.open_site()
        page.go_back()
        page.evaluate("""() => {
          D.page='appro';D.materiaux=[{id:'m',chantier_id:'site',ref:'P-01',designation:'Enduit <fin>',
           total:30,qte:3,unite:'kg',prix_u:10,statut:'Commandé'}];
          D.chantiers[0].notes='Note interne de test';
          pgAppro();
        }""")
        for fn,title,amounts in [('printBon','Bon de préparation',['Enduit<fin>','P-01']),
                                 ('printFiche','Fiche interne de chantier',['30,00','20,00','50,00'])]:
            with page.expect_popup() as popup:
                page.locator('#content button[onclick^="'+fn+'"]').first.click()
            doc=popup.value
            expect(doc.locator('h1')).to_have_text(title)
            expect(doc.locator('body')).not_to_contain_text('Note interne de test')
            if fn=='printBon':
                expect(doc.locator('body')).not_to_contain_text('Marge')
                expect(doc.locator('body')).not_to_contain_text('30,00')
            self.check_pdf(doc,fn,amounts)
            doc.close()
        page.evaluate("D.team={is_member:true,role:'member',owner_id:USER.id};printFiche('site')")
        expect(page.locator('#toast-container')).to_contain_text('réservée')

    def test_quote_print_invoice_and_payment(self):
        page=self.open_quote()
        start=time.monotonic()
        page.locator('#dv-client').fill('Client <Essai> & Co')
        page.locator('#dv-statut').select_option(label='Accepté')
        first=page.locator('#dv-lines .devis-line').first.locator('input')
        for n,value in enumerate(['Préparation <mur>','2.5','m²','4.10']):
            first.nth(n).fill(value)
        expect(page.locator('#dv-tot-ttc')).to_contain_text('11,28')
        quote=page.evaluate('saveDevis()')
        self.assertEqual(quote['total_ttc'],11.28)
        elapsed=time.monotonic()-start
        print(f'Devis local avec RPC simulée en {elapsed:.2f} s')
        self.assertLess(elapsed,300)
        piece=page.evaluate("buildDevisHTML(D.devis_docs[0].id)")
        self.assertIn('Préparation &lt;mur&gt;',piece)
        page.evaluate("factureDepuisDevis(D.devis_docs[0].id)")
        expect(page.locator('#fc-client')).to_have_value('Client <Essai> & Co')
        page.locator('#fc-acompte').fill('3.28')
        expect(page.locator('#fc-reste')).to_have_value('8.00')
        page.evaluate("saveFactureClient()")
        self.assertEqual(page.evaluate('D.factures_client[0].total_tva'),1.03)
        page.evaluate("D.factures_client[0].statut='Envoyée';modalReglement(D.factures_client[0].id)")
        expect(page.locator('#rg-montant')).to_have_value('8.00')
        page.locator('#rg-montant').fill('3')
        page.evaluate('saveReglement(D.factures_client[0].id)')
        piece=page.evaluate('buildFactureHTML(D.factures_client[0].id)')
        self.assertIn('5,00',piece)
        self.assertIn('Client &lt;Essai&gt; &amp; Co',piece)
        page.evaluate('modalReglement(D.factures_client[0].id)')
        expect(page.locator('#rg-montant')).to_have_value('5.00')
        page.evaluate('saveReglement(D.factures_client[0].id)')
        self.assertEqual(page.evaluate('D.factures_client[0].statut'),'Payée')
        self.assertIn('SOLDÉE',page.evaluate('buildFactureHTML(D.factures_client[0].id)'))

    def test_stock_search_and_modal_keep_text_and_keyboard_focus(self):
        page = self.visit()
        page.goto(self.base + "/app.html")
        expect(page.locator("#tab-login")).to_be_visible(timeout=5000)
        sample = 'Peinture <b>Blanche</b> & "Mat"'
        page.evaluate("""label => {
            $('auth-screen').style.display='none';
            $('app').classList.add('visible');
            D.settings.categories=['Catégorie <A>'];
            D.stocks=[{id:'sample',libelle:label,ref:'REF',unite:'L',qte:1,seuil:0,categorie:D.settings.categories[0]}];
            D.mouvements=[{libelle:label,type:'Entrée',qte:1,chantier:'Mur <A>'}];
            D.chantiers=[{nom:'Mur <A>',client:'Client & Co'}];
            pgStock();
        }""", sample)
        expect(page.get_by_text(sample, exact=True)).to_have_count(2)
        search = page.get_by_role("searchbox", name="Rechercher dans le stock")
        search.press_sequentially("PEINT")
        expect(search).to_have_value("PEINT")
        expect(search).to_be_focused()
        edit = page.get_by_role("button", name="Modifier l’article")
        edit.click()
        dialog = page.get_by_role("dialog", name="Modifier")
        expect(dialog).to_be_focused()
        expect(dialog.locator("#st-lib")).to_have_value(sample)
        page.keyboard.press("Shift+Tab")
        expect(dialog.get_by_role("button", name="Enregistrer")).to_be_focused()
        page.keyboard.press("Tab")
        expect(dialog.get_by_role("button", name="Fermer")).to_be_focused()
        page.keyboard.press("Escape")
        expect(dialog).to_be_hidden()
        expect(edit).to_be_focused()
        page.get_by_role("button", name="Sortie chantier").click()
        expect(page.get_by_role("dialog").locator("#adj-chantier option").nth(1)).to_have_text("Mur <A> — Client & Co")

    def test_job_site_fields_remain_text_in_view_and_edit(self):
        page = self.visit()
        page.goto(self.base + "/app.html")
        expect(page.locator("#tab-login")).to_be_visible(timeout=5000)
        name = 'Chantier <b>Nord</b> "A"'
        note = 'Note <b>à vérifier</b> & mesure'
        page.evaluate("""({name,note}) => {
            $('auth-screen').style.display='none';
            $('app').classList.add('visible');
            D.settings.metrics=[];
            D.chantiers=[{id:'sample',nom:name,client:'Client & Co',notes:note,etat:'En cours'}];
            openFicheChantier('sample');
        }""", {"name": name, "note": note})
        expect(page.locator("#modal-heading")).to_have_text("📂 " + name)
        expect(page.get_by_role("dialog").get_by_text(note, exact=True)).to_be_visible()
        page.get_by_role("button", name="Modifier").click()
        expect(page.locator("#m-notes")).to_have_value(note)
        expect(page.locator("#m-nom")).to_have_value(name)

    def test_editorial_guide_preserves_attribution_to_the_quote_demo(self):
        page = self.visit(self.devices["iPhone 13"])
        try:
            page.goto(self.base + "/?" + CAMPAIGN)
            page.get_by_role("link", name="Fiches pratiques").click()
            self.assertEqual(urlsplit(page.url).path, "/conseils.html")
            self.assertEqual(parse_qs(urlsplit(page.url).query), parse_qs(CAMPAIGN))
            article = page.locator("#devis-perimetre")
            expect(article.get_by_role("heading")).to_contain_text("périmètre net")
            download = article.get_by_role("link", name="Télécharger la fiche")
            expected = self.base + "/assets/conseils/devis-perimetre.jpg"
            image = page.request.get(expected)
            self.assertTrue(image.ok)
            self.assertEqual(image.body()[:2], b"\xff\xd8")
            expect(download).to_have_attribute("href", "/assets/conseils/devis-perimetre.jpg")
            article.get_by_role("link", name="Essayer le devis de démonstration").click()
            parsed = urlsplit(page.url)
            self.assertEqual((parsed.path, parsed.fragment), ("/demo.html", "devis"))
            self.assertEqual(parse_qs(parsed.query), parse_qs(CAMPAIGN))
        finally:
            page.close()

    def test_instagram_bio_to_demo_quote_and_trial(self):
        page = self.visit(self.devices["Pixel 7"])
        outbound = []
        page.on("request", lambda r: outbound.append(r.url) if not r.url.startswith(self.base) else None)
        tags = CAMPAIGN.replace("episode_2", "episode_900000001")
        start = time.monotonic()
        page.goto(self.base + "/?" + tags)
        page.get_by_role("link", name="Ouvrir la démonstration", exact=True).click()
        url = urlsplit(page.url)
        self.assertEqual((url.query, url.fragment), (tags, "devis"))
        form = page.locator("#view form")
        form.locator("input").nth(0).fill("Devis recette BTP")
        form.locator("input").nth(1).fill("1234")
        form.get_by_role("button").click()
        expect(page.get_by_text("Devis recette BTP", exact=True)).to_be_visible()
        self.assertLess(time.monotonic() - start, 300.0)
        self.assertEqual(outbound, [])
        page.get_by_role("link", name="Essayer BatiPilot", exact=True).click()
        self.assertEqual(urlsplit(page.url).query, "intent=signup&" + tags)
        expect(page.locator("#tab-signup")).to_be_visible(timeout=5000)


if __name__ == "__main__":
    unittest.main()
