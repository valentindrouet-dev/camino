import { test } from 'node:test'
import assert from 'node:assert/strict'

const E = await import('../src/engine/index.ts')
const M = await import('../src/ui/missions.ts')

test('la page Missions a une fiche pour chaque carte du paquet Dév v2, et pas une de plus', () => {
  const ids = E.CARTES_V2.map((c) => c.id).sort()
  assert.deepEqual(Object.keys(M.FICHES).sort(), ids)
  for (const c of E.CARTES_V2) {
    assert.ok(c.numero, `${c.id} a un numéro`)
    assert.ok(c.nomCourt, `${c.id} a un nom court`)
    assert.equal(c.name.startsWith(`Mission ${c.numero} — ${c.nomCourt}`), true, c.name)
    assert.ok(['valide', 'en-cours'].includes(M.FICHES[c.id].statut))
  }
})

test('la page Missions compte 18 cartes au plateau, et les retirées n’y sont pas', () => {
  const plateau = E.CARTES_V2.filter((c) => !c.bordsQuatreCouleurs)
  assert.equal(plateau.length, 18)
  for (const r of M.RETIREES) {
    const nom = r.nom.replace(/ \(.*\)$/, '')
    assert.ok(!E.CARTES_V2.some((c) => c.nomCourt === nom), `${nom} est bien retirée`)
  }
})

test('couleurs Dév v2 : 6 jaunes, 6 bleues, 3 roses, 3 blanches, et chaque carte en a une', () => {
  const plateau = E.CARTES_V2.filter((c) => !c.bordsQuatreCouleurs)
  const compte = (f) => plateau.filter((c) => E.familleDe(c) === f).map((c) => c.numero)
  assert.deepEqual(compte('jaune'), ['01', '02', '03', '08', '12', '18'])
  assert.deepEqual(compte('bleu'), ['04', '05', '09', '11', '13', '15'])
  assert.deepEqual(compte('rose'), ['06', '07', '17'])
  assert.deepEqual(compte('blanc'), ['10', '14', '16'])
  for (const c of E.CARTES_V2) assert.ok(c.famille, `${c.id} a une couleur`)
  assert.equal(E.familleDe(E.cardById('v2-border-colors')), 'bleu')
})

test('couleurs Dév v2 : deux missions qui se gênent sont toujours de la même couleur, jamais blanches', () => {
  // Conflits de règle, ou effets mesurés sur 153 paires simulées.
  const CONFLITS = [
    ['04', '05'], ['06', '07'], ['06', '17'], ['07', '17'], ['09', '15'], ['11', '15'], ['11', '13'],
    ['01', '02'], ['02', '03'], ['01', '08'], ['03', '08'], ['08', '18'], ['01', '12'], ['02', '12'], ['08', '12'],
  ]
  const par = Object.fromEntries(E.CARTES_V2.map((c) => [c.numero, E.familleDe(c)]))
  for (const [a, b] of CONFLITS) {
    assert.notEqual(par[a], 'blanc', `${a} ne peut pas être blanche`)
    assert.equal(par[a], par[b], `${a} et ${b} doivent partager une couleur`)
  }
})

test('hors Dév v2, une carte garde la couleur de sa série', () => {
  assert.equal(E.familleDe(E.cardById('exact-4')), 'jaune')
  assert.equal(E.familleDe(E.cardById('clean-edge')), 'rose')
  assert.equal(E.familleDe(E.cardById('sudden-death')), 'bleu')
})
