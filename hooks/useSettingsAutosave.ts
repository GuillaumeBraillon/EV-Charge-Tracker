import { useCallback, useEffect, useRef, useState } from "react";
import { SettingsService } from "../services/settingsService";
import { logger } from "../services/logger";
import { UserSettings } from "../types";

/** Champs modifiables dans la page. Les courbes de charge n'en font pas partie : elles sont recalculées par le service. */
const EDITABLE_FIELDS = [
  "batteryCapacityKwh",
  "refConsumptionL100km",
  "fuelTypeId",
  "refFuelPrice",
  "refEvConsumptionKwh100km",
  "vehicleMaxAcPowerKw",
  "vehicleMaxDcPowerKw",
  "rampDownThresholdPct",
  "sessionFixedOverheadMin",
  "acLossFactor",
  "dcLossFactor",
] as const satisfies ReadonlyArray<keyof UserSettings>;

type EditableSettings = Pick<UserSettings, (typeof EDITABLE_FIELDS)[number]>;

const AUTOSAVE_DELAY_MS = 1500;
const SAVED_BADGE_DURATION_MS = 2000;

/** Champs dont la valeur a changé. Un champ vidé (NaN) est inclus. */
const getChangedFields = (saved: UserSettings, current: UserSettings): Partial<EditableSettings> => {
  const changes: Partial<EditableSettings> = {};
  for (const field of EDITABLE_FIELDS) {
    if (current[field] !== saved[field]) changes[field] = current[field];
  }
  return changes;
};

/** Retire les champs vidés : ils ne sont jamais enregistrés. */
const keepValidFields = (changes: Partial<EditableSettings>): Partial<EditableSettings> => {
  const valid: Partial<EditableSettings> = {};
  for (const field of EDITABLE_FIELDS) {
    const value = changes[field];
    if (typeof value === "number" && Number.isFinite(value)) valid[field] = value;
  }
  return valid;
};

interface UseSettingsAutosaveParams {
  initialSettings: UserSettings;
  /** Appelé après chaque enregistrement réussi, avec les réglages à jour */
  onSaved: (settings: UserSettings) => void;
  onError: (message: string) => void;
}

/**
 * Édition des réglages avec enregistrement automatique.
 * Seuls les champs modifiés sont envoyés, une requête à la fois, et la saisie en attente est enregistrée en quittant la page.
 */
export const useSettingsAutosave = ({ initialSettings, onSaved, onError }: UseSettingsAutosaveParams) => {
  const [settings, setSettings] = useState<UserSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedBadge, setSavedBadge] = useState(false);

  const savedRef = useRef<UserSettings>(initialSettings);
  const currentRef = useRef<UserSettings>(initialSettings);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const callbacksRef = useRef({ onSaved, onError });
  useEffect(() => {
    callbacksRef.current = { onSaved, onError };
  }, [onSaved, onError]);

  const setCurrent = useCallback((next: UserSettings) => {
    currentRef.current = next;
    setSettings(next);
  }, []);

  const applyChanges = useCallback(
    (changes: Partial<EditableSettings>) => {
      setCurrent({ ...currentRef.current, ...changes });
    },
    [setCurrent]
  );

  /** Enregistre les modifications en attente et renvoie les réglages enregistrés. Lève en cas d'échec. */
  const flush = useCallback((): Promise<UserSettings> => {
    const run = queueRef.current.then(async () => {
      const changes = keepValidFields(getChangedFields(savedRef.current, currentRef.current));
      if (Object.keys(changes).length === 0) return savedRef.current;

      setSaving(true);
      try {
        const id = await SettingsService.updateSettings(savedRef.current.id, changes);
        const saved: UserSettings = { ...savedRef.current, ...changes, id };
        savedRef.current = saved;
        callbacksRef.current.onSaved(saved);
        setSavedBadge(true);
        return saved;
      } finally {
        setSaving(false);
      }
    });
    queueRef.current = run.catch(() => undefined);
    return run;
  }, []);

  const flushInBackground = useCallback(() => {
    flush().catch((error) => {
      logger.error("Auto-save error", error);
      callbacksRef.current.onError("Impossible d'enregistrer les paramètres. Vérifiez votre connexion et les valeurs saisies.");
    });
  }, [flush]);

  /** Un champ laissé vide reprend sa valeur enregistrée. */
  const restoreEmptyFields = useCallback(() => {
    const restored: Partial<EditableSettings> = {};
    for (const field of EDITABLE_FIELDS) {
      if (Number.isNaN(currentRef.current[field])) restored[field] = savedRef.current[field];
    }
    if (Object.keys(restored).length > 0) applyChanges(restored);
  }, [applyChanges]);

  // Réglages rechargés par l'application : on garde les saisies pas encore enregistrées
  useEffect(() => {
    if (initialSettings === savedRef.current) return;
    const pending = getChangedFields(savedRef.current, currentRef.current);
    savedRef.current = initialSettings;
    setCurrent({ ...initialSettings, ...pending });
  }, [initialSettings, setCurrent]);

  useEffect(() => {
    if (Object.keys(keepValidFields(getChangedFields(savedRef.current, settings))).length === 0) return;
    const timer = setTimeout(flushInBackground, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [settings, flushInBackground]);

  useEffect(() => flushInBackground, [flushInBackground]);

  useEffect(() => {
    if (!savedBadge) return;
    const timer = setTimeout(() => setSavedBadge(false), SAVED_BADGE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [savedBadge]);

  return { settings, saving, savedBadge, applyChanges, flush, restoreEmptyFields };
};
