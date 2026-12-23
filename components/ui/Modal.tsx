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

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Tab et Maj+Tab restent dans la modale. */
const trapFocus = (event: KeyboardEvent, panel: HTMLElement) => {
  const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => element.offsetParent !== null);
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  const isOutside = !panel.contains(active) || active === panel;

  if (event.shiftKey && (active === first || isOutside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
    event.preventDefault();
    first.focus();
  }
};

/** Fond assombri + panneau de dialogue. À afficher conditionnellement par le parent. */
export const Modal: React.FC<ModalProps> = ({ onClose, closeOnBackdrop = false, layer, bottomSheetOnMobile = false, panelClassName, ariaLabel, children }) => {
  const onCloseRef = useRef(onClose);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const id = Symbol("modal");
    openModals.push(id);
    // Le focus entre dans la modale, puis revient à l'élément qui l'a ouverte
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (openModals[openModals.length - 1] !== id) return;
      if (event.key === "Escape") onCloseRef.current?.();
      else if (event.key === "Tab" && panelRef.current) trapFocus(event, panelRef.current);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      openModals.splice(openModals.indexOf(id), 1);
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, []);

  const position = bottomSheetOnMobile ? "items-end sm:items-center sm:p-4" : "items-center p-4";

  return (
    <div
      className={`fixed inset-0 ${LAYER_CLASSES[layer]} flex ${position} justify-center bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200`}
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={`${panelClassName} outline-none`}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
};
