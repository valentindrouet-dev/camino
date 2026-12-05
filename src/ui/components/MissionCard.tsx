import { cardText, familleDe, signed } from '../../engine/index.ts'
import type { Color, Famille, MissionCard } from '../../engine/index.ts'

/** Classe de style de chaque couleur de carte : le jaune est la couleur de base. */
export const CLASSE_FAMILLE: Record<Famille, string> = {
  jaune: '',
  rose: 'extra',
  bleu: 'ciel',
  blanc: 'blanche',
}

interface Props {
  card: MissionCard
  /** Points marqués par le joueur pour cette carte, si connus. */
  points?: number
  detail?: string
  /** La carte modifie le barème : afficher son effet, pas un total à ajouter. */
  structural?: boolean
  /** Couleur tirée pour cette carte, si elle en dépend. */
  color?: Color
  /** Axe tiré pour cette carte, si elle en dépend. */
  axis?: 'col' | 'row'
  /** Seuil retenu pour cette carte, si elle en demande un. */
  seuil?: number
  /** Version compacte pour le panneau latéral. */
  compact?: boolean
  selected?: boolean
  onClick?: () => void
}

/**
 * Une carte mission, dans l'esprit des cartes de la boîte : pastille de valeur
 * cerclée de vert sur fond jaune, puis le texte de la mission.
 */
export function MissionCardView({
  card,
  points,
  detail,
  structural,
  color,
  axis,
  seuil,
  compact,
  selected,
  onClick,
}: Props) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      className={`mission-card ${CLASSE_FAMILLE[familleDe(card)]} ${compact ? 'compact' : ''} ${
        selected ? 'selected' : ''
      }`}
      onClick={onClick}
      type={onClick ? 'button' : undefined}
    >
      <span className="mission-badge">{card.badge}</span>
      <span className="mission-text">{cardText(card, color, axis, seuil)}</span>
      {points !== undefined && (
        <span
          className={`mission-score ${
            structural || points > 0 ? 'pos' : points < 0 ? 'neg' : ''
          }`}
        >
          {!structural && (points !== 0 ? signed(points) : '0')}
          {detail && <em>{detail}</em>}
        </span>
      )}
    </Tag>
  )
}
