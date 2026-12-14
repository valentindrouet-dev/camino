import type React from "react";
import { createContext, Fragment, useContext, useState } from "react";
import {
  cardById,
  clearVariants,
  DEFAULT_RULESET,
  FAMILLES,
  familleDe,
  missionsCompatibles,
  paquetDeCartes,
} from "../../engine/index.ts";
import { DESCRIPTION_DEV_V2, DETAILS_DEV_V2 } from "../variantInfo.ts";
import { Fenetre } from "./Fenetre.tsx";
import type {
  GameOptions,
  Ruleset,
  StarScoring,
  Variants,
} from "../../engine/index.ts";
import { MissionCardView } from "./MissionCard.tsx";
import { CATALOGUE } from "../reglages.ts";
import type { GroupeCatalogue } from "../reglages.ts";

/**
 * Quelles variantes sont proposées. L'accueil suit les Réglages ; le
 * Laboratoire ne passe rien et voit donc tout, c'est son rôle.
 */
const Visibilite = createContext<(cle: string) => boolean>(() => true);

interface Props {
  options: GameOptions;
  setOptions: React.Dispatch<React.SetStateAction<GameOptions>>;
  /** Filtre d'affichage : une variante masquée n'apparaît pas du tout. */
  visible?: (cle: string) => boolean;
  /** Familles et leur contenu — les Réglages peuvent les réorganiser. */
  groupes?: GroupeCatalogue[];
  /** Barème perso déplié : l'état vit chez l'appelant, il le range où il veut. */
  showScale: boolean;
  setShowScale: (v: boolean) => void;
}

/**
 * Le panneau des variantes — partagé par l'écran d'accueil et le Laboratoire,
 * pour qu'une simulation puisse tester exactement ce qui se joue en vrai.
 */
export function VariantsPanel({
  options,
  setOptions,
  visible,
  groupes = CATALOGUE,
  showScale,
  setShowScale,
}: Props) {
  /**
   * Replié ou déplié — n'a d'effet que sur téléphone, où la CSS masque le
   * corps du panneau. Rien n'est mémorisé : chaque arrivée sur l'accueil
   * repart replié, c'est le but.
   */
  const [deplie, setDeplie] = useState(false);

  /**
   * Ce que le bouton annonce quand la liste est repliée : combien de cases
   * sont cochées là-dedans. Sans ce compte, replier la liste reviendrait à
   * cacher un réglage actif — on saurait qu'il y a des variantes, pas qu'on
   * en a laissé traîner une.
   */
  const cochees =
    Object.values(options.ruleset.variants ?? {}).filter((v) => v === true).length +
    (options.useCards ? 1 : 0) +
    (options.personalCards ? 1 : 0) +
    (options.ruleset.requireAdjacency ? 0 : 1) +
    (showScale ? 1 : 0);

  const patchRuleset = (patch: Partial<Ruleset>) =>
    setOptions((o) => ({ ...o, ruleset: { ...o.ruleset, ...patch } }));

  const variants = options.ruleset.variants ?? {};
  const patchVariants = (patch: Partial<Variants>) =>
    setOptions((o) => ({
      ...o,
      ruleset: { ...o.ruleset, variants: { ...o.ruleset.variants, ...patch } },
    }));

  /** Tout décocher : variantes, cartes, pose libre et barème perso. */
  const resetVariants = () => {
    setShowScale(false);
    setOptions(clearVariants);
  };

  /*
   * Le choix des cartes et, pour la Mort subite, de sa longueur : juste sous
   * la case cochée, qu'on n'ait pas à les chercher en bas du panneau. Une
   * carte v2 porte déjà son numéro et sa valeur dans son nom.
   */
  const paquet = paquetDeCartes(options.ruleset);
  /*
   * Chaque ligne commence par la pastille de la couleur de la carte : c'est
   * la seule chose qu'un menu iPhone ou iPad affiche à coup sûr, il ignore
   * les fonds de couleur des lignes. Ailleurs, la ligne prend aussi la teinte.
   */
  const libelle = (c: (typeof paquet)[number]) =>
    `${FAMILLES[familleDe(c)].pastille} ${c.id.startsWith("v2-") ? c.name : `${c.badge} — ${c.name}`}`;

  /**
   * Un menu de carte ; `exclue` est la carte déjà prise par l'autre menu.
   * Toutes les autres restent proposées, même de la même couleur : la règle
   * des couleurs vaut pour le hasard, pas pour qui teste une paire exprès.
   */
  const menuCarte = (
    titre: string,
    cle: "cardId" | "cardId2",
    exclue?: string,
  ) => (
    <label className="field variant-field carte-choix" key={cle}>
      <span>{titre}</span>
      <select
        className={options[cle] && cardById(options[cle]!) ? `famille-${familleDe(cardById(options[cle]!)!)}` : ""}
        value={options[cle] ?? ""}
        onChange={(e) =>
          setOptions((o) => ({ ...o, [cle]: e.target.value || undefined }))
        }
      >
        <option value="">Tirée au hasard</option>
        {paquet
          .filter((c) => c.id !== exclue)
          .map((c) => (
            <option key={c.id} value={c.id} className={`famille-${familleDe(c)}`}>
              {libelle(c)}
            </option>
          ))}
      </select>
    </label>
  );

  /** Longueur de la Mort subite, et aperçu des cartes choisies. */
  const detailsCartes = (ids: (string | undefined)[]) => {
    const cartes = ids
      .map((id) => (id ? cardById(id) : undefined))
      .filter((c): c is NonNullable<typeof c> => !!c);
    const aSeuil = cartes.find((c) => c.seuils);
    return (
      <>
        {aSeuil?.seuils && (
          <label className="field variant-field carte-choix">
            <span>Longueur du chemin</span>
            <select
              value={options.cardSeuils?.[aSeuil.id] ?? aSeuil.seuils[0]}
              onChange={(e) =>
                setOptions((o) => ({
                  ...o,
                  cardSeuils: { ...o.cardSeuils, [aSeuil.id]: Number(e.target.value) },
                }))
              }
            >
              {[...aSeuil.seuils]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n} tuiles{n === aSeuil.seuils![0] ? " (par défaut)" : ""}
                  </option>
                ))}
            </select>
          </label>
        )}
        {cartes.map((c) => (
          <div className="carte-choix-apercu" key={c.id}>
            <MissionCardView card={c} compact seuil={options.cardSeuils?.[c.id]} />
          </div>
        ))}
      </>
    );
  };

  const choixDeLaCarte = (
    <>
      {menuCarte("Carte de la partie", "cardId")}
      {detailsCartes([options.cardId])}
    </>
  );

  /*
   * Missions Multiples : toujours deux cartes, chacune choisie ou tirée au
   * hasard. Une carte prise dans un menu disparaît de l'autre.
   */
  const carte1 = cardById(options.cardId);
  const carte2 = cardById(options.cardId2);
  /** Deux missions choisies que la règle des couleurs n'aurait pas réunies. */
  const horsRegle =
    carte1?.famille && carte2?.famille && !missionsCompatibles(carte1, carte2)
      ? FAMILLES[carte1.famille]
      : null;
  const choixDesDeuxCartes = (
    <>
      {menuCarte("Mission 1", "cardId", options.cardId2)}
      {menuCarte("Mission 2", "cardId2", options.cardId)}
      {horsRegle && (
        <p className="carte-alerte" role="status">
          {horsRegle.pastille} Deux missions {horsRegle.nom.toLowerCase()}s : le tirage ne
          les réunirait jamais. Partie possible, hors règle.
        </p>
      )}
      {detailsCartes([options.cardId, options.cardId2])}
    </>
  );

  /*
   * Un interrupteur par variante, rangé par clé : c'est le catalogue — que
   * les Réglages peuvent réorganiser — qui décide dans quelle famille chacun
   * atterrit, et dans quel ordre.
   */
  const INTERRUPTEURS: Record<string, React.ReactNode> = {
    devV2: (
          <VariantToggle
            cle="devV2"
            label="Dév v2"
            on={!!variants.devV2}
            onChange={(v) =>
              setOptions((o) => {
                const ruleset = { ...o.ruleset, variants: { ...o.ruleset.variants, devV2: v } };
                // Une carte imposée qui n'existe pas dans le nouveau paquet
                // repasse en « tirée au hasard ».
                const nouveau = paquetDeCartes(ruleset);
                const garde = (id?: string) => nouveau.some((c) => c.id === id);
                return {
                  ...o,
                  ruleset,
                  ...(garde(o.cardId) ? {} : { cardId: undefined }),
                  ...(garde(o.cardId2) ? {} : { cardId2: undefined }),
                };
              })
            }
            description={DESCRIPTION_DEV_V2}
            aide={{
              titre: "Dév v2 : ce qui change",
              contenu: (
                <ul className="fenetre-liste">
                  {DETAILS_DEV_V2.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ),
            }}
          />
    ),
    cards: (
          <VariantToggle
            cle="cards"
            label="Cartes missions"
            on={options.useCards && (options.cardCount ?? 1) <= 1}
            onChange={(v) =>
              setOptions((o) => ({
                ...o,
                useCards: v,
                cardCount: 1,
                cardId2: undefined,
                ...(v ? { personalCards: false } : {}),
              }))
            }
            description="Une carte tirée pour la table, la même mission pour tout le monde."
          >
            {choixDeLaCarte}
          </VariantToggle>
    ),
    cardsMulti: (
          <VariantToggle
            cle="cardsMulti"
            label="Missions Multiples"
            on={options.useCards && (options.cardCount ?? 1) > 1}
            onChange={(v) =>
              setOptions((o) => ({
                ...o,
                useCards: v,
                cardCount: v ? 2 : 1,
                ...(v ? { personalCards: false } : { cardId2: undefined }),
              }))
            }
            description={
              variants.devV2
                ? "Deux cartes pour la table, leurs bonus se cumulent. Le hasard ne tire jamais deux missions de la même couleur ; choisies à la main, tout est permis."
                : "Deux cartes pour la table, leurs bonus se cumulent. Choisissez-les, ou laissez le hasard."
            }
          >
            {choixDesDeuxCartes}
          </VariantToggle>
    ),
    cardsPerso: (
          <VariantToggle
            cle="cardsPerso"
            label="Missions Persos"
            on={!!options.personalCards}
            onChange={(v) =>
              setOptions((o) => ({
                ...o,
                personalCards: v,
                ...(v ? { useCards: false, cardCount: 1 } : {}),
              }))
            }
            description="Chaque joueur reçoit sa propre carte, qu’il est seul à pouvoir accomplir. Exclusif avec les cartes de la table."
          />
    ),
    freePlace: (
          <VariantToggle
            cle="freePlace"
            label="Pose Libre"
            on={!options.ruleset.requireAdjacency}
            onChange={(v) => patchRuleset({ requireAdjacency: !v })}
            description="Les tuiles n’ont plus besoin de toucher une tuile déjà posée."
          />
    ),
    lastRandom: (
          <VariantToggle
            cle="lastRandom"
            label="Dernière Aléatoire"
            on={!!variants.lastPickRandom}
            onChange={(v) => patchVariants({ lastPickRandom: v })}
            description="Le dernier à choisir peut échanger la tuile restante contre une pioche au hasard — une fois, sans retour."
          />
    ),
    randomBack: (
          <VariantToggle
            cle="randomBack"
            label="Verso Aléatoire"
            on={!!variants.randomBack}
            onChange={(v) => patchVariants({ randomBack: v })}
            description="À son tour, un joueur peut retourner une tuile du centre : sa nouvelle face sort du sac, l’ancienne disparaît — et il doit la poser. On ne revient jamais en arrière (touche V)."
          />
    ),
    balanced: (
          <VariantToggle
            cle="balanced"
            label="Couleurs Équilibrées"
            on={!!variants.balancedColors}
            onChange={(v) => patchVariants({ balancedColors: v })}
            description="Les douze tuiles en double de la boîte cèdent la place à douze tuiles uniques. Chaque couleur garde exactement le même nombre de quarts — ce sont les rencontres entre couleurs qui se répartissent mieux : six couples se touchent au lieu de trois."
          />
    ),
    mono: (
          <VariantToggle
            cle="mono"
            label="Monochromes"
            on={!!variants.monoTiles}
            onChange={(v) => patchVariants({ monoTiles: v })}
            description="+12 tuiles unies dans le sac (2 par couleur)."
          />
    ),
    personal: (
          <VariantToggle
            cle="personal"
            label="Personnelle"
            on={!!variants.personalTile}
            onChange={(v) => patchVariants({ personalTile: v })}
            description="Chaque joueur reçoit une tuile sans noir, jouable une seule fois à la place d’une tuile du centre."
          />
    ),
    mirror: (
          <VariantToggle
            cle="mirror"
            label="Miroir"
            on={!!variants.mirrorTiles}
            onChange={(v) => patchVariants({ mirrorTiles: v })}
            description="Chaque tuile peut se retourner sur sa face miroir (touche F) : couleurs inversées gauche-droite."
          />
    ),
    extra: (
          <VariantToggle
            cle="extra"
            label="Supplémentaire"
            on={!!variants.extraTile}
            onChange={(v) => patchVariants({ extraTile: v })}
            description="Une tuile de plus au centre à chaque manche : plus de choix, et la tuile restante est remélangée dans le sac."
          />
    ),
    start: (
          <VariantToggle
            cle="start"
            label="Départ"
            on={!!variants.startTile}
            onChange={(v) => patchVariants({ startTile: v })}
            description={
              variants.startTileMulti
                ? "Tous les plateaux démarrent avec la même tuile à quatre couleurs, posée au centre — une manche de moins à jouer."
                : "Chaque plateau démarre avec une tuile monochrome de sa propre couleur, posée au centre — une manche de moins à jouer."
            }
          >
            <label className="field variant-field">
              <span>Type de tuile</span>
              <select
                value={variants.startTileMulti ? "multi" : "mono"}
                onChange={(e) =>
                  patchVariants({ startTileMulti: e.target.value === "multi" })
                }
              >
                <option value="mono">Monochrome (couleur du plateau)</option>
                <option value="multi">Multicolore (4 couleurs)</option>
              </select>
            </label>
          </VariantToggle>
    ),
    borders: (
          <VariantToggle
            cle="borders"
            label="Bords Colorés"
            on={!!variants.coloredBorders}
            onChange={(v) =>
              patchVariants({
                coloredBorders: v,
                ...(v ? { multiBorders: false, quadBorders: false } : {}),
              })
            }
            description="Le bord du plateau est à la couleur du joueur. Un chemin de cette couleur qui touche le bord — une ou plusieurs fois, un ou plusieurs côtés — gagne une case, une seule. Les bords ne relient jamais deux chemins. Exclusif avec Bordures multicolores."
          />
    ),
    quadBorders: (
          <VariantToggle
            cle="quadBorders"
            label="Bords 4 Couleurs"
            on={!!variants.quadBorders}
            onChange={(v) =>
              patchVariants({
                quadBorders: v,
                ...(v ? { coloredBorders: false, multiBorders: false } : {}),
              })
            }
            description="Chaque côté du plateau a sa propre couleur, et le pouvoir des Bords Colorés : un chemin de cette couleur qui touche ce côté gagne une case. Les six plateaux de la boîte se partagent les six couleurs à parts égales — chacune sur quatre côtés — et aucun plateau ne porte sa propre couleur : personne ne peut s’appuyer sur la couleur qu’il a déjà sous la main. Exclusif avec les deux autres variantes de bords."
          />
    ),
    multiBorders: (
          <VariantToggle
            cle="multiBorders"
            label="Bords Multicolores"
            on={!!variants.multiBorders}
            onChange={(v) =>
              patchVariants({
                multiBorders: v,
                ...(v ? { coloredBorders: false, quadBorders: false } : {}),
              })
            }
            description="Plateaux au verso sans cadre de couleur, bordés de 8 carrés colorés par côté (coins blancs) : chaque carré touché par un chemin de sa couleur ajoute une case, sans relier les chemins entre eux. Exclusif avec Bordures colorées."
          />
    ),
    shared: (
          <VariantToggle
            cle="shared"
            label="Commun"
            on={!!variants.sharedBoard}
            onChange={(v) => patchVariants({ sharedBoard: v })}
            description="Un seul grand plateau paysage pour toute la table, 16 cases par joueur : 8×4 à deux, 8×6 à trois, 8×8 à quatre, puis 10×8 et 12×8. À chaque pose, tching ! : le poseur encaisse immédiatement les points que sa tuile fait gagner (ou perdre) au plateau."
          />
    ),
    stars: (
          <VariantToggle
            cle="stars"
            label="Étoiles"
            on={!!variants.magicStars}
            onChange={(v) => patchVariants({ magicStars: v })}
            description={
              variants.starScoring === "growing"
                ? "30 tuiles portent une étoile. Dans un groupe de N étoiles reliées, chacune vaut N points : 2 reliées = 4 pts, 3 = 9 pts, 4 = 16 pts."
                : "30 tuiles portent une étoile. Une étoile seule vaut 1 pt ; chaque étoile reliée à une autre en vaut 2 (3 reliées = 6 pts)."
            }
          >
            <label className="field variant-field">
              <span>Barème des étoiles</span>
              <select
                value={variants.starScoring ?? "linked"}
                onChange={(e) =>
                  patchVariants({ starScoring: e.target.value as StarScoring })
                }
              >
                <option value="linked">Reliée = 2 pts (officiel)</option>
                <option value="growing">Groupe de N = N pts chacune</option>
              </select>
            </label>
          </VariantToggle>
    ),
    clovers: (
          <VariantToggle
            cle="clovers"
            label="Trèfles"
            on={!!variants.clovers}
            onChange={(v) => patchVariants({ clovers: v })}
            description="Un quart de tuile sur quatre porte un trèfle : +3 points s’il se trouve dans un chemin qui marque, −3 sinon."
          />
    ),
    secret: (
          <VariantToggle
            cle="secret"
            label="Couleur Secrète"
            on={!!variants.secretColor}
            onChange={(v) => patchVariants({ secretColor: v })}
            description="Chaque joueur reçoit en secret une tuile monochrome — sa couleur. À la fin, son meilleur chemin de cette couleur est doublé. Cette tuile ne se joue pas."
          />
    ),
    forbidden: (
          <VariantToggle
            cle="forbidden"
            label="Couleur Interdite"
            on={!!variants.forbiddenColor}
            onChange={(v) => patchVariants({ forbiddenColor: v })}
            description={
              (variants.forbiddenColorCount ?? 1) > 1
                ? "Chaque joueur reçoit deux tuiles monochromes interdites. Ces deux couleurs se comportent alors comme le noir : chaque zone coûte 2 points, quelle que soit sa taille — les réunir reste payant. Ces tuiles ne se jouent pas."
                : "Chaque joueur reçoit une tuile monochrome interdite. Cette couleur se comporte alors comme le noir : chaque zone coûte 2 points, quelle que soit sa taille — les réunir reste payant. Cette tuile ne se joue pas."
            }
          >
            <label className="field variant-field">
              <span>Couleurs interdites</span>
              <select
                value={(variants.forbiddenColorCount ?? 1) > 1 ? "2" : "1"}
                onChange={(e) =>
                  patchVariants({ forbiddenColorCount: Number(e.target.value) })
                }
              >
                <option value="1">1 couleur</option>
                <option value="2">2 couleurs</option>
              </select>
            </label>
          </VariantToggle>
    ),
    scale: (
          <VariantToggle
            cle="scale"
            label="Barème Perso"
            on={showScale}
            onChange={setShowScale}
            description="Taille du plateau, tuiles par manche, malus des zones noires et points par chemin, à votre main."
          />
    ),
    reverse: (
          <VariantToggle
            cle="reverse"
            label="Inversé"
            on={!!variants.reverseScoring}
            onChange={(v) => patchVariants({ reverseScoring: v })}
            description="Tout le monde part à 20 points. Les zones noires en rapportent 2, les chemins coûtent ce qu’ils rapportaient. Les autres variantes suivent : ce qui faisait gagner fait perdre, et inversement."
          />
    ),
    bagCcw: (
          <VariantToggle
            cle="bagCcw"
            label="Sac Antihoraire"
            on={!!variants.bagCounterClockwise}
            onChange={(v) => patchVariants({ bagCounterClockwise: v })}
            description="Le sac revient au dernier servi — le voisin de droite — au lieu de tourner dans le sens horaire : le premier choix ne va plus toujours au même."
          />
    ),
    faults: (
          <VariantToggle
            cle="faults"
            label="Failles"
            on={!!variants.faultTiles}
            onChange={(v) => patchVariants({ faultTiles: v })}
            description="Une faille grise coupe 16 tuiles en deux moitiés : elles ne se relient pas entre elles, mais chacune se relie normalement aux tuiles voisines."
          />
    ),
    crystals: (
          <VariantToggle
            cle="crystals"
            label="Cristaux"
            on={!!variants.crystals}
            onChange={(v) => patchVariants({ crystals: v })}
            description="18 tuiles portent un cristal sur un quart précis (3 par couleur), toujours seul de sa couleur sur sa tuile. Il brille — +4 points — tant qu’aucun quart de la même couleur ne le touche ; dès qu’une voisine vient coller sa couleur contre lui, il se brise et coûte 4 points."
          />
    ),
    windmills: (
          <VariantToggle
            cle="windmills"
            label="Moulins"
            on={!!variants.windmills}
            onChange={(v) => patchVariants({ windmills: v })}
            description="15 tuiles portent un moulin : à la pose, toutes les tuiles adjacentes déjà posées tournent d’un quart de tour vers la gauche. Les tuiles posées ensuite ne bougent plus."
          />
    ),
    dyes: (
          <VariantToggle
            cle="dyes"
            label="Teintures"
            on={!!variants.dyes}
            onChange={(v) => patchVariants({ dyes: v })}
            description="18 tuiles portent un pot de couleur (3 par couleur). Posé adjacent à une zone noire, le pot déteint : toute la zone prend sa couleur, définitivement. Le noir arrivé plus tard reste noir."
          />
    ),
    sync: (
          <VariantToggle
            cle="sync"
            label="Synchrone"
            on={!!variants.syncDraw}
            onChange={(v) => patchVariants({ syncDraw: v })}
            description="Une seule tuile est révélée par manche, la même pour tout le monde : chacun la pose sur son plateau. Plus de choix au centre, plus d’ordre de pioche — un duel à armes strictement égales."
          />
    ),
    rainbow: (
          <VariantToggle
            cle="rainbow"
            label="Arc-en-Ciel"
            on={!!variants.whiteTiles}
            onChange={(v) => patchVariants({ whiteTiles: v })}
            description="+6 tuiles arc-en-ciel : un seul grand carré irisé qui prolonge et relie les chemins de toutes les couleurs voisines."
          />
    ),
    swap: (
          <VariantToggle
            cle="swap"
            label="Échange"
            on={!!variants.boardSwap}
            onChange={(v) => patchVariants({ boardSwap: v })}
            description="Deux cartes face cachée dès le début : à la moitié de la partie on en retourne une. « Rotation ! » fait passer chaque plateau au voisin de gauche, « Pas de rotation ! » oblige à garder le sien."
          />
    ),
  };

  return (
    <Visibilite.Provider value={visible ?? (() => true)}>
    <div className="panel stack variantes-panneau">
      <div
        className={`row variantes-entete ${deplie ? 'deplie' : ''}`}
        style={{ justifyContent: 'space-between' }}
      >
        {/*
          Sur téléphone, la liste des variantes fait à elle seule la moitié de
          la page : on la replie. Le titre devient le bouton qui la déplie, et
          l'état n'est PAS mémorisé — on revient toujours sur une page
          d'accueil courte, au rechargement comme à l'arrivée.
        */}
        <button
          className="variantes-bascule"
          aria-expanded={deplie}
          onClick={() => setDeplie((v) => !v)}
        >
          <h3>Variantes</h3>
          <span className="variantes-resume" aria-hidden>
            {cochees === 0 ? 'aucune' : `${cochees} cochée${cochees > 1 ? 's' : ''}`}
          </span>
          <svg className="chevron" viewBox="0 0 20 20" width="22" height="22" aria-hidden>
            <path
              d="M5 8l5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          className="btn icon ghost variant-reset"
          title="Tout décocher"
          aria-label="Réinitialiser les variantes"
          onClick={resetVariants}
        >
          ↺
        </button>
      </div>
      <div className={`variantes-corps ${deplie ? 'deplie' : ''}`}>
      {/*
        Le catalogue contient aussi la famille des OPTIONS DE PARTIE, qui vit
        dans l'écran d'accueil et n'a pas d'interrupteur ici. On ne montre que
        les familles dont ce panneau sait dessiner au moins une case, sinon
        leur titre apparaîtrait au-dessus d'une rangée vide.
      */}
      {groupes
        .filter((g) => g.variantes.some((v) => INTERRUPTEURS[v.cle]))
        .map((g) => (
        <Groupe key={g.titre} titre={g.titre} cles={g.variantes.map((v) => v.cle)}>
          {g.variantes.map((v) => (
            <Fragment key={v.cle}>{INTERRUPTEURS[v.cle]}</Fragment>
          ))}
        </Groupe>
      ))}

      {showScale && (
        <div
          className="stack"
          style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}
        >
          <div className="row wrap">
            <label className="field" style={{ width: 130 }}>
              <span>Côté du plateau</span>
              <select
                value={options.ruleset.boardSize}
                onChange={(e) =>
                  patchRuleset({ boardSize: Number(e.target.value) })
                }
              >
                {[3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} × {n} ({n * n} manches)
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ width: 150 }}>
              <span>Tuiles par manche</span>
              <select
                value={options.ruleset.tilesPerRound}
                onChange={(e) =>
                  patchRuleset({ tilesPerRound: Number(e.target.value) })
                }
              >
                <option value={0}>Auto (règle)</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ width: 120 }}>
              <span>Malus zone noire</span>
              <input
                type="number"
                value={options.ruleset.blackPenalty}
                max={0}
                onChange={(e) =>
                  patchRuleset({ blackPenalty: Number(e.target.value) })
                }
              />
            </label>
            <label className="field" style={{ width: 130 }}>
              <span>Chemin minimum</span>
              <input
                type="number"
                min={2}
                max={6}
                value={options.ruleset.minSpan}
                onChange={(e) =>
                  patchRuleset({ minSpan: Number(e.target.value) })
                }
              />
            </label>
          </div>

          <div>
            <span className="note">
              Points selon le nombre de tuiles traversées
            </span>
            <div className="row wrap" style={{ marginTop: 6 }}>
              {[3, 4, 5, 6, 7, 8, 9].map((span) => (
                <label className="field" key={span} style={{ width: 74 }}>
                  <span>{span === 9 ? "9 et +" : `${span} tuiles`}</span>
                  <input
                    type="number"
                    value={options.ruleset.pointsBySpan[span] ?? 0}
                    onChange={(e) => {
                      const table = options.ruleset.pointsBySpan.slice();
                      table[span] = Number(e.target.value);
                      patchRuleset({ pointsBySpan: table });
                    }}
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            className="btn small ghost"
            style={{ alignSelf: "flex-start" }}
            onClick={() => patchRuleset({ ...DEFAULT_RULESET })}
          >
            Revenir au barème officiel
          </button>
        </div>
      )}
      </div>
    </div>
    </Visibilite.Provider>
  );
}

/**
 * Une famille de variantes : son titre et sa rangée. Si tout ce qu'elle
 * contient est masqué, elle disparaît, séparateur compris.
 */
function Groupe({
  titre,
  cles,
  children,
}: {
  titre: string;
  cles: string[];
  children: React.ReactNode;
}) {
  const visible = useContext(Visibilite);
  if (!cles.some((c) => visible(c))) return null;
  return (
    <>
      <h4 className="variant-group">{titre}</h4>
      <div className="row wrap">{children}</div>
    </>
  );
}

export function Toggle({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className={`toggle ${on ? "on" : ""}`}>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

/** Interrupteur de variante : sa description n'apparaît qu'une fois coché. */
function VariantToggle({
  cle,
  label,
  on,
  onChange,
  description,
  aide,
  children,
}: {
  /** Clé du catalogue : c'est par elle que les Réglages la masquent. */
  cle: string;
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
  description: string;
  /** Réglages propres à la variante, dépliés juste sous le bouton. */
  children?: React.ReactNode;
  /** Détail derrière un « ? » à côté du bouton, dans une petite fenêtre. */
  aide?: { titre: string; contenu: React.ReactNode };
}) {
  const visible = useContext(Visibilite);
  const [aideOuverte, setAideOuverte] = useState(false);
  if (!visible(cle)) return null;
  return (
    <div className={`variant ${on ? "on" : ""}`}>
      <div className="row variant-ligne">
        <Toggle label={label} on={on} onChange={onChange} />
        {aide && (
          <button
            type="button"
            className="btn small variant-aide"
            onClick={() => setAideOuverte(true)}
            aria-label={`${label} : le détail`}
            title="Le détail"
          >
            ?
          </button>
        )}
      </div>
      {aide && aideOuverte && (
        <Fenetre titre={aide.titre} onClose={() => setAideOuverte(false)}>
          {aide.contenu}
        </Fenetre>
      )}
      {on && <p className="variant-desc">{description}</p>}
      {on && children}
    </div>
  );
}
