/**
 * Les 12 cartes missions de CAMINO (Cartes_CAMINO_OK.pdf).
 *
 * Une seule carte est tirée pour la table : toutes et tous jouent la même
 * mission. C'est ce qu'implique la carte « plus grand chemin violet », dont la
 * clause « si égalité, +5 points par joueur » n'a de sens que si plusieurs
 * joueurs visent le même objectif.
 *
 * Chaque carte est une fonction pure évaluée sur le plateau final.
 */
import { gridEffects, quadGrid, quadIndicesOf } from './board.ts'
import { borderNeighbours, computeZones, scoreSign } from './scoring.ts'
import type { Board, BoardColor, Color, Ruleset, ScoreBreakdown, Side, Zone } from './types.ts'
import { BLACK, PATH_COLORS } from './types.ts'
import { COLOR_NAMES } from './scoring.ts'

export interface CardTableEntry {
  playerId: number
  zones: Zone[]
}

export interface CardContext {
  playerId: number
  board: Board
  /** Décompte de base (zones + points), avant carte. */
  breakdown: ScoreBreakdown
  ruleset: Ruleset
  /** Les zones de tous les joueurs — pour les cartes comparatives. */
  table: CardTableEntry[]
  /** Couleur tirée pour cette carte, quand elle en dépend (`colorized`). */
  color?: Color
  /** Axe tiré pour cette carte, quand elle en dépend (`randomAxis`). */
  axis?: 'col' | 'row'
  /** Couleur du contour du plateau de ce joueur. */
  boardColor?: BoardColor
  /** Seuil choisi pour cette carte, quand elle en demande un (`seuils`). */
  seuil?: number
}

/**
 * Ce qu'une carte montre sur le plateau, pour qu'on voie d'où viennent ses
 * points : le morceau de bord touché par un quart de la bonne couleur, ou un
 * carré. `points` se pose sur un seul repère par gain — une tuile assortie
 * peut toucher deux bords, elle ne rapporte qu'une fois.
 */
export type Repere =
  /** Un morceau de bord : les quarts d'une même tuile qui touchent ce côté. */
  | { genre: 'bord'; quarts: number[]; cote: Side; points?: number }
  | { genre: 'carre'; quarts: number[]; points: number }

export interface CardResult {
  points: number
  /** Explication courte affichée au joueur. */
  detail: string
  /**
   * La carte ne s'ajoute pas au décompte : elle en modifie la règle, et son
   * effet est déjà compris dans le score (voir `effectiveRuleset`).
   */
  structural?: boolean
}

export interface MissionCard {
  id: string
  /**
   * Texte exact de la carte. `{couleur}` est remplacé par la couleur tirée en
   * début de partie pour les cartes `colorized`.
   */
  text: string
  /** Valeur affichée dans la pastille de la carte. */
  badge: string
  /** Nom court pour les listes et les statistiques. */
  name: string
  /**
   * Espérance de points sur un plateau ENCORE EN COURS — pour les bots.
   *
   * `evaluate` répond « accompli ou non » ; sur une carte tout-ou-rien, un bot
   * qui ne regarde que ça ne voit aucune pente à remonter et ne joue jamais la
   * mission. `outlook` donne cette pente : ce que la carte rapportera
   * probablement si l'on continue ainsi. Elle n'entre JAMAIS dans le score.
   */
  outlook?(ctx: CardContext): number
  /** La couleur visée est tirée au hasard au début de chaque partie. */
  colorized?: boolean
  /** L'axe visé (colonne ou ligne) est tiré au hasard au début de chaque partie. */
  randomAxis?: boolean
  /** Carte d'extension (affichée dans une autre couleur que celles de la boîte). */
  extra?: boolean
  /** Troisième série, en bleu ciel. */
  ciel?: boolean
  /** Dév v2 : numéro de la carte dans la liste (« 01 » à « 18 »). */
  numero?: string
  /** Dév v2 : le nom seul, sans numéro ni valeur. */
  nomCourt?: string
  /**
   * Dév v2 : couleur de la carte. Deux missions de même couleur ne se jouent
   * pas ensemble ; une blanche se joue avec toutes, blanche comprise.
   */
  famille?: Famille
  /**
   * Sa couleur secrète est tirée pour CHAQUE joueur, comme la variante du
   * même nom : ce n'est pas une couleur de table.
   */
  colorParJoueur?: boolean
  /**
   * Seuils proposés au choix à la mise en place ; `{seuil}` est remplacé par
   * celui qui a été retenu. Le premier est la valeur par défaut.
   */
  seuils?: number[]
  /**
   * Carte à mort subite : elle n'ajoute pas de points, elle met fin à la
   * partie dès qu'un joueur remplit sa condition. `atteint` dit si c'est fait
   * — c'est la partie, pas le décompte, qui s'en sert.
   */
  sudden?: boolean
  atteint?(ctx: CardContext): boolean
  /** Carte de Dév v2 : identifiant de la carte de la boîte dont elle dérive. */
  base?: string
  evaluate(ctx: CardContext): CardResult
  /** Où la carte marque, à dessiner sur le plateau. */
  reperes?(ctx: CardContext): Repere[]
}

/** Seuil retenu pour une carte qui en demande un. */
export function cardSeuil(card: MissionCard, seuil?: number): number {
  const proposes = card.seuils ?? []
  if (seuil && proposes.includes(seuil)) return seuil
  return proposes[0] ?? 0
}

/** Texte d'une carte, couleur, axe et seuil compris. */
export function cardText(
  card: MissionCard,
  color?: Color,
  axis?: 'col' | 'row',
  seuil?: number,
): string {
  let text = card.text
  if (card.colorized) {
    const nom = color ? COLOR_NAMES[color].toLowerCase() : 'de la couleur tirée'
    text = text.replace('{couleur}', nom)
  }
  if (card.randomAxis) {
    text = text.replace('{axe}', axis === 'row' ? 'ligne' : 'colonne')
  }
  if (card.seuils) text = text.replace('{seuil}', String(cardSeuil(card, seuil)))
  return text
}

/** Chemins qui marquent : zones de couleur d'au moins `minSpan` tuiles. */
function paths(ctx: CardContext): Zone[] {
  return ctx.breakdown.zones.filter((z) => z.scoring)
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n > 1 ? many : one}`
}

/**
 * Part des couleurs déjà « en route » vers un chemin qui marque : celles qui
 * marquent comptent pour une, celles à une tuile du compte pour une demie.
 */
function couvertureCouleurs(ctx: CardContext, cible: number): number {
  let n = 0
  for (const c of PATH_COLORS) {
    const zones = ctx.breakdown.zones.filter((z) => z.color === c)
    if (zones.some((z) => z.scoring)) n += 1
    else if (zones.some((z) => z.span >= ctx.ruleset.minSpan - 1)) n += 0.5
  }
  return Math.min(1, n / cible)
}

/** Nombre de zones noires d'un plateau. */
function blackZones(zones: Zone[]): number {
  return zones.filter((z) => z.color === BLACK).length
}

/** Quarts du pourtour du plateau (la couronne extérieure de la grille). */
function edgeQuads(boardSize: number): Set<number> {
  const qs = boardSize * 2
  const out = new Set<number>()
  for (let i = 0; i < qs; i++) {
    out.add(i)
    out.add(qs * (qs - 1) + i)
    out.add(i * qs)
    out.add(i * qs + qs - 1)
  }
  return out
}

// ---------------------------------------------------------------------------

/**
 * Zones de couleur dont la forme est exactement un carré de 2 x 2 quarts.
 *
 * « Faire un carré », c'est le COMPOSER avec des quarts de couleur. Deux
 * exclusions, donc, et la première n'allait pas de soi :
 *
 *  - un quart NOIR sur la tuile ne compose rien, même si une teinture lui a
 *    donné une couleur en cours de partie. Sans cette garde, un carré de
 *    tuiles noires teinté rapportait les points alors qu'il reste noir à
 *    l'œil — ça arrivait dans une partie sur huit avec la variante ;
 *  - une couleur interdite non plus : elle s'affiche comme le noir, elle
 *    coûte comme le noir, elle ne doit pas rapporter comme une couleur.
 */
function squareZones(ctx: CardContext): Zone[] {
  const qs = ctx.board.size * 2
  // Sans effets de variantes : les couleurs telles qu'elles sont IMPRIMÉES.
  const brut = quadGrid(ctx.board, undefined)
  const interdites = ctx.breakdown.forbidden ?? []
  return ctx.breakdown.zones.filter((z) => {
    if (z.color === BLACK || interdites.includes(z.color)) return false
    if (z.cells.length !== 4) return false
    if (z.cells.some((c) => brut.cells[c] === BLACK)) return false
    const rows = z.cells.map((c) => Math.floor(c / qs))
    const cols = z.cells.map((c) => c % qs)
    const carre =
      Math.max(...rows) - Math.min(...rows) === 1 && Math.max(...cols) - Math.min(...cols) === 1
    // « au moins 2 tuiles » : un carré aligné sur une seule tuile ne compte pas.
    return carre && z.span >= 2
  })
}

/**
 * Bord de Couleur Identique : pour chaque tuile qui touche un bord de sa
 * couleur, les morceaux de bord concernés (quart et côté). Le décompte et
 * les repères dessinés sur le plateau passent tous deux par ici : ils ne
 * peuvent pas se contredire.
 *
 * De quelle couleur est le bord qu'un quart touche ? Si le plateau porte une
 * bordure — colorée, à quatre couleurs ou multicolore — c'est elle qui
 * décide, côté par côté. Sinon c'est le cadre imprimé, à la couleur du joueur.
 */
function bordsAssortis(ctx: CardContext, exclues: Color[] = []): { quart: number; cote: Side }[][] {
  const w = ctx.board.size
  const h = ctx.board.cells.length / w
  const grille = quadGrid(ctx.board, gridEffects(ctx.ruleset))
  const defaut = ctx.boardColor as Color | undefined
  const multi = ctx.board.borders?.kind === 'multi'
  const coteDe = (id: number): number => (multi ? Math.floor((-id - 1) / 100) : -id - 1)
  const tuiles: { quart: number; cote: Side }[][] = []
  for (let i = 0; i < ctx.board.cells.length; i++) {
    if (!ctx.board.cells[i]) continue
    const col = i % w
    const ligne = Math.floor(i / w)
    // quarts : 0 haut-gauche, 1 haut-droite, 2 bas-droite, 3 bas-gauche
    const candidats: [number, Side][] = []
    if (ligne === 0) candidats.push([0, 0], [1, 0])
    if (col === w - 1) candidats.push([1, 1], [2, 1])
    if (ligne === h - 1) candidats.push([3, 2], [2, 2])
    if (col === 0) candidats.push([0, 3], [3, 3])
    if (!candidats.length) continue
    const quarts = quadIndicesOf(w, i)
    const segments: { quart: number; cote: Side }[] = []
    for (const [k, cote] of candidats) {
      const quart = quarts[k]
      const couleur = grille.cells[quart]
      if (!couleur || exclues.includes(couleur as Color)) continue
      const bords = borderNeighbours(ctx.board, quart)
      const duBord = bords.length ? bords.find((b) => coteDe(b.id) === cote)?.color : defaut
      if (duBord && duBord === couleur) segments.push({ quart, cote })
    }
    if (segments.length) tuiles.push(segments)
  }
  return tuiles
}

/**
 * Repères de Bord de Couleur Identique : un morceau par côté touché, qui
 * réunit les quarts d'une même tuile ; « +2 » sur le premier morceau de
 * chaque tuile — une tuile ne compte qu'une fois.
 */
function reperesBords(tuiles: { quart: number; cote: Side }[][]): Repere[] {
  return tuiles.flatMap((segments) => {
    const cotes = [...new Set(segments.map((s) => s.cote))]
    return cotes.map((cote, j) => ({
      genre: 'bord' as const,
      quarts: segments.filter((s) => s.cote === cote).map((s) => s.quart),
      cote,
      ...(j === 0 ? { points: 2 } : {}),
    }))
  })
}

/** Les 4 quarts du centre du plateau. */
function centreQuads(boardSize: number): number[] {
  const qs = boardSize * 2
  const a = qs / 2 - 1
  const b = qs / 2
  return [a * qs + a, a * qs + b, b * qs + a, b * qs + b]
}

/** Bords touchés par une zone. */
function edges(zone: Zone, boardSize: number) {
  const qs = boardSize * 2
  let top = false
  let bottom = false
  let left = false
  let right = false
  for (const c of zone.cells) {
    const r = Math.floor(c / qs)
    const col = c % qs
    if (r === 0) top = true
    if (r === qs - 1) bottom = true
    if (col === 0) left = true
    if (col === qs - 1) right = true
  }
  return { top, bottom, left, right }
}

/** Les 4 quarts situés dans les angles du plateau. */
function cornerQuads(boardSize: number): number[] {
  const qs = boardSize * 2
  return [0, qs - 1, qs * (qs - 1), qs * qs - 1]
}

/**
 * Une zone « enferme » quelque chose si, en la retirant du plateau, il reste un
 * groupe de quarts qui ne touche aucun bord — donc entouré uniquement par elle.
 */
function enclosesSomething(zone: Zone, board: Board): boolean {
  const grid = quadGrid(board)
  const qs = grid.size
  const inZone = new Set(zone.cells)
  const seen = new Uint8Array(qs * qs)
  for (let start = 0; start < qs * qs; start++) {
    if (seen[start] || inZone.has(start)) continue
    // Parcours du groupe contigu hors de la zone.
    const stack = [start]
    seen[start] = 1
    let touchesEdge = false
    let complete = true
    while (stack.length) {
      const cur = stack.pop() as number
      const r = Math.floor(cur / qs)
      const c = cur % qs
      if (grid.cells[cur] === null) complete = false
      if (r === 0 || c === 0 || r === qs - 1 || c === qs - 1) touchesEdge = true
      for (const n of [
        r > 0 ? cur - qs : -1,
        r < qs - 1 ? cur + qs : -1,
        c > 0 ? cur - 1 : -1,
        c < qs - 1 ? cur + 1 : -1,
      ]) {
        if (n >= 0 && !seen[n] && !inZone.has(n)) {
          seen[n] = 1
          stack.push(n)
        }
      }
    }
    if (!touchesEdge && complete) return true
  }
  return false
}

// ---------------------------------------------------------------------------

/** Le catalogue complet, cartes retirées comprises : sert à relire une archive. */
export const TOUTES_LES_CARTES: MissionCard[] = [
  {
    id: 'exact-4',
    name: 'Chemins de 4 Tuiles',
    badge: '+5',
    text: '+5 points pour chaque chemin composé d’exactement 4 tuiles.',
    evaluate(ctx) {
      const n = paths(ctx).filter((z) => z.span === 4).length
      return { points: n * 5, detail: plural(n, 'chemin') + ' de 4 tuiles' }
    },
  },
  {
    id: 'exact-5',
    name: 'Chemin de 5 Tuiles',
    badge: '+8',
    text: '+8 points pour chaque chemin composé d’exactement 5 tuiles.',
    evaluate(ctx) {
      const n = paths(ctx).filter((z) => z.span === 5).length
      return { points: n * 8, detail: plural(n, 'chemin') + ' de 5 tuiles' }
    },
  },
  {
    id: 'long-6',
    name: 'Chemin de 6+ Tuiles',
    badge: '+10',
    text: '+10 points pour chaque chemin composé d’au moins 6 tuiles.',
    evaluate(ctx) {
      const n = paths(ctx).filter((z) => z.span >= 6).length
      return { points: n * 10, detail: plural(n, 'chemin') + ' de 6 tuiles ou plus' }
    },
  },
  {
    id: 'black-positive',
    name: 'Zones Noires Positives',
    badge: '+2',
    text: 'Les zones noires deviennent positives. +2 points pour chaque zone noire !',
    evaluate(ctx) {
      // Cette carte ne s'ajoute pas au total : elle inverse la valeur des zones
      // noires, déjà appliquée par `effectiveRuleset` partout — plateau,
      // pastilles de points, score en direct et décompte final.
      const z = ctx.breakdown.blackZones
      return {
        points: 0,
        structural: true,
        detail: z
          ? `${plural(z, 'zone noire', 'zones noires')} à +2 : ${z * 2} pts déjà comptés`
          : 'aucune zone noire pour l’instant',
      }
    },
  },
  {
    id: 'six-colors',
    name: 'Six couleurs',
    badge: '+18',
    text: '+18 points si vous marquez des points dans les 6 couleurs.',
    outlook: (ctx) => 18 * couvertureCouleurs(ctx, 6),
    evaluate(ctx) {
      const colors = new Set(paths(ctx).map((z) => z.color)).size
      return {
        points: colors >= 6 ? 18 : 0,
        detail: `${colors} couleur${colors > 1 ? 's' : ''} qui marquent`,
      }
    },
  },
  {
    id: 'five-colors',
    name: 'Cinq Couleurs',
    badge: '+12',
    text: '+12 points si vous marquez des points dans 5 couleurs.',
    outlook: (ctx) => 12 * couvertureCouleurs(ctx, 5),
    evaluate(ctx) {
      const colors = new Set(paths(ctx).map((z) => z.color)).size
      return {
        points: colors >= 5 ? 12 : 0,
        detail: `${colors} couleur${colors > 1 ? 's' : ''} qui marquent`,
      }
    },
  },
  {
    id: 'squares',
    name: 'Les Carrés',
    badge: '+6',
    text: '+6 points par carré composé d’au moins 2 tuiles.',
    evaluate(ctx) {
      const n = squareZones(ctx).length
      return { points: n * 6, detail: plural(n, 'carré') }
    },
    reperes: (ctx) => squareZones(ctx).map((z) => ({ genre: 'carre' as const, quarts: z.cells, points: 6 })),
  },
  {
    id: 'purple-longest',
    name: 'Plus Grand Chemin',
    badge: '+10',
    colorized: true,
    text: '+10 points pour le plus grand chemin {couleur}. Si égalité, +5 points par joueur.',
    outlook(ctx) {
      const cible = ctx.color ?? 'P'
      const mien = Math.max(
        0,
        ...ctx.breakdown.zones.filter((z) => z.color === cible).map((z) => z.span),
      )
      const meilleur = Math.max(
        1,
        ...ctx.table.flatMap((t) => t.zones.filter((z) => z.color === cible).map((z) => z.span)),
      )
      return 10 * Math.min(1, mien / meilleur)
    },
    evaluate(ctx) {
      const cible = ctx.color ?? 'P'
      const nom = COLOR_NAMES[cible].toLowerCase()
      const bestOf = (zones: Zone[]) =>
        zones
          .filter((z) => z.color === cible && z.span >= ctx.ruleset.minSpan)
          .reduce((m, z) => Math.max(m, z.span), 0)
      const mine = bestOf(ctx.breakdown.zones)
      if (mine === 0) return { points: 0, detail: `aucun chemin ${nom}` }
      const all = ctx.table.map((t) => bestOf(t.zones))
      const best = Math.max(...all)
      if (mine < best) return { points: 0, detail: `${nom} de ${mine} tuiles, battu par ${best}` }
      const exaequo = all.filter((v) => v === best).length
      return {
        points: exaequo > 1 ? 5 : 10,
        detail:
          exaequo > 1
            ? `à égalité (${best} tuiles) avec ${exaequo - 1} autre${exaequo > 2 ? 's' : ''}`
            : `plus grand ${nom} (${best} tuiles)`,
      }
    },
  },
  {
    id: 'orange-paths',
    name: 'Chemins de cette Couleur',
    badge: '+8',
    colorized: true,
    text: '+8 points pour chaque chemin {couleur}.',
    evaluate(ctx) {
      const cible = ctx.color ?? 'O'
      const nom = COLOR_NAMES[cible].toLowerCase()
      const n = paths(ctx).filter((z) => z.color === cible).length
      return { points: n * 8, detail: plural(n, `chemin ${nom}`) }
    },
  },
  {
    id: 'crossing',
    name: 'Bords opposés',
    badge: '+12',
    text: '+12 points pour chaque chemin qui relie 2 bords opposés.',
    evaluate(ctx) {
      const n = paths(ctx).filter((z) => {
        const e = edges(z, ctx.board.size)
        return (e.top && e.bottom) || (e.left && e.right)
      }).length
      return { points: n * 12, detail: plural(n, 'traversée') }
    },
  },
  {
    id: 'corners',
    name: 'Par les angles',
    badge: '+6',
    text: '+6 points pour chaque chemin qui part ou passe par un angle.',
    evaluate(ctx) {
      const corners = cornerQuads(ctx.board.size)
      const n = paths(ctx).filter((z) => corners.some((c) => z.cells.includes(c))).length
      return { points: n * 6, detail: plural(n, 'chemin') + ' par un angle' }
    },
  },
  {
    id: 'enclose',
    name: 'Enfermement',
    badge: '+10',
    text: '+10 points pour chaque chemin qui enferme une couleur ou du noir. Sans l’aide des bords.',
    evaluate(ctx) {
      const n = paths(ctx).filter((z) => enclosesSomething(z, ctx.board)).length
      return { points: n * 10, detail: plural(n, 'chemin') + ' qui enferme' }
    },
  },
  // ------------------------------------------------------- cartes d'extension
  {
    id: 'immaculate',
    name: 'Plateau immaculé',
    badge: '+12',
    extra: true,
    text: '+12 points si votre plateau ne compte aucune zone noire.',
    evaluate(ctx) {
      const n = ctx.breakdown.blackZones
      return n === 0
        ? { points: 12, detail: 'aucune zone noire' }
        : { points: 0, detail: plural(n, 'zone noire', 'zones noires') }
    },
  },
  {
    id: 'longest-table',
    name: 'Le plus long chemin',
    badge: '+10',
    extra: true,
    text:
      '+10 points pour le plus long chemin de la table, toutes couleurs confondues. Si égalité, +5 points par joueur.',
    evaluate(ctx) {
      const bestOf = (zones: Zone[]) =>
        zones
          .filter((z) => z.color !== BLACK && z.span >= ctx.ruleset.minSpan)
          .reduce((m, z) => Math.max(m, z.span), 0)
      const mine = bestOf(ctx.breakdown.zones)
      if (mine === 0) return { points: 0, detail: 'aucun chemin qui marque' }
      const all = ctx.table.map((t) => bestOf(t.zones))
      const best = Math.max(...all)
      if (mine < best) return { points: 0, detail: `${mine} tuiles, battu par ${best}` }
      const exaequo = all.filter((v) => v === best).length
      return {
        points: exaequo > 1 ? 5 : 10,
        detail:
          exaequo > 1
            ? `à égalité (${best} tuiles) avec ${exaequo - 1} autre${exaequo > 2 ? 's' : ''}`
            : `plus long chemin de la table (${best} tuiles)`,
      }
    },
  },
  {
    id: 'specialist',
    name: '2 Chemins d’une même Couleur',
    badge: '+12',
    extra: true,
    text: '+12 points si une même couleur vous donne 3 chemins qui marquent ou plus.',
    outlook(ctx) {
      // Un chemin presque assez long compte pour moitié : c'est lui qu'il faut
      // pousser, et le bot doit le voir venir.
      const parCouleur = new Map<Color, number>()
      for (const z of ctx.breakdown.zones) {
        if (z.color === BLACK) continue
        const poids = z.scoring ? 1 : z.span >= ctx.ruleset.minSpan - 1 ? 0.5 : 0
        if (poids) parCouleur.set(z.color, (parCouleur.get(z.color) ?? 0) + poids)
      }
      return 12 * Math.min(1, Math.max(0, ...parCouleur.values()) / 3)
    },
    evaluate(ctx) {
      const parCouleur = new Map<Color, number>()
      for (const z of paths(ctx)) parCouleur.set(z.color, (parCouleur.get(z.color) ?? 0) + 1)
      const best = Math.max(0, ...parCouleur.values())
      return best >= 3
        ? { points: 12, detail: `${best} chemins d’une même couleur` }
        : { points: 0, detail: `${best} chemin${best > 1 ? 's' : ''} au mieux dans une couleur` }
    },
  },
  {
    id: 'symmetry',
    name: '2 Chemins de même longueur',
    badge: '+10',
    extra: true,
    text: '+10 points si vos deux plus longs chemins font exactement la même longueur.',
    outlook(ctx) {
      const spans = paths(ctx)
        .map((z) => z.span)
        .sort((a, b) => b - a)
      if (spans.length < 2) return 0
      return 10 * Math.max(0, 1 - (spans[0] - spans[1]) / 3)
    },
    evaluate(ctx) {
      const spans = paths(ctx)
        .map((z) => z.span)
        .sort((a, b) => b - a)
      if (spans.length < 2) return { points: 0, detail: 'moins de deux chemins qui marquent' }
      return spans[0] === spans[1]
        ? { points: 10, detail: `deux chemins de ${spans[0]} tuiles` }
        : { points: 0, detail: `${spans[0]} et ${spans[1]} tuiles` }
    },
  },
  {
    id: 'heart',
    name: 'Cœur du plateau',
    badge: '+6',
    extra: true,
    text: '+6 points pour chaque chemin qui marque et occupe le centre du plateau.',
    evaluate(ctx) {
      const centre = centreQuads(ctx.board.size)
      const n = paths(ctx).filter((z) => centre.some((c) => z.cells.includes(c))).length
      return { points: n * 6, detail: plural(n, 'chemin') + ' par le centre' }
    },
  },
  {
    id: 'four-corners',
    name: 'Les quatre angles',
    badge: '+12',
    extra: true,
    text: '+12 points si les 4 angles du plateau appartiennent à des chemins qui marquent.',
    evaluate(ctx) {
      const corners = cornerQuads(ctx.board.size)
      const pris = corners.filter((c) => paths(ctx).some((z) => z.cells.includes(c))).length
      return pris === 4
        ? { points: 12, detail: 'les 4 angles marquent' }
        : { points: 0, detail: `${pris} angle${pris > 1 ? 's' : ''} sur 4` }
    },
  },
  {
    id: 'thrifty',
    name: 'Le Moins de Zones Noires',
    badge: '+10',
    extra: true,
    text: '+10 points si vous avez le moins de zones noires de la table. Si égalité, +5 points par joueur.',
    outlook(ctx) {
      const mine = blackZones(ctx.breakdown.zones)
      const best = Math.min(...ctx.table.map((t) => blackZones(t.zones)))
      return 10 * Math.max(0, 1 - Math.max(0, mine - best) / 2)
    },
    evaluate(ctx) {
      const mine = blackZones(ctx.breakdown.zones)
      const all = ctx.table.map((t) => blackZones(t.zones))
      const best = Math.min(...all)
      if (mine > best) return { points: 0, detail: `${mine} zones noires, le meilleur en a ${best}` }
      const exaequo = all.filter((v) => v === best).length
      return {
        points: exaequo > 1 ? 5 : 10,
        detail:
          exaequo > 1
            ? `à égalité (${best}) avec ${exaequo - 1} autre${exaequo > 2 ? 's' : ''}`
            : `le moins de zones noires (${best})`,
      }
    },
  },
  {
    id: 'clean-edge',
    name: 'Zones Noires Intérieures',
    badge: '+6',
    extra: true,
    text: '+6 points si aucune de vos zones noires ne touche le bord du plateau.',
    outlook(ctx) {
      const bord = edgeQuads(ctx.board.size)
      const sales = ctx.breakdown.zones.filter(
        (z) => z.color === BLACK && z.cells.some((c) => bord.has(c)),
      ).length
      return 6 * Math.max(0, 1 - sales)
    },
    evaluate(ctx) {
      const bord = edgeQuads(ctx.board.size)
      const sales = ctx.breakdown.zones.filter(
        (z) => z.color === BLACK && z.cells.some((c) => bord.has(c)),
      ).length
      if (sales > 0) {
        return { points: 0, detail: `${plural(sales, 'zone noire', 'zones noires')} sur le bord` }
      }
      const noires = blackZones(ctx.breakdown.zones)
      return {
        points: 6,
        // Un plateau sans noir remplit la condition sans avoir rien à éviter :
        // c'est le cas le plus propre qui soit, on ne va pas le lui reprocher.
        detail: noires ? `${plural(noires, 'zone noire', 'zones noires')} loin du bord` : 'aucune zone noire',
      }
    },
  },
  {
    id: 'missing-color',
    name: 'Le vide',
    badge: '+15',
    extra: true,
    text: '+15 points si une des six couleurs est totalement absente de votre plateau.',
    outlook(ctx) {
      // La couleur la plus rare est celle qu'on peut encore tenir dehors :
      // moins on en a posé, plus la mission reste jouable.
      const compte = new Map<Color, number>()
      for (const c of PATH_COLORS) compte.set(c, 0)
      for (const q of quadGrid(ctx.board).cells) {
        if (q && compte.has(q as Color)) compte.set(q as Color, (compte.get(q as Color) as number) + 1)
      }
      const rare = Math.min(...compte.values())
      return 15 * Math.max(0, 1 - rare / 3)
    },
    evaluate(ctx) {
      // Sur les quarts posés, et rien d'autre : un carré arc-en-ciel est un
      // joker, pas une couleur — il ne « remplit » aucune des six.
      const vus = new Set(quadGrid(ctx.board).cells.filter((c): c is Color => c !== null))
      const absentes = PATH_COLORS.filter((c) => !vus.has(c))
      return absentes.length
        ? {
            points: 15,
            detail: `${absentes.map((c) => COLOR_NAMES[c].toLowerCase()).join(', ')} absent${
              absentes.length > 1 ? 'es' : 'e'
            }`,
          }
        : { points: 0, detail: 'les 6 couleurs sont là' }
    },
  },
  {
    id: 'mapper',
    name: 'Cartographe',
    badge: '+8',
    extra: true,
    randomAxis: true,
    text: '+8 points si chaque {axe} du plateau contient au moins 4 quarts appartenant à des chemins qui marquent.',
    evaluate(ctx) {
      const n = ctx.board.size
      const qs = n * 2
      const axis = ctx.axis ?? 'col'
      const parLigne = new Array(n).fill(0)
      for (const z of ctx.breakdown.zones) {
        if (!z.scoring) continue
        for (const c of z.cells) {
          parLigne[axis === 'row' ? Math.floor(Math.floor(c / qs) / 2) : Math.floor((c % qs) / 2)]++
        }
      }
      const pleines = parLigne.filter((x) => x >= 4).length
      const nom = axis === 'row' ? 'ligne' : 'colonne'
      return pleines >= n
        ? { points: 8, detail: `les ${n} ${nom}s marquent` }
        : { points: 0, detail: `${pleines} ${nom}${pleines > 1 ? 's' : ''} sur ${n}` }
    },
  },
  {
    id: 'four-sides',
    name: 'Les 4 bords',
    badge: '+8',
    extra: true,
    text: '+8 points si chaque bord du plateau est touché par un chemin qui marque.',
    evaluate(ctx) {
      const qs = ctx.board.size * 2
      const touches = new Set<number>()
      for (const z of ctx.breakdown.zones) {
        if (!z.scoring) continue
        for (const c of z.cells) {
          const r = Math.floor(c / qs)
          const col = c % qs
          if (r === 0) touches.add(0)
          if (col === qs - 1) touches.add(1)
          if (r === qs - 1) touches.add(2)
          if (col === 0) touches.add(3)
        }
      }
      return touches.size === 4
        ? { points: 8, detail: 'les 4 bords sont touchés' }
        : { points: 0, detail: `${touches.size} bord${touches.size > 1 ? 's' : ''} sur 4` }
    },
  },
  {
    id: 'black-belt',
    name: 'Ceinture noire',
    badge: '+12',
    extra: true,
    text: '+12 points si vous avez une seule zone noire — et qu’elle traverse au moins 4 tuiles.',
    evaluate(ctx) {
      const noires = ctx.breakdown.zones.filter((z) => z.color === BLACK)
      if (noires.length === 1 && noires[0].span >= 4) {
        return { points: 12, detail: `une seule zone noire, ${noires[0].span} tuiles` }
      }
      if (noires.length === 0) return { points: 0, detail: 'aucune zone noire' }
      if (noires.length > 1) {
        return { points: 0, detail: `${noires.length} zones noires au lieu d’une` }
      }
      return { points: 0, detail: `une zone noire de ${noires[0].span} tuile${noires[0].span > 1 ? 's' : ''} (minimum 4)` }
    },
  },

  // ------------------------------------------------------------- série ciel
  {
    id: 'matching-edge',
    name: 'Bord de Couleur Identique',
    badge: '+2',
    ciel: true,
    text:
      '+2 points par tuile qui touche le bord de votre plateau par un quart de la couleur de ' +
      'ce bord — une tuile d’angle ne compte qu’une fois.',
    evaluate(ctx) {
      // Une seule fois par tuile : un angle touche deux bords, tant pis.
      const n = bordsAssortis(ctx).length
      return { points: n * 2, detail: plural(n, 'tuile assortie', 'tuiles assorties') }
    },
    reperes: (ctx) => reperesBords(bordsAssortis(ctx)),
  },
  {
    id: 'sudden-death',
    name: 'Mort subite',
    badge: 'FIN',
    ciel: true,
    seuils: [7, 6, 8, 9],
    sudden: true,
    text:
      'Le premier joueur qui compose un chemin de {seuil} tuiles ou plus remporte ' +
      'immédiatement la partie, quel que soit le score.',
    atteint(ctx) {
      const seuil = cardSeuil(this as MissionCard, ctx.seuil)
      return ctx.breakdown.zones.some((z) => z.color !== BLACK && z.span >= seuil)
    },
    evaluate(ctx) {
      const seuil = cardSeuil(this as MissionCard, ctx.seuil)
      const meilleur = ctx.breakdown.zones
        .filter((z) => z.color !== BLACK)
        .reduce((m, z) => Math.max(m, z.span), 0)
      // Aucun point : c'est la partie qui s'arrête, pas le décompte qui bouge.
      return {
        points: 0,
        detail:
          meilleur >= seuil
            ? `chemin de ${meilleur} tuiles — mort subite`
            : `plus long chemin : ${meilleur}/${seuil}`,
      }
    },
    outlook(ctx) {
      // Une pente pour les bots : plus le plus long chemin approche du seuil,
      // plus il vaut la peine de le pousser. Gagner vaut cher, mettons 20.
      const seuil = cardSeuil(this as MissionCard, ctx.seuil)
      const meilleur = ctx.breakdown.zones
        .filter((z) => z.color !== BLACK)
        .reduce((m, z) => Math.max(m, z.span), 0)
      return 20 * Math.min(1, meilleur / seuil) ** 3
    },
  },
  {
    id: 'banned-color',
    name: 'Couleur Interdite',
    badge: '−2',
    ciel: true,
    colorized: true,
    text:
      '−2 points par zone {couleur} sur votre plateau, quelle que soit sa taille : cette ' +
      'couleur se comporte comme le noir pour tout le monde.',
    evaluate(ctx) {
      // L'effet passe par le décompte lui-même : la couleur est inscrite dans
      // les couleurs interdites de chaque joueur au début de la partie.
      const zones = ctx.breakdown.zones.filter((z) => z.color === ctx.color)
      return {
        points: 0,
        structural: true,
        detail: zones.length
          ? plural(zones.length, 'zone bannie', 'zones bannies') + ` (${zones.length * -2} pts)`
          : 'aucune zone de cette couleur',
      }
    },
  },
  {
    id: 'secret-color',
    name: 'Couleur Secrète',
    badge: '×2',
    ciel: true,
    colorParJoueur: true,
    text:
      'Chaque joueur reçoit une couleur secrète, différente pour chacun : son plus grand ' +
      'chemin de cette couleur compte double.',
    evaluate() {
      // Comme ci-dessus : le doublement est déjà dans le décompte.
      return {
        points: 0,
        structural: true,
        detail: 'plus grand chemin de votre couleur secrète doublé',
      }
    },
  },
]

/**
 * Cartes mises de côté : leur code reste ici — elles pourront revenir — mais
 * elles ne sont plus tirées, ni proposées, ni montrées dans le matériel.
 */
const RETIREES = new Set([
  // « Le Vide » : garder une des six couleurs entièrement hors de son plateau
  // est hors de portée — on subit le tirage, et 55 quarts de chaque couleur
  // circulent dans le sac.
  'missing-color',
  'immaculate',
  'longest-table',
  'heart',
  'four-corners',
  'mapper',
  'four-sides',
  'black-belt',
])
/**
 * Espérance totale des cartes d'un joueur — pour les bots uniquement.
 * Une carte sans `outlook` rend ce qu'elle vaut déjà : son barème est
 * linéaire, la pente y est naturelle.
 */
export function cardsOutlook(
  ctx: Omit<CardContext, 'color' | 'axis'>,
  cardIds: string[],
  colors?: Record<string, Color>,
  axes?: Record<string, 'col' | 'row'>,
): number {
  let total = 0
  for (const id of cardIds) {
    const card = cardById(id)
    if (!card) continue
    const plein = { ...ctx, color: colors?.[id], axis: axes?.[id] }
    total += card.outlook ? card.outlook(plein) : card.evaluate(plein).points
  }
  return total
}

/** Les cartes réellement en jeu. */
export const CARDS: MissionCard[] = TOUTES_LES_CARTES.filter((c) => !RETIREES.has(c.id))

// ---------------------------------------------------------------------------
// Dév v2 — le paquet issu de la liste de développement
// ---------------------------------------------------------------------------
//
// Ces cartes ne vivent PAS dans `TOUTES_LES_CARTES` : la mise en place d'une
// partie tire une couleur pour chaque carte de ce catalogue, dans l'ordre, à
// partir de la graine. Y ajouter des cartes décalerait tous les tirages — une
// même graine ne redonnerait plus la même partie. Le paquet v2 a donc sa
// propre liste et son propre tirage, qui n'existent que variante cochée.
//
// Ce qui change, d'après les décisions de la liste « Mécaniques » :
//  - Chemins de 4 / 5 / 6 Tuiles : +4 / +5 / +6, chemins d'exactement 4, 5, 6 ;
//  - Cinq Couleurs : exactement 5 couleurs, plus de cumul avec Six couleurs ;
//  - Plus Grand Chemin : +8, égalité +4 ;
//  - 2 Chemins d'une même Couleur : 2 chemins au lieu de 3, +10 ;
//  - Le Plus de Zones Noires : le bonus va à celui qui en a le PLUS ;
//  - Mort Subite : chemin de 9 tuiles, 10 au choix ;
//  - Couleur Interdite et Enfermement sont retirées ; Par les angles prend
//    la place de la mission 16 (réunion du 2 décembre 2026) ;
//  - les missions B, pensées pour le verso aux 4 bords de couleur, sont
//    retirées (5 décembre 2026).
//
// Chaque carte porte son nom complet de la liste : « Mission 01 — Chemins de
// 4 Tuiles (+4) ». La variante Couleur Interdite, elle, existe toujours : une
// couleur interdite ne compte pour aucune carte v2.

function carteDeBase(id: string): MissionCard {
  const c = TOUTES_LES_CARTES.find((x) => x.id === id)
  if (!c) throw new Error(`Carte de base inconnue : ${id}`)
  return c
}

/**
 * Couleurs des cartes missions. En Dév v2, elles regroupent les missions qui
 * se gênent : deux missions de même couleur ne se jouent pas ensemble. Le
 * blanc n'est pas une couleur : une mission blanche ne gêne aucune autre.
 * Hors Dév v2, une carte garde la couleur sous laquelle elle a été créée.
 */
export type Famille = 'jaune' | 'bleu' | 'rose' | 'blanc'

/*
 * Les pastilles sont des carrés emoji : dans un menu d'iPhone ou d'iPad,
 * c'est la seule couleur qui s'affiche à coup sûr. Il n'existe pas de carré
 * rose : le rose prend le carré violet, le plus proche.
 */
export const FAMILLES: Record<Famille, { nom: string; theme: string; pastille: string }> = {
  jaune: { nom: 'Jaune', theme: 'Chemins', pastille: '🟨' },
  bleu: { nom: 'Bleu', theme: 'Couleurs', pastille: '🟦' },
  rose: { nom: 'Rose', theme: 'Noir', pastille: '🟪' },
  blanc: { nom: 'Blanc', theme: 'Libres', pastille: '⬜' },
}

/**
 * Deux missions peuvent-elles se jouer ensemble ? Jamais deux fois la même,
 * et, en Dév v2, jamais deux de la même couleur — le blanc n'en est pas une.
 * Les cartes de la boîte n'ont pas de groupe : elles vont toutes ensemble.
 */
export function missionsCompatibles(a: MissionCard, b: MissionCard): boolean {
  if (a.id === b.id) return false
  if (!a.famille || !b.famille) return true
  return a.famille === 'blanc' || b.famille === 'blanc' || a.famille !== b.famille
}

/** Couleur d'une carte : celle de son groupe en Dév v2, sinon celle de sa série. */
export function familleDe(card: MissionCard): Famille {
  return card.famille ?? (card.ciel ? 'bleu' : card.extra ? 'rose' : 'jaune')
}

/**
 * Groupes de Dév v2, proposés après la réunion du 2 décembre 2026 et les
 * 153 paires simulées :
 *  - jaune, la forme des chemins : longueurs exactes, longueurs égales, Bords
 *    opposés (que les longueurs exactes éteignent) et Mort subite ;
 *  - bleu, les couleurs : compter les couleurs, en tirer une, la cacher ;
 *  - rose, le noir : le payer, le cantonner, le collectionner ;
 *  - blanc : aucun conflit de règle ni effet mesuré avec une autre carte.
 */
const FAMILLE_V2: Record<string, Famille> = {
  'exact-4': 'jaune', 'exact-5': 'jaune', 'long-6': 'jaune', symmetry: 'jaune', crossing: 'jaune', 'sudden-death': 'jaune',
  'five-colors': 'bleu', 'six-colors': 'bleu', 'purple-longest': 'bleu', 'orange-paths': 'bleu', specialist: 'bleu', 'secret-color': 'bleu',
  'black-positive': 'rose', 'clean-edge': 'rose', thrifty: 'rose',
  squares: 'blanc', 'matching-edge': 'blanc', corners: 'blanc',
}

/**
 * Nom complet d'une carte v2, comme dans la liste : son numéro, son nom, sa
 * valeur. Une valeur qui n'est pas un nombre de points (« FIN » de la Mort
 * subite) ne se met pas entre parenthèses.
 */
export function nomCompletV2(numero: string, nom: string, badge?: string): string {
  const valeur = badge && /^[+−×-]/.test(badge) ? ` (${badge})` : ''
  return `Mission ${numero} — ${nom}${valeur}`
}

/** Une carte v2 reprend une carte de la boîte, sous un autre nom ou un autre barème. */
function v2(
  id: string,
  numero: string,
  surcharge: Partial<MissionCard> & { name: string },
): MissionCard {
  const carte = { ...carteDeBase(id), ...surcharge, id: `v2-${id}`, base: id, famille: FAMILLE_V2[id] }
  return { ...carte, numero, nomCourt: surcharge.name, name: nomCompletV2(numero, surcharge.name, carte.badge) }
}

/** Couleurs qui marquent des points sur le plateau. */
function couleursQuiMarquent(ctx: CardContext): number {
  return new Set(paths(ctx).map((z) => z.color)).size
}

/** Couleurs interdites du joueur : elles ne forment pas de chemins (Dév v2). */
function interdites(ctx: CardContext): Color[] {
  return ctx.breakdown.forbidden ?? []
}

function cheminsExacts(ctx: CardContext, n: number): number {
  return paths(ctx).filter((z) => z.span === n).length
}

/** Le plus long chemin d'une couleur, couleur interdite exclue. */
function plusLongDeCouleur(zones: Zone[], couleur: Color, minSpan: number): number {
  return zones
    .filter((z) => z.color === couleur && z.span >= minSpan)
    .reduce((m, z) => Math.max(m, z.span), 0)
}

export const CARTES_V2: MissionCard[] = [
  v2('exact-4', '01', {
    name: 'Chemins de 4 Tuiles',
    badge: '+4',
    text: '+4 points pour chaque chemin composé d’exactement 4 tuiles.',
    evaluate(ctx) {
      const n = cheminsExacts(ctx, 4)
      return { points: n * 4, detail: plural(n, 'chemin') + ' de 4 tuiles' }
    },
  }),
  v2('exact-5', '02', {
    name: 'Chemin de 5 Tuiles',
    badge: '+5',
    text: '+5 points pour chaque chemin composé d’exactement 5 tuiles.',
    evaluate(ctx) {
      const n = cheminsExacts(ctx, 5)
      return { points: n * 5, detail: plural(n, 'chemin') + ' de 5 tuiles' }
    },
  }),
  v2('long-6', '03', {
    name: 'Chemin de 6 Tuiles',
    badge: '+6',
    text: '+6 points pour chaque chemin composé d’exactement 6 tuiles.',
    evaluate(ctx) {
      const n = cheminsExacts(ctx, 6)
      return { points: n * 6, detail: plural(n, 'chemin') + ' de 6 tuiles' }
    },
  }),
  v2('five-colors', '04', {
    name: 'Cinq Couleurs',
    text: '+12 points si vous marquez des points dans exactement 5 couleurs.',
    // Une sixième couleur qui marque coûte le bonus : le bot s'en garde.
    outlook: (ctx) => (couleursQuiMarquent(ctx) > 5 ? 0 : 12 * couvertureCouleurs(ctx, 5)),
    evaluate(ctx) {
      const n = couleursQuiMarquent(ctx)
      return {
        points: n === 5 ? 12 : 0,
        detail:
          n > 5
            ? `${n} couleurs qui marquent : il en faut exactement 5`
            : `${n} couleur${n > 1 ? 's' : ''} qui marquent`,
      }
    },
  }),
  v2('six-colors', '05', { name: 'Six couleurs' }),
  v2('black-positive', '06', { name: 'Zones Noires Positives' }),
  v2('clean-edge', '07', { name: 'Zones Noires Intérieures' }),
  v2('symmetry', '08', { name: '2 Chemins de même longueur' }),
  v2('purple-longest', '09', {
    name: 'Plus Grand Chemin',
    badge: '+8',
    text: '+8 points pour le plus grand chemin {couleur}. Si égalité, +4 points par joueur.',
    outlook(ctx) {
      return 0.8 * (carteDeBase('purple-longest').outlook?.(ctx) ?? 0)
    },
    evaluate(ctx) {
      const cible = ctx.color ?? 'P'
      const nom = COLOR_NAMES[cible].toLowerCase()
      if (interdites(ctx).includes(cible)) return { points: 0, detail: `${nom} : couleur interdite` }
      const mine = plusLongDeCouleur(ctx.breakdown.zones, cible, ctx.ruleset.minSpan)
      if (mine === 0) return { points: 0, detail: `aucun chemin ${nom}` }
      const all = ctx.table.map((t) => plusLongDeCouleur(t.zones, cible, ctx.ruleset.minSpan))
      const best = Math.max(...all)
      if (mine < best) return { points: 0, detail: `${nom} de ${mine} tuiles, battu par ${best}` }
      const exaequo = all.filter((v) => v === best).length
      return {
        points: exaequo > 1 ? 4 : 8,
        detail:
          exaequo > 1
            ? `à égalité (${best} tuiles) avec ${exaequo - 1} autre${exaequo > 2 ? 's' : ''}`
            : `plus grand ${nom} (${best} tuiles)`,
      }
    },
  }),
  v2('squares', '10', { name: 'Les Carrés' }),
  v2('orange-paths', '11', { name: 'Chemins de cette Couleur' }),
  v2('crossing', '12', { name: 'Bords opposés' }),
  v2('specialist', '13', {
    name: '2 Chemins d’une même Couleur',
    badge: '+10',
    text: '+10 points si une même couleur vous donne 2 chemins qui marquent ou plus.',
    outlook(ctx) {
      const parCouleur = new Map<Color, number>()
      for (const z of ctx.breakdown.zones) {
        if (z.color === BLACK) continue
        const poids = z.scoring ? 1 : z.span >= ctx.ruleset.minSpan - 1 ? 0.5 : 0
        if (poids) parCouleur.set(z.color, (parCouleur.get(z.color) ?? 0) + poids)
      }
      return 10 * Math.min(1, Math.max(0, ...parCouleur.values()) / 2)
    },
    evaluate(ctx) {
      const parCouleur = new Map<Color, number>()
      for (const z of paths(ctx)) parCouleur.set(z.color, (parCouleur.get(z.color) ?? 0) + 1)
      const best = Math.max(0, ...parCouleur.values())
      return best >= 2
        ? { points: 10, detail: `${best} chemins d’une même couleur` }
        : { points: 0, detail: best ? 'un seul chemin par couleur' : 'aucun chemin qui marque' }
    },
  }),
  v2('matching-edge', '14', {
    name: 'Bord de Couleur Identique',
    text: '+2 points par tuile qui touche au moins un bord de votre plateau avec une couleur identique.',
    // Une couleur interdite ne compte pour aucune carte.
    evaluate(ctx) {
      const n = bordsAssortis(ctx, interdites(ctx)).length
      return { points: n * 2, detail: plural(n, 'tuile assortie', 'tuiles assorties') }
    },
    reperes: (ctx) => reperesBords(bordsAssortis(ctx, interdites(ctx))),
  }),
  v2('secret-color', '15', {
    name: 'Couleur Secrète',
    text: 'Chaque joueur pioche une couleur secrète : son plus long chemin de cette couleur compte double.',
  }),
  // La Couleur Interdite sort du paquet : Par les angles reprend son numéro.
  v2('corners', '16', { name: 'Par les angles' }),
  v2('thrifty', '17', {
    name: 'Le Plus de Zones Noires',
    text: '+10 points si vous avez le plus de zones noires de la table. Si égalité, +5 points par joueur.',
    outlook(ctx) {
      const mine = blackZones(ctx.breakdown.zones)
      const best = Math.max(...ctx.table.map((t) => blackZones(t.zones)))
      return 10 * Math.max(0, 1 - Math.max(0, best - mine) / 2)
    },
    evaluate(ctx) {
      const mine = blackZones(ctx.breakdown.zones)
      const all = ctx.table.map((t) => blackZones(t.zones))
      const best = Math.max(...all)
      if (best === 0) return { points: 0, detail: 'aucune zone noire à la table' }
      if (mine < best) return { points: 0, detail: `${mine} zones noires, le plus en a ${best}` }
      const exaequo = all.filter((v) => v === best).length
      return {
        points: exaequo > 1 ? 5 : 10,
        detail:
          exaequo > 1
            ? `à égalité (${best}) avec ${exaequo - 1} autre${exaequo > 2 ? 's' : ''}`
            : `le plus de zones noires (${best})`,
      }
    },
  }),
  v2('sudden-death', '18', {
    name: 'Mort subite',
    seuils: [9, 10],
    atteint(ctx) {
      const seuil = cardSeuil(this as MissionCard, ctx.seuil)
      const exclues = interdites(ctx)
      return ctx.breakdown.zones.some(
        (z) => z.color !== BLACK && !exclues.includes(z.color) && z.span >= seuil,
      )
    },
  }),
]

/** Le paquet de cartes d'une partie : celui de la boîte, ou celui de Dév v2. */
export function paquetDeCartes(ruleset?: Ruleset): MissionCard[] {
  if (!ruleset?.variants?.devV2) return CARDS
  return CARTES_V2
}

/**
 * On cherche dans le catalogue complet : une partie archivée avec une carte
 * depuis retirée doit continuer de s'afficher correctement. Les cartes de
 * Dév v2 se trouvent aussi.
 */
export function cardById(id: string | undefined): MissionCard | undefined {
  if (!id) return undefined
  return TOUTES_LES_CARTES.find((c) => c.id === id) ?? CARTES_V2.find((c) => c.id === id)
}

/**
 * Barème réellement appliqué compte tenu de la carte de la table.
 *
 * La carte « Les zones noires deviennent positives » ne se contente pas
 * d'ajouter des points : elle change la valeur d'une zone noire. On la traduit
 * donc en barème, ce qui garantit que le plateau, les pastilles, le score en
 * direct, la courbe et le décompte final racontent tous la même chose.
 */
export function effectiveRuleset(ruleset: Ruleset, cardId?: string): Ruleset {
  // Dév v2 : le noir devient positif, mais la couleur interdite reste un
  // malus — elle « ne compte pour aucune autre carte ».
  if (cardId === 'v2-black-positive') {
    const malus = -Math.abs(ruleset.blackPenalty)
    return { ...ruleset, blackPenalty: Math.abs(ruleset.blackPenalty), forbiddenPenalty: malus }
  }
  if (cardId !== 'black-positive') return ruleset
  return { ...ruleset, blackPenalty: Math.abs(ruleset.blackPenalty) }
}

/** Cartes qui s'appliquent à un joueur donné (table ou perso). */
export function playerCardIds(
  state: {
    options: { useCards: boolean; personalCards?: boolean }
    cardId?: string
    cardIds?: string[]
    players: { id: number; cardId?: string }[]
  },
  playerId: number,
): string[] {
  if (state.options.personalCards) {
    const own = state.players.find((p) => p.id === playerId)?.cardId
    return own ? [own] : []
  }
  if (!state.options.useCards) return []
  if (state.cardIds?.length) return state.cardIds
  return state.cardId ? [state.cardId] : []
}

/** Barème en vigueur pour UN joueur, cartes structurelles comprises. */
export function rulesetForPlayer(
  state: {
    options: { ruleset: Ruleset; useCards: boolean; personalCards?: boolean }
    cardId?: string
    cardIds?: string[]
    players: { id: number; cardId?: string }[]
  },
  playerId: number,
): Ruleset {
  let r = state.options.ruleset
  for (const id of playerCardIds(state, playerId)) r = effectiveRuleset(r, id)
  return r
}

/** Barème en vigueur du point de vue général (cartes de la table). */
export function activeRuleset(state: {
  options: { ruleset: Ruleset; useCards: boolean; personalCards?: boolean }
  cardId?: string
  cardIds?: string[]
  players?: { id: number; cardId?: string }[]
}): Ruleset {
  if (state.options.personalCards) return state.options.ruleset
  if (!state.options.useCards) return state.options.ruleset
  let r = state.options.ruleset
  for (const id of state.cardIds?.length ? state.cardIds : state.cardId ? [state.cardId] : []) {
    r = effectiveRuleset(r, id)
  }
  return r
}

/** Applique une LISTE de cartes : les bonus se cumulent. */
export function applyCards(
  breakdown: ScoreBreakdown,
  ctx: Omit<CardContext, 'breakdown' | 'color' | 'axis'>,
  cardIds: string[],
  /** Couleurs tirées en début de partie pour les cartes qui en dépendent. */
  colors?: Record<string, Color>,
  /** Axes (colonne/ligne) tirés en début de partie, même principe. */
  axes?: Record<string, 'col' | 'row'>,
  /** Seuils choisis à la mise en place pour les cartes qui en demandent un. */
  seuils?: Record<string, number>,
): ScoreBreakdown {
  let out = breakdown
  let points = 0
  const labels: string[] = []
  let structural: boolean | undefined
  // Scoring inversé : une mission accomplie coûte ce qu'elle rapportait. Les
  // cartes structurelles n'ajoutent rien ici — leur effet passe par le barème,
  // qui est déjà retourné.
  const sign = scoreSign(ctx.ruleset)
  for (const id of cardIds) {
    const card = cardById(id)
    if (!card) continue
    const brut = card.evaluate({
      ...ctx,
      breakdown: out,
      color: colors?.[id],
      axis: axes?.[id],
      seuil: seuils?.[id],
    })
    const r = sign === 1 ? brut : { ...brut, points: -brut.points || 0 }
    points += r.points
    labels.push(cardIds.length > 1 ? `${card.name} : ${r.detail}` : r.detail)
    if (r.structural) structural = true
    out = { ...out, total: out.total + r.points }
  }
  return {
    ...out,
    cardPoints: points,
    cardLabel: labels.length ? labels.join(' · ') : undefined,
    cardStructural: structural,
  }
}

/** Décompte enrichi de la carte mission de la table. */
export function applyCard(
  breakdown: ScoreBreakdown,
  ctx: Omit<CardContext, 'breakdown'>,
  cardId?: string,
): ScoreBreakdown {
  const card = cardById(cardId)
  if (!card) return breakdown
  const brut = card.evaluate({ ...ctx, breakdown })
  const { detail, structural } = brut
  const points = scoreSign(ctx.ruleset) * brut.points || 0
  return {
    ...breakdown,
    cardPoints: points,
    cardLabel: detail,
    cardStructural: structural,
    total: breakdown.total + points,
  }
}

/** Zones de chaque joueur — contexte nécessaire aux cartes comparatives. */
export function cardTable(
  players: { id: number; board: Board }[],
  ruleset: Ruleset,
): CardTableEntry[] {
  return players.map((p) => ({ playerId: p.id, zones: computeZones(p.board, ruleset) }))
}
