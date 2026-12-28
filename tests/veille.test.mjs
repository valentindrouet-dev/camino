import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

const { veiller } = await import('../scripts/veille-supabase.mjs')

/** Un faux projet Supabase, qui rend les réponses données l'une après l'autre. */
async function avecServeur(reponses, essai) {
  const recus = []
  const serveur = createServer((req, res) => {
    recus.push({ methode: req.method, chemin: req.url, cle: req.headers.apikey })
    const [statut, corps] = reponses[Math.min(recus.length, reponses.length) - 1]
    res.writeHead(statut, { 'Content-Type': 'application/json' }).end(corps)
  })
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r))
  try {
    await essai(`http://127.0.0.1:${serveur.address().port}`, recus)
  } finally {
    serveur.close()
  }
}

const VITE = { essais: 3, pause: 1 }

test('veille Supabase : une écriture réussie, un seul appel, avec la clé publique', async () => {
  await avecServeur([[200, '"2026-12-28T05:23:00+00:00"']], async (url, recus) => {
    const r = await veiller(url, 'cle-publique', VITE)
    assert.equal(r.ok, true)
    assert.match(r.message, /2026-12-28/)
    assert.deepEqual(recus, [{ methode: 'POST', chemin: '/rest/v1/rpc/veiller', cle: 'cle-publique' }])
  })
})

test('veille Supabase : fonction absente ou projet en pause, elle le dit sans insister', async () => {
  await avecServeur([[404, '{"code":"PGRST202"}']], async (url, recus) => {
    const r = await veiller(url, 'k', VITE)
    assert.equal(r.ok, false)
    assert.match(r.message, /veille\.sql/)
    assert.equal(recus.length, 1)
  })
  await avecServeur([[540, '{}']], async (url) => {
    const r = await veiller(url, 'k', VITE)
    assert.equal(r.ok, false)
    assert.match(r.message, /en pause/)
  })
})

test('veille Supabase : une panne passagère est réessayée, une panne qui dure échoue', async () => {
  await avecServeur([[503, ''], [200, '"2026-12-28"']], async (url, recus) => {
    assert.equal((await veiller(url, 'k', VITE)).ok, true)
    assert.equal(recus.length, 2)
  })
  const r = await veiller('http://127.0.0.1:1', 'k', VITE)
  assert.equal(r.ok, false)
  assert.match(r.message, /ne répond pas/)
})
