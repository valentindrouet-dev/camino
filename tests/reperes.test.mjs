import { test } from 'node:test'
import assert from 'node:assert/strict'

const E = await import('../src/engine/index.ts')

/** Une partie de bots jouée jusqu'au bout, avec deux missions choisies. */
function partie(seed, cardId, cardId2, variants = {}) {
  const base = E.clearVariants(E.defaultOptions(seed))
  const options = {
    ...base,
    useCards: true,
    cardCount: 2,
    cardId,
    cardId2,
    ruleset: { ...base.ruleset, variants: { ...base.ruleset.variants, ...variants } },
  }
  let state = E.createGame({ players: E.defaultPlayers(2), options })
  const etapes = [state]
  let garde = 0
  while (state.phase === 'playing' && garde++ < 500) {
    state = E.applyMove(state, E.bestMove(state, E.currentPlayer(state).kind))
    etapes.push(state)
  }
  return etapes
}

/** Les repères d'un joueur disent exactement les points de ses missions. */
function verifie(state, idBord, idCarre) {
  for (const p of state.players) {
    const reperes = E.reperesMissions(state, p.id)
    const points = Object.fromEntries(E.cardResults(state, p.id).map((r) => [r.card.id, r.points]))
    const bords = reperes.filter((r) => r.genre === 'bord')
    const carres = reperes.filter((r) => r.genre === 'carre')
    assert.equal(
      bords.reduce((s, r) => s + (r.points ?? 0), 0),
      points[idBord],
      'les « +2 » posés sur les bords font les points de la carte',
    )
    assert.equal(
      carres.reduce((s, r) => s + r.points, 0),
      points[idCarre],
      'les « +6 » des carrés font les points de la carte',
    )
    for (const r of bords) {
      assert.ok(r.quarts.length === 1 || r.quarts.length === 2, 'un morceau de bord : un ou deux quarts')
      for (const q of r.quarts) assert.ok(q >= 0 && q < p.board.cells.length * 4)
      assert.ok([0, 1, 2, 3].includes(r.cote))
    }
    const tuiles = bords.filter((r) => r.points).length
    assert.equal(tuiles * 2, points[idBord], 'un seul « +2 » par tuile')
    for (const r of carres) assert.equal(new Set(r.quarts).size, 4, 'un carré fait quatre quarts')
  }
  return state.players.reduce((n, p) => n + E.reperesMissions(state, p.id).length, 0)
}

test('Bord de Couleur Identique et Les Carrés : les repères suivent le score, coup après coup', () => {
  let vus = 0
  for (let g = 0; g < 12; g++) {
    for (const s of partie(`reperes-${g}`, 'matching-edge', 'squares')) vus += verifie(s, 'matching-edge', 'squares')
  }
  assert.ok(vus > 50, `assez de repères pour que le test dise quelque chose (${vus})`)
})

test('Dév v2 : mêmes repères pour les cartes 14 et 10', () => {
  let vus = 0
  for (let g = 0; g < 12; g++) {
    for (const s of partie(`reperes-v2-${g}`, 'v2-matching-edge', 'v2-squares', { devV2: true })) {
      vus += verifie(s, 'v2-matching-edge', 'v2-squares')
    }
  }
  assert.ok(vus > 50, `assez de repères pour que le test dise quelque chose (${vus})`)
})

test('sans ces missions, aucun repère', () => {
  const [debut] = partie('sans', 'crossing', 'corners')
  const fin = partie('sans', 'crossing', 'corners').at(-1)
  for (const s of [debut, fin]) for (const p of s.players) assert.deepEqual(E.reperesMissions(s, p.id), [])
})
