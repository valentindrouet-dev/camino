import { useEffect } from 'react'
import { createPortal } from 'react-dom'

/**
 * Une petite fenêtre par-dessus la page : un titre, un contenu, une croix.
 * Elle se ferme aussi d'un appui à côté ou avec la touche Échap. Elle est
 * rendue à la racine du document, pour qu'aucun panneau ne la coupe.
 */
export function Fenetre({
  titre,
  onClose,
  children,
}: {
  titre: string
  onClose: () => void
  children: React.ReactNode
}) {
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [onClose])

  return createPortal(
    <div className="fenetre-fond" onClick={onClose}>
      <div
        className="fenetre"
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fenetre-tete">
          <h3>{titre}</h3>
          <button className="btn small" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="fenetre-corps">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
