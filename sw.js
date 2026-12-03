/*
 * CAMINO hors connexion — le service worker.
 *
 * Il garde une copie de l'application : la page, le script, la feuille de
 * style, le client des salons en ligne, les icônes. Installée sur l'écran
 * d'accueil d'un iPhone ou d'un iPad, l'application démarre alors sans réseau.
 *
 * Stratégie : le réseau d'abord, la copie ensuite. Tant qu'on est connecté,
 * on reçoit toujours la dernière version publiée — rien ne reste coincé dans
 * un cache — et chaque réponse reçue met la copie à jour. Sans réseau, ou si
 * le réseau ne répond pas dans les quatre secondes, on sert la copie.
 *
 * Ce fichier est publié tel quel à la racine du site : il existe en deux
 * exemplaires identiques, `sw.js` (servi par GitHub Pages depuis la branche)
 * et `public/sw.js` (copié par Vite dans `dist`). Un test vérifie qu'ils ne
 * divergent pas.
 */

const CACHE = 'camino-hors-ligne-1'
/** Tout ce dont l'application a besoin pour démarrer et jouer. */
const FICHIERS = [
  './',
  './assets/camino.js',
  './assets/camino.css',
  './assets/camino-reseau.js',
  './assets/camino.png',
  './apple-touch-icon.png',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
]
const DELAI_RESEAU_MS = 4000

const BASE = new URL('./', self.location).href
const URLS = FICHIERS.map((f) => new URL(f, BASE).href)
const CONNUES = new Set(URLS)

/**
 * La clé d'un fichier dans la copie : son adresse sans paramètres. La page
 * charge le script avec « ?fb=<heure> » ou « ?b=<version> » pour échapper aux
 * caches du navigateur ; la copie, elle, n'en garde qu'un exemplaire.
 */
function cle(url) {
  const u = new URL(url)
  u.search = ''
  u.hash = ''
  return u.href === BASE + 'index.html' ? BASE : u.href
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      // Un fichier qui manque ne doit pas empêcher l'installation : il sera
      // repris au prochain passage en ligne.
      await Promise.allSettled(
        URLS.map(async (url) => {
          const r = await fetch(url, { cache: 'reload' })
          if (r.ok) await cache.put(cle(url), r)
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const nom of await caches.keys()) {
        if (nom.startsWith('camino-') && nom !== CACHE) await caches.delete(nom)
      }
      await self.clients.claim()
    })(),
  )
})

function avecDelai(promesse, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('délai dépassé')), ms)
    promesse.then(
      (r) => {
        clearTimeout(t)
        resolve(r)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

let dernierRafraichissement = 0
/**
 * Après une visite en ligne, on revalide toute la copie — pas seulement ce
 * que la page a demandé — pour que le client des salons, chargé à la demande,
 * reste de la même version que le script principal. Les requêtes sont
 * conditionnelles : un fichier inchangé ne se retélécharge pas.
 */
async function rafraichir() {
  if (Date.now() - dernierRafraichissement < 60_000) return
  dernierRafraichissement = Date.now()
  const cache = await caches.open(CACHE)
  await Promise.allSettled(
    URLS.map(async (url) => {
      const r = await fetch(url, { cache: 'no-cache' })
      if (r.ok) await cache.put(cle(url), r)
    }),
  )
}

/** Rend la réponse, et dit si elle vient du réseau. */
async function reseauPuisCopie(request, k, navigation) {
  const cache = await caches.open(CACHE)
  try {
    const r = await avecDelai(fetch(request), DELAI_RESEAU_MS)
    if (r.ok) await cache.put(k, r.clone())
    return { reponse: r, enLigne: r.ok }
  } catch {
    const copie = await cache.match(k)
    if (copie) return { reponse: copie, enLigne: false }
    if (navigation) {
      const page = new Response(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<title>CAMINO</title><body style="font-family:system-ui;padding:24px;color:#33291f;background:#fffdf5">' +
          '<h1 style="font-size:18px">CAMINO n’est pas encore disponible hors connexion</h1>' +
          '<p>Ouvrez l’application une fois avec du réseau : elle sera ensuite utilisable sans.</p>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      )
      return { reponse: page, enLigne: false }
    }
    return { reponse: Response.error(), enLigne: false }
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // Les salons en ligne et tout ce qui vit ailleurs passent sans détour.
  if (url.origin !== self.location.origin) return
  const navigation = request.mode === 'navigate'
  const k = navigation ? BASE : cle(request.url)
  // Ce que l'application ne connaît pas (le code source que la page tente
  // d'abord, par exemple) suit son cours normal : son échec déclenche le
  // chargement de secours d'index.html.
  if (!navigation && !CONNUES.has(k)) return
  const resultat = reseauPuisCopie(request, k, navigation)
  event.respondWith(resultat.then((x) => x.reponse))
  // Une visite en ligne revalide toute la copie, en tâche de fond.
  if (navigation) event.waitUntil(resultat.then((x) => (x.enLigne ? rafraichir() : null)).catch(() => null))
})
