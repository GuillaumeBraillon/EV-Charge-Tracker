/**
 * useToast.ts
 * ───────────
 * Système de notifications toast léger — sans dépendance externe.
 *
 * Usage :
 *   const { toasts, toast } = useToast();
 *   toast.success("Réseau ajouté !");
 *   toast.error("Erreur lors de la suppression.");
 *   toast.info("Calibration en cours…");
 *
 * Monter <ToastContainer toasts={toasts} /> à la racine de l'app.
 */

import { useState, useCallback, useMemo } from "react";
import { generateId } from "../services/ids";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface Toast {
  id: string;
  message: string;
  variant: ToastVariant;
}

export interface ToastActions {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
}

const DEFAULT_DURATION_MS = 3500;

export const useToast = () => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message: string, variant: ToastVariant) => {
      const id = generateId();
      setToasts((prev) => [...prev, { id, message, variant }]);
      setTimeout(() => dismiss(id), DEFAULT_DURATION_MS);
    },
    [dismiss]
  );

  // Référence stable : utilisable dans les dépendances des hooks
  const toast = useMemo<ToastActions>(
    () => ({
      success: (msg) => push(msg, "success"),
      error: (msg) => push(msg, "error"),
      info: (msg) => push(msg, "info"),
      warning: (msg) => push(msg, "warning"),
    }),
    [push]
  );

  return { toasts, toast, dismiss };
};
