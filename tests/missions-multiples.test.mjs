import { test } from 'node:test'
import assert from 'node:assert/strict'

const E = await import('../src/engine/index.ts')

function partie(seed, cartes = {}, variants = {}) {
  const base = E.clearVariants(E.defaultOptions(seed))
  const options = { ...base, useCards: true, cardCount: 2, ...cartes, ruleset: { ...base.ruleset, variants } }
  return E.createGame({ players: E.defaultPlayers(3), options })
}

test('Missions Multiples : les deux cartes choisies sont celles de la table, dans l’ordre', () => {
  const s = partie('deux', { cardId: 'squares', cardId2: 'crossing' })
  assert.deepEqual(s.cardIds, ['squares', 'crossing'])
  const v2 = partie('deux', { cardId: 'v2-corners', cardId2: 'v2-thrifty' }, { devV2: true })
  assert.deepEqual(v2.cardIds, ['v2-corners', 'v2-thrifty'])
})

test('Missions Multiples : une carte choisie, l’autre tirée au hasard, jamais la même', () => {
  for (let g = 0; g < 60; g++) {
    const s = partie(`seconde-${g}`, { cardId2: 'crossing' })
    assert.equal(s.cardIds.length, 2)
    assert.equal(s.cardIds[1], 'crossing')
    assert.notEqual(s.cardIds[0], 'crossing')
    const t = partie(`premiere-${g}`, { cardId: 'squares' })
    assert.equal(t.cardIds[0], 'squares')
    assert.notEqual(t.cardIds[1], 'squares')
  }
})

test('Missions Multiples : deux fois la même carte, la seconde est tirée au hasard', () => {
  for (let g = 0; g < 30; g++) {
    const s = partie(`double-${g}`, { cardId: 'squares', cardId2: 'squares' })
    assert.equal(s.cardIds[0], 'squares')
    assert.notEqual(s.cardIds[1], 'squares')
  }
})

test('la seconde carte est ignorée hors paquet, ou avec une seule carte', () => {
  const v2 = partie('hors-paquet', { cardId: 'v2-corners', cardId2: 'squares' }, { devV2: true })
  assert.equal(v2.cardIds[0], 'v2-corners')
  assert.ok(v2.cardIds[1].startsWith('v2-'), 'une carte de la boîte ne passe pas en Dév v2')
  const une = partie('une', { cardCount: 1, cardId: 'squares', cardId2: 'crossing' })
  assert.deepEqual(une.cardIds, ['squares'])
})

test('sans seconde carte choisie, le tirage ne change pas', () => {
  for (let g = 0; g < 40; g++) {
    const avec = partie(`stable-${g}`, { cardId: 'squares', cardId2: undefined })
    const sans = partie(`stable-${g}`, { cardId: 'squares' })
    assert.deepEqual(avec.cardIds, sans.cardIds)
    assert.deepEqual(avec.bag, sans.bag)
  }
})

/* La règle des couleurs, Dév v2 ------------------------------------------ */

const V2 = { devV2: true }
const coul = (id) => E.cardById(id).famille
const vont = (a, b) => coul(a) === 'blanc' || coul(b) === 'blanc' || coul(a) !== coul(b)

test('règle des couleurs : au tirage, jamais deux missions de la même couleur', () => {
  const vus = new Set()
  for (let g = 0; g < 600; g++) {
    const s = partie(`couleurs-${g}`, {}, V2)
    const [a, b] = s.cardIds
    assert.ok(vont(a, b), `${a} + ${b}`)
    vus.add([coul(a), coul(b)].sort().join('+'))
  }
  // Toutes les rencontres permises arrivent, blanche + blanche comprise.
  for (const p of ['blanc+blanc', 'blanc+jaune', 'blanc+bleu', 'blanc+rose', 'bleu+jaune', 'bleu+rose', 'jaune+rose'])
    assert.ok(vus.has(p), p)
  for (const p of ['jaune+jaune', 'bleu+bleu', 'rose+rose']) assert.ok(!vus.has(p), p)
})

test('règle des couleurs : une carte choisie, l’autre est tirée dans une autre couleur', () => {
  for (let g = 0; g < 80; g++) {
    const une = partie(`choisie-1-${g}`, { cardId: 'v2-exact-4' }, V2)
    assert.equal(une.cardIds[0], 'v2-exact-4')
    assert.notEqual(coul(une.cardIds[1]), 'jaune')
    const deux = partie(`choisie-2-${g}`, { cardId2: 'v2-black-positive' }, V2)
    assert.equal(deux.cardIds[1], 'v2-black-positive')
    assert.notEqual(coul(deux.cardIds[0]), 'rose')
  }
})

test('règle des couleurs : deux cartes CHOISIES de la même couleur sont gardées (outil de développement)', () => {
  for (let g = 0; g < 20; g++) {
    const s = partie(`hors-regle-${g}`, { cardId: 'v2-exact-4', cardId2: 'v2-exact-5' }, V2)
    assert.deepEqual(s.cardIds, ['v2-exact-4', 'v2-exact-5'])
  }
  assert.equal(E.missionsCompatibles(E.cardById('v2-exact-4'), E.cardById('v2-exact-5')), false, 'la règle, elle, n’a pas changé')
  // Avec une troisième carte, le hasard respecte toujours la règle face aux deux choisies.
  for (let g = 0; g < 40; g++) {
    const s = partie(`hors-regle-3-${g}`, { cardCount: 3, cardId: 'v2-exact-4', cardId2: 'v2-exact-5' }, V2)
    assert.notEqual(coul(s.cardIds[2]), 'jaune')
  }
  // Une blanche choisie avec n'importe quelle carte, évidemment, aussi.
  assert.deepEqual(partie('blanche', { cardId: 'v2-squares', cardId2: 'v2-corners' }, V2).cardIds, ['v2-squares', 'v2-corners'])
})

test('règle des couleurs : le jeu de la boîte n’est pas concerné', () => {
  assert.deepEqual(partie('boite', { cardId: 'exact-4', cardId2: 'exact-5' }).cardIds, ['exact-4', 'exact-5'])
  assert.equal(E.missionsCompatibles(E.cardById('exact-4'), E.cardById('exact-5')), true)
})
