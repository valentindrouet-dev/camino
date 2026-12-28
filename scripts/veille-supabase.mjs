/**
 * Garde le projet Supabase éveillé : appelle la fonction `veiller()`
 * (supabase/veille.sql), qui écrit la date du jour dans la base.
 *
 * Lancé chaque jour par .github/workflows/veille-supabase.yml. À la main :
 *   node --experimental-strip-types scripts/veille-supabase.mjs
 *
 * L'adresse et la clé viennent de src/net/config.ts : elles sont publiques.
 * Un échec sort en erreur, avec ce qu'il faut faire : une veille muette
 * laisserait croire que tout va bien.
 */
import { pathToFileURL } from 'node:url'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../src/net/config.ts'

const attendre = (ms) => new Promise((r) => setTimeout(r, ms))

/** Un appel. `definitif` : inutile de réessayer, rien ne changera tout seul. */
async function appeler(url, cle) {
  let reponse
  try {
    reponse = await fetch(`${url}/rest/v1/rpc/veiller`, {
      method: 'POST',
      headers: { apikey: cle, Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (e) {
    return { ok: false, definitif: false, message: `Le projet ne répond pas (${e.cause?.code ?? e.name}). S'il est en pause, le réveiller depuis le tableau de bord Supabase.` }
  }
  const texte = await reponse.text()
  if (reponse.ok) return { ok: true, message: `Base éveillée, date écrite : ${texte.replaceAll('"', '').trim()}` }
  if (reponse.status === 404 && texte.includes('PGRST202')) {
    return { ok: false, definitif: true, message: 'La fonction « veiller » manque dans la base : exécuter supabase/veille.sql dans l’éditeur SQL de Supabase.' }
  }
  if (reponse.status === 540) {
    return { ok: false, definitif: true, message: 'Le projet est en pause : le réveiller depuis le tableau de bord Supabase.' }
  }
  return { ok: false, definitif: false, message: `Réponse inattendue du projet : HTTP ${reponse.status} ${texte.slice(0, 200)}` }
}

/** Réessaie les pannes passagères ; s'arrête aussitôt sur une vraie cause. */
export async function veiller(url, cle, { essais = 4, pause = 15_000 } = {}) {
  let r
  for (let i = 1; i <= essais; i++) {
    r = await appeler(url, cle)
    if (r.ok || r.definitif) return r
    if (i < essais) await attendre(pause)
  }
  return r
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await veiller(SUPABASE_URL, SUPABASE_ANON_KEY)
  // « ::error:: » fait remonter le message en tête de la page du workflow.
  console.log(r.ok ? r.message : `::error::${r.message}`)
  process.exitCode = r.ok ? 0 : 1
}
