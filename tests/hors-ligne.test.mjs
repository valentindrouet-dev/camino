import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'

const racine = new URL('../', import.meta.url)
const lire = (f) => readFileSync(new URL(f, racine))

// GitHub Pages sert la branche telle quelle : les fichiers de l'application
// hors connexion vivent à la racine, et en copie dans public/ pour `dist`.
for (const f of ['sw.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'apple-touch-icon.png']) {
  test(`${f} : la copie de la racine et celle de public/ sont identiques`, () => {
    assert.ok(existsSync(new URL(f, racine)), `${f} à la racine`)
    assert.ok(lire(f).equals(lire('public/' + f)), `${f} identique dans public/`)
  })
}

test('le service worker garde une copie de chaque fichier construit', () => {
  const sw = lire('sw.js').toString()
  // Chaque fichier que le build dépose dans assets/ doit être dans la liste :
  // un nouveau morceau de code oublié manquerait hors connexion.
  for (const f of readdirSync(new URL('assets/', racine))) {
    assert.ok(sw.includes(`'./assets/${f}'`), `assets/${f} absent de la copie hors connexion`)
  }
  for (const f of ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './apple-touch-icon.png']) {
    assert.ok(sw.includes(`'${f}'`), `${f} absent de la copie hors connexion`)
  }
})

test('le manifeste décrit une application installable', () => {
  const m = JSON.parse(lire('manifest.webmanifest'))
  assert.equal(m.display, 'standalone')
  assert.equal(m.start_url, './')
  assert.equal(m.scope, './')
  const tailles = m.icons.map((i) => i.sizes)
  assert.ok(tailles.includes('192x192') && tailles.includes('512x512'))
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, racine)), i.src)
})

test('la page déclare le manifeste et enregistre le service worker', () => {
  const html = lire('index.html').toString()
  assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest"/)
  // Sans « vite-ignore », Vite recopie le manifeste dans assets/ sous un autre
  // nom, avec des chemins d'icônes faux, et ce fichier finit commité.
  assert.match(html, /<link rel="manifest"[^>]*vite-ignore/)
  assert.match(html, /serviceWorker\.register\('\.\/sw\.js'\)/)
  assert.match(html, /rel="apple-touch-icon"/)
})
