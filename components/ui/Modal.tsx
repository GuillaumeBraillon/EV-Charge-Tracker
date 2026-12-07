import React, { useEffect, useRef } from "react";

/** Niveaux de superposition : une confirmation passe au-dessus d'un formulaire ou d'un détail. */
const LAYER_CLASSES = {
  form: "z-50",
  sheet: "z-[60]",
  detail: "z-[80]",
  confirm: "z-[100]",
} as const;

export type ModalLayer = keyof typeof LAYER_CLASSES;

/** Modales ouvertes, de la plus ancienne à la plus récente : seule la dernière réagit à Échap. */
const openModals: symbol[] = [];

interface ModalProps {
  /** Échap (et clic sur le fond si `closeOnBackdrop`) */
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  layer: ModalLayer;
  /** Panneau en bas d'écran sur mobile, centré à partir de sm */
  bottomSheetOnMobile?: boolean;
  /** Classes du panneau (taille, fond, arrondi…) */
  panelClassName: string;
  ariaLabel?: string;
  children: React.ReactNode;
}

/** Fond assombri + panneau de dialogue. À afficher conditionnellement par le parent. */
export const Modal: React.FC<ModalProps> = ({ onClose, closeOnBackdrop = false, layer, bottomSheetOnMobile = false, panelClassName, ariaLabel, children }) => {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const id = Symbol("modal");
    openModals.push(id);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && openModals[openModals.length - 1] === id) {
        onCloseRef.current?.();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      openModals.splice(openModals.indexOf(id), 1);
    };
  }, []);

  const position = bottomSheetOnMobile ? "items-end sm:items-center sm:p-4" : "items-center p-4";

  return (
    <div
      className={`fixed inset-0 ${LAYER_CLASSES[layer]} flex ${position} justify-center bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200`}
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div role="dialog" aria-modal="true" aria-label={ariaLabel} className={panelClassName} onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  );
};
