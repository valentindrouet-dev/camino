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
