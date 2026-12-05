import { useState } from 'react'
import { CARTES_V2, cardText, FAMILLES, familleDe } from '../../engine/index.ts'
import type { Famille, MissionCard } from '../../engine/index.ts'
import { CLASSE_FAMILLE } from '../components/MissionCard.tsx'
import { B01, FICHES, MISE_A_JOUR, REGLE_COMMUNE, RETIREES } from '../missions.ts'
import type { Fiche, Statut } from '../missions.ts'

interface Props {
  onBack: () => void
}

const LIBELLE: Record<Statut, string> = { valide: 'validée', 'en-cours': 'en cours' }

/** Ce que vaut la carte, en clair : « +4 par chemin », « +8, égalité +4 ». */
function points(card: MissionCard, fiche: Fiche): string {
  if (fiche.points) return fiche.points
  if (!fiche.unite) return card.badge
  return fiche.unite.startsWith('égalité') ? `${card.badge}, ${fiche.unite}` : `${card.badge} ${fiche.unite}`
}

/**
 * Les cartes missions, une par une : nom, points et texte exact, avec ce qui
 * reste à trancher. Nom, valeur et texte sont lus dans le paquet Dév v2 du
 * moteur : la page dit toujours ce que l'on joue.
 */
export function MissionsScreen({ onBack }: Props) {
  const [message, setMessage] = useState<string | null>(null)
  const plateau = CARTES_V2.filter((c) => !c.bordsQuatreCouleurs)
  const verso = CARTES_V2.filter((c) => c.bordsQuatreCouleurs)
  const validees = plateau.filter((c) => FICHES[c.id]?.statut === 'valide').length

  const partager = async () => {
    const url = `${location.origin}${location.pathname}#missions`
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Lien copié : il ouvre cette page directement.')
    } catch {
      window.prompt('Copiez ce lien :', url)
    }
  }

  return (
    <div className="sheet missions">
      <div className="row wrap missions-entete">
        <h2>Missions</h2>
        <div className="row wrap impression-cachee">
          <button className="btn small" onClick={partager}>
            🔗 Partager
          </button>
          <button className="btn small" onClick={() => window.print()}>
            🖨 Imprimer / PDF
          </button>
          <button className="btn small" onClick={onBack}>
            ← Retour
          </button>
        </div>
      </div>
      {message && <p className="good-box impression-cachee">{message}</p>}

      <p className="note missions-intro">
        Les {plateau.length} cartes missions retenues, au {dateLisible(MISE_A_JOUR)} :{' '}
        <strong>{validees} validées</strong>, <strong>{plateau.length - validees} en cours</strong>.
        Noms, points et textes sont ceux que joue la variante Dév v2 : cette page change avec elle.
      </p>

      <div className="missions-regle">
        <strong>Règle commune</strong> {REGLE_COMMUNE}
      </div>

      <div className="missions-familles">
        <p>
          <strong>Couleurs, proposition</strong> Deux missions de même couleur ne se jouent pas
          ensemble. Le blanc n’est pas une couleur : une mission blanche se joue avec toutes,
          blanche comprise.
        </p>
        <div className="row wrap">
          {(Object.keys(FAMILLES) as Famille[]).map((f) => (
            <span key={f} className={`tag fiche-famille ${f}`}>
              {FAMILLES[f].pastille} {FAMILLES[f].nom} · {FAMILLES[f].theme} ·{' '}
              {plateau.filter((c) => familleDe(c) === f).length}
            </span>
          ))}
        </div>
      </div>

      <div className="missions-liste">
        {plateau.map((c) => (
          <FicheMission key={c.id} card={c} fiche={FICHES[c.id]} />
        ))}
      </div>

      <h3 className="missions-section">Avec la variante Bords 4 Couleurs</h3>
      <div className="missions-liste">
        <FicheVue
          numero={B01.numero}
          nom={B01.nom}
          badge={B01.badge}
          famille="blanc"
          points={B01.points}
          texte={B01.texte}
          statut={B01.statut}
          note={B01.note}
        />
        {verso.map((c) => (
          <FicheMission key={c.id} card={c} fiche={FICHES[c.id]} />
        ))}
      </div>

      <h3 className="missions-section">Retirées</h3>
      <ul className="missions-retirees">
        {RETIREES.map((r) => (
          <li key={r.nom}>
            <strong>{r.nom}</strong> : {r.raison}
          </li>
        ))}
      </ul>
    </div>
  )
}

function FicheMission({ card, fiche }: { card: MissionCard; fiche: Fiche }) {
  const texte = cardText(card)
  return (
    <FicheVue
      numero={card.numero ?? ''}
      nom={card.nomCourt ?? card.name}
      badge={card.badge}
      famille={familleDe(card)}
      points={points(card, fiche)}
      texte={fiche.preambule ? `${fiche.preambule} ${texte}` : texte}
      statut={fiche.statut}
      note={fiche.note}
      reformulation={fiche.reformulation}
    />
  )
}

function FicheVue(p: {
  numero: string
  nom: string
  badge: string
  famille: Famille
  points: string
  texte: string
  statut: Statut
  note?: string
  reformulation?: string
}) {
  return (
    <article className={`fiche-mission ${p.statut}`}>
      <span className={`fiche-badge ${CLASSE_FAMILLE[p.famille]}`} aria-hidden="true">
        {p.badge}
      </span>
      <div className="fiche-corps">
        <div className="fiche-tete">
          <span className="fiche-numero">Mission {p.numero}</span>
          <span className="row" style={{ gap: 6 }}>
            <span className={`tag fiche-famille ${p.famille}`}>
              {FAMILLES[p.famille].pastille} {FAMILLES[p.famille].nom}
            </span>
            <span className={`tag fiche-statut ${p.statut}`}>{LIBELLE[p.statut]}</span>
          </span>
        </div>
        <h4>{p.nom}</h4>
        <div className="fiche-points">{p.points}</div>
        <p className="fiche-texte">{p.texte}</p>
        {p.reformulation && (
          <p className="fiche-reformulation">
            <strong>Reformulation à valider</strong> « {p.reformulation} »
          </p>
        )}
        {p.note && <p className="note fiche-note">{p.note}</p>}
      </div>
    </article>
  )
}

function dateLisible(iso: string): string {
  const [a, m, j] = iso.split('-').map(Number)
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  return `${j} ${mois[m - 1]} ${a}`
}
