/* ============================================================
   BatiPilot — Service Worker v51
   ============================================================
   DÉPLOIEMENT : Ce fichier doit être placé à la RACINE du repo,
   dans le même dossier que index.html (ou batipilot_v12.html).

   GitHub Pages example :
     repo/
     ├── index.html          ← votre app BatiPilot
     └── sw.js               ← ce fichier ici

   Si votre repo s'appelle "gestion_chantier", adaptez STATIC_ASSETS.
   ============================================================ */
'use strict';

/* ── Version du cache ──────────────────────────────────────── */
/* ⚠️  Incrémentez CACHE_VERSION à chaque déploiement pour
       forcer le rechargement chez tous les utilisateurs.      */
var CACHE_VERSION = 'batipilot-v51';
var CACHE_NAME    = CACHE_VERSION;

/* ── Assets à précacher à l'installation ──────────────────── */
/* Adaptez les chemins selon le nom de votre repo GitHub Pages  */
var STATIC_ASSETS = [
  '/',
  '/index.html',
  '/app.html',
  '/assets/vendor/supabase-2.120.1.js',
  '/demo.html',
  '/assets/bp-demo-devis.webp',
  '/logo.png',
  '/assets/batipilot.webp',
  '/assets/bp-design.css',
  '/assets/bp-work.css',
  '/assets/maison.svg',
  '/assets/manrope.woff2',
  '/assets/space-grotesk.woff2',
  '/assets/architecture-v4.svg',
  '/assets/bati-growth.js',
  '/rentabilite-chantier.html',
  '/logiciel-peinture-renovation.html',
  '/assets/bp-public-v6.css',
  '/assets/bp-public-v6.js',
  '/assets/bp-chantier-draft-v54.js',
  '/assets/bp-document-read.js',
  '/assets/bp-cad-ui.js',
  '/assets/bp-takeoff.js',
  '/assets/bp-ubl-view.js',
  '/assets/bp-cad-worker.js',
  '/assets/bp-preparation.js',
  '/assets/bp-stock-import.js',
  '/assets/bp-subcontract-pilot.js',
  '/assets/bp-partner-v6.js',
  '/diagnostic-facturation-electronique.html',
  '/plan-facturation-electronique-btp.html',
  '/assets/bp-checklist-48.js',
  '/partenaires.html',
  '/chantier-intelligent.html',
  '/migration.html',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/icons/phoenix.png',
  '/icons/batipilot-192.png',
  '/icons/batipilot-512.png',
  /* Si votre HTML s'appelle autrement : */
  /* '/batipilot_v12.html', */
  /* Si hébergé dans un sous-répertoire GitHub Pages :          */
  /* '/gestion_chantier/', '/gestion_chantier/index.html',     */
];

/* ── Domaines exclus du cache (APIs temps-réel) ───────────── */
var BYPASS_PATTERNS = [
  'supabase.co',      // Supabase REST, Auth, Storage
  'googleapis.com',   // Google Fonts
  'stripe.com',       // Stripe checkout & webhooks
  'boamp-datadila.opendatasoft.com', // offres publiques : résultats réseau
  'placehold.co',     // Placeholders images
];

/* ── INSTALL : précache des assets critiques ──────────────── */
self.addEventListener('install', function(e) {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        // Une erreur bloquante conserve le worker précédent et son cache complet.
        return cache.addAll(STATIC_ASSETS.map(function(path) {
          return new Request(path, {cache:'reload'});
        }));
      })
      .then(function() {
        /* Activer immédiatement sans attendre la fermeture des onglets */
        return self.skipWaiting();
      })
  );
});

/* ── ACTIVATE : nettoyage des anciens caches ──────────────── */
self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys()
      .then(function(keys) {
        return Promise.all(
          keys
            .filter(function(k) { return k.indexOf('batipilot-') === 0 && k !== CACHE_NAME; })
            .map(function(k) {
              console.log('[SW] Suppression ancien cache :', k);
              return caches.delete(k);
            })
        );
      })
      .then(function() {
        /* Prendre le contrôle de tous les onglets ouverts */
        return self.clients.claim();
      })
  );
});

/* ── FETCH ───────────────────────────────────────────────── */
self.addEventListener('fetch', function(e) {
  var url = e.request.url;

  /* 1. Ignorer les requêtes non-GET (POST, PUT, DELETE → Supabase) */
  if (e.request.method !== 'GET') return;

  /* 2. Bypass les APIs temps-réel */
  var isBypass = BYPASS_PATTERNS.some(function(p) {
    return url.indexOf(p) >= 0;
  });
  if (isBypass) return;

  /* 3. Ignorer les URLs non-HTTP (chrome-extension://, etc.) */
  if (!url.startsWith('http')) return;

  /* HTML: network first; cached navigation is only an offline fallback. */
  var target = new URL(url);
  if (target.origin === self.location.origin && ['/actualisation.html','/version.json','/espace-comptable.html','/espace-partenaire.html'].includes(target.pathname)) {
    e.respondWith(fetch(e.request,{cache:'no-store'}));
    return;
  }
  // Campaign-tagged navigations must not create persistent query-string cache entries.
  if (target.origin !== self.location.origin) return;
  if (target.search && e.request.mode !== 'navigate') {
    e.respondWith(fetch(e.request,{cache:'no-store'}));
    return;
  }
  if (target.origin === self.location.origin && (e.request.mode === 'navigate' || /\.html$/.test(target.pathname))) {
    e.respondWith(caches.open(CACHE_NAME).then(function(cache) {
      return fetch(e.request, {cache:'no-store'}).then(function(response) {
        if (!target.search && response.ok && response.type === 'basic') {
          return cache.put(e.request, response.clone()).catch(function(){}).then(function(){return response;});
        }
        return response;
      }).catch(function() {
        return cache.match(e.request).then(function(cached) {
          if (cached) return cached;
          if (target.pathname === '/app' || target.pathname === '/app.html') {
            return cache.match('/app.html').then(function(app){return app || Response.error();});
          }
          if (target.pathname === '/' || target.pathname === '/index.html') {
            return cache.match('/index.html').then(function(home){return home || Response.error();});
          }
          return Response.error();
        });
      });
    }));
    return;
  }

  /* Les ressources versionnées sont remplacées ensemble lors de l’installation. */
  if (STATIC_ASSETS.indexOf(target.pathname) < 0) return;
  e.respondWith(caches.open(CACHE_NAME).then(function(cache) {
    return cache.match(e.request).then(function(cached) {
      return cached || fetch(e.request);
    });
  }));
});

/* ── MESSAGE : contrôle depuis l'application principale ───── */
self.addEventListener('message', function(e) {
  if (!e.data) return;

  /* Forcer l'activation d'une nouvelle version */
  if (e.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  /* Vider tout le cache (bouton "Vider le cache" dans les paramètres) */
  if (e.data.type === 'CLEAR_CACHE') {
    caches.delete(CACHE_NAME).then(function() {
      if (e.source) e.source.postMessage({ type: 'CACHE_CLEARED' });
    });
  }
});
