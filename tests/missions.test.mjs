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
