/**
 * La page Missions : l'état des cartes missions, tel que la liste de
 * développement l'arrête.
 *
 * Le nom, la valeur et le texte de chaque carte ne sont PAS ici : la page
 * les lit dans le paquet Dév v2 du moteur (`CARTES_V2`), pour qu'ils restent
 * ceux que l'on joue. Ce fichier ne garde que ce que le moteur ignore : où
 * en est la décision, ce qui reste à trancher, la formulation proposée.
 */

export type Statut = 'valide' | 'en-cours'

export interface Fiche {
  statut: Statut
  /** Ce que vaut la carte, en clair. Par défaut : sa pastille. */
  points?: string
  /** Complète la pastille : « par chemin », « égalité +4 »… */
  unite?: string
  /** Ce qui reste à trancher, ou ce qui a été décidé autour du texte. */
  note?: string
  /** Formulation proposée, pas encore validée. */
  reformulation?: string
  /** Phrase à placer devant le texte de la carte (cartes du verso). */
  preambule?: string
}

/** Date de la dernière mise à jour de ces fiches. */
export const MISE_A_JOUR = '2026-12-03'

export const REGLE_COMMUNE =
  'Le noir ne compte jamais pour les missions, sauf si la carte le nomme. Ce n’est pas une couleur, et il ne forme pas de chemins.'

const VERSO = 'Utilisez le verso de votre plateau (4 bords de couleurs différentes).'

export const FICHES: Record<string, Fiche> = {
  'v2-exact-4': {
    statut: 'en-cours',
    unite: 'par chemin',
    note: 'La boîte donne +5. Valeur à trancher après les parties à une seule mission.',
  },
  'v2-exact-5': {
    statut: 'en-cours',
    unite: 'par chemin',
    note: 'La boîte donne +8. Valeur à trancher après les parties à une seule mission.',
  },
  'v2-long-6': {
    statut: 'en-cours',
    unite: 'par chemin',
    note: '« Exactement 6 » est validé. La boîte donne +10 pour au moins 6 tuiles. Valeur à trancher.',
  },
  'v2-five-colors': { statut: 'valide', note: 'Ne se cumule plus avec Six couleurs.' },
  'v2-six-colors': { statut: 'valide' },
  'v2-black-positive': { statut: 'valide', unite: 'par zone noire' },
  'v2-clean-edge': { statut: 'valide' },
  'v2-symmetry': {
    statut: 'valide',
    note: 'Validée à +12 en réunion et dans la liste : l’application compte encore +10.',
  },
  'v2-purple-longest': {
    statut: 'en-cours',
    unite: 'égalité +4',
    note: 'La boîte donne +10, égalité +5. À tester.',
  },
  'v2-squares': {
    statut: 'en-cours',
    unite: 'par carré',
    reformulation:
      '+6 points pour chaque carré exact d’une même couleur, composé d’au moins 2 tuiles, sans rien de cette couleur qui dépasse.',
    note: 'Valeur à retester à une seule mission.',
  },
  'v2-orange-paths': { statut: 'valide', unite: 'par chemin' },
  'v2-crossing': {
    statut: 'en-cours',
    unite: 'par chemin',
    reformulation:
      '+12 points pour chaque chemin qui relie 2 bords opposés de votre plateau, en ligne droite ou non. Un chemin ne marque ce bonus qu’une fois.',
    note: 'Acquis : les escaliers comptent, plusieurs couleurs se cumulent. Reste à trancher : le coin, et la tuile aux deux carrés en diagonale.',
  },
  'v2-specialist': {
    statut: 'valide',
    note: 'Reste à dire : une fois par partie, ou une fois par couleur.',
  },
  'v2-matching-edge': {
    statut: 'valide',
    unite: 'par tuile',
    note: 'Jouée sur le verso aux 4 bords de couleur, elle devient la B01.',
  },
  'v2-secret-color': {
    statut: 'valide',
    unite: 'sur le plus long chemin de sa couleur',
    note: 'Tuiles monochromes imprimées d’un seul côté, au dos neutre.',
  },
  'v2-corners': {
    statut: 'en-cours',
    unite: 'par chemin',
    note: 'Gardée en réunion, elle prend le numéro de Couleur Interdite. À préciser : le quart de tuile dans l’angle doit appartenir au chemin.',
  },
  'v2-thrifty': {
    statut: 'en-cours',
    unite: 'égalité +5',
    note: 'Remplace Le Moins de Zones Noires. À tester.',
  },
  'v2-sudden-death': {
    statut: 'valide',
    points: 'Victoire',
    note: '9 tuiles par défaut, 10 au choix.',
  },
  'v2-border-colors': {
    statut: 'en-cours',
    preambule: VERSO,
    note: 'Seulement avec la variante Bords 4 Couleurs.',
  },
}

/**
 * La B01 n'est pas une carte à part dans l'application : c'est la Mission 14
 * jouée sur le verso. La page la montre tout de même, comme la liste.
 */
export const B01 = {
  numero: 'B01',
  nom: 'Bord de Couleur Identique',
  badge: '+2',
  points: '+2 par tuile',
  texte: `${VERSO} +2 points par tuile qui touche au moins un bord de votre plateau avec une couleur identique.`,
  statut: 'en-cours' as Statut,
  note: 'Dans l’application, c’est la Mission 14 jouée avec les Bords 4 Couleurs.',
}

export const RETIREES: { nom: string; raison: string }[] = [
  {
    nom: 'Couleur Interdite (ex-Mission 16)',
    raison: 'Frustrante, et contraire à trop d’autres missions. Par les angles prend son numéro.',
  },
  { nom: 'Enfermement', raison: 'Trop dure, et elle fait revenir la notion de quart de tuile.' },
]
