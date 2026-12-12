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
        cls.devices = pw.devices
        binary = os.getenv("BP_TEST_CHROMIUM")
        cls.browser = pw.chromium.launch(executable_path=binary, headless=True)
        cls.addClassCleanup(cls.browser.close)

    def visit(self, options=None):
        context = self.browser.new_context(service_workers="block", reduced_motion="reduce", **(options or {}))
        self.addCleanup(context.close)

        def route(request_route):
            url = request_route.request.url
            if url.startswith(self.base + "/") and "/cdn-cgi/" not in url:
                request_route.continue_()
            elif "cdn.jsdelivr.net/npm/@supabase/supabase-js@" in url:
                request_route.fulfill(content_type="text/javascript", body=AUTH_STUB)
            else:
                request_route.abort()

        context.route("**/*", route)
        return context.new_page()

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
