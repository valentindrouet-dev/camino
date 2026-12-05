import { test } from 'node:test'
import assert from 'node:assert/strict'

// Un localStorage minimal : la page Réglages ne vit que dans le navigateur.
const memoire = new Map()
globalThis.localStorage = {
  getItem: (c) => (memoire.has(c) ? memoire.get(c) : null),
  setItem: (c, v) => memoire.set(c, String(v)),
  removeItem: (c) => memoire.delete(c),
}
const R = await import('../src/ui/reglages.ts')

test('un nouveau venu ne voit à l’accueil ni Tuiles, ni Plateaux, ni Score', () => {
  memoire.clear()
  const r = R.chargerReglages()
  for (const g of ['TUILES', 'PLATEAUX', 'SCORE', 'NON CONSERVÉES']) assert.ok(!R.groupeVisible(r, g), g)
  for (const g of ['DÉVELOPPEMENT', 'CARTES MISSIONS', 'SYMBOLES']) assert.ok(R.groupeVisible(r, g), g)
})

test('les réglages déjà faits sont gardés, avec les trois familles en plus', () => {
  memoire.clear()
  memoire.set('camino.reglages.v4', JSON.stringify({
    groupesMasques: ['NON CONSERVÉES'], variantesMasquees: ['stars'], deplacees: { balanced: 'SYMBOLES' },
  }))
  const r = R.chargerReglages()
  assert.deepEqual([...r.groupesMasques].sort(), ['NON CONSERVÉES', 'PLATEAUX', 'SCORE', 'TUILES'])
  assert.deepEqual(r.variantesMasquees, ['stars'], 'les étoiles restent masquées comme choisi')
  assert.equal(r.deplacees.balanced, 'SYMBOLES', 'un déménagement est gardé')
  assert.ok(memoire.has('camino.reglages.v5'))
  assert.ok(!memoire.has('camino.reglages.v4'))
  // Rechargé, rien ne change.
  assert.deepEqual(R.chargerReglages(), r)
})
