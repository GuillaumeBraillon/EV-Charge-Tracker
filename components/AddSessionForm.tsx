import React, { useState, useEffect, useRef } from "react";
import { ChargingSession, ChargingNetwork } from "../types";
import { ConfirmModal } from "./ConfirmModal";
import { logger } from "../services/logger";
import { networkDisplayLabel } from "../services/sessionCalculations";
import { NetworkService } from "../services/networkService";
import { HomeAssistantService } from "../services/homeAssistantService";
import { AddSessionModalHeader } from "./AddSessionModalHeader";
import { AddSessionModalActions } from "./AddSessionModalActions";
import { isSuggestedNetwork } from "../services/suggestionFilters";
import { useN8nSessionAutofill } from "../hooks/useN8nSessionAutofill";
import { SessionStartStep } from "./sessions/form/SessionStartStep";
import { SessionEndStep } from "./sessions/form/SessionEndStep";
import { SessionFormState, SessionFormStep, createDefaultSessionForm, toLocalISOString, validateSessionForm } from "./sessions/form/sessionFormModel";
import { normalizeText } from "../services/normalize";
import { DEFAULT_CHARGER_POWER_KW } from "../services/defaults";
import { clearSessionDraft, loadSessionDraft, saveSessionDraft } from "../services/sessionDraft";
import { Modal } from "./ui/Modal";

interface AddSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: ChargingSession | null; // Used for EDITING
  defaultValues?: Partial<ChargingSession> | null; // Used for DUPLICATING
  sessions: ChargingSession[];
  existingLocations: string[];
  networks: ChargingNetwork[];
  existingPaymentMethods: string[];
  onSubmit: (session: Omit<ChargingSession, "id">) => Promise<string | null>;
  onRefresh: () => Promise<void>;
  onImportFailure: (message: string) => void;
}

export const AddSessionModal: React.FC<AddSessionModalProps> = ({
  isOpen,
  onClose,
  initialData,
  defaultValues,
  sessions,
  existingLocations,
  networks,
  existingPaymentMethods,
  onSubmit,
  onRefresh,
  onImportFailure,
}) => {
  const [loading, setLoading] = useState(false);
  const [autofilled, setAutofilled] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showConfirmCancel, setShowConfirmCancel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<React.ReactNode>(null);
  const [networkInput, setNetworkInput] = useState("");
  const networkInputRef = useRef<HTMLInputElement>(null);
  const [createdSession, setCreatedSession] = useState<ChargingSession | null>(null);
  const [showN8nImportConfirm, setShowN8nImportConfirm] = useState(false);
  const [isN8nImporting, setIsN8nImporting] = useState(false);

  // STEPPER STATE: 'start' (Context, Battery Start) -> 'end' (Battery End, Cost, Odo)
  const [step, setStep] = useState<SessionFormStep>("start");

  const getNetworkLabelById = React.useCallback(
    (chargingNetworkId?: string) => {
      if (!chargingNetworkId) return "";
      const network = networks.find((n) => n.id === chargingNetworkId);
      return network ? networkDisplayLabel(network) : "";
    },
    [networks]
  );

  // L'initialisation ci-dessous ne doit pas être relancée par un rechargement des réseaux : elle effacerait la saisie en cours
  const getNetworkLabelByIdRef = useRef(getNetworkLabelById);
  useEffect(() => {
    getNetworkLabelByIdRef.current = getNetworkLabelById;
  }, [getNetworkLabelById]);

  // Generate defaults
  const getDefaults = createDefaultSessionForm;

  // Form State: On stocke tout dans un seul objet pour faciliter la gestion et le reset. Les champs sont tous pré-remplis pour éviter les problèmes de controlled/uncontrolled inputs.
  const [form, setForm] = useState(getDefaults());

  // Auto-remplissage depuis Home Assistant / N8N (kilométrage, SOC départ et fin, durée)
  const n8n = useN8nSessionAutofill({ form, setForm, isOpen, isLoaded, isEditing: Boolean(initialData), step });
  const { resetN8nState } = n8n;

  // RÉINITIALISATION À L'OUVERTURE : 3 scénarios
  useEffect(() => {
    if (isOpen) {
      resetN8nState();

      if (initialData) {
        // EDIT MODE
        setForm({
          ...getDefaults(), // Ensure structure
          ...initialData,
          startTime: toLocalISOString(initialData.startTime),
          // Ensure numbers are numbers
          startBatteryPercent: Number(initialData.startBatteryPercent),
          endBatteryPercent: Number(initialData.endBatteryPercent),
        });
        setNetworkInput(getNetworkLabelByIdRef.current(initialData.chargingNetworkId));
        setHasDraft(false);
        setStep("start"); // Or smart detect? Let's start at beginning for edit
      } else if (defaultValues) {
        // DUPLICATE MODE
        setForm({
          ...getDefaults(),
          ...defaultValues,
          // Nouvelle recharge : date du jour et compteur à saisir (ou à récupérer depuis N8N)
          startTime: toLocalISOString(),
          vehicleTotalKm: "",
        });
        setNetworkInput(getNetworkLabelByIdRef.current(defaultValues.chargingNetworkId));
        setHasDraft(false);
        setStep("start");
      } else {
        // NEW MODE: Check for Draft
        const savedDraft = loadSessionDraft();
        if (savedDraft) {
          const { network: _legacyNetwork, ...draftData } = savedDraft as SessionFormState & { network?: string };
          setForm({ ...getDefaults(), ...draftData });
          setNetworkInput(getNetworkLabelByIdRef.current(draftData.chargingNetworkId));
          setHasDraft(true);

          // Smart Resume: If location is set, assume we want to finish
          setStep(draftData.location && draftData.chargingNetworkId ? "end" : "start");
        } else {
          setForm(getDefaults());
          setNetworkInput("");
          setHasDraft(false);
          setStep("start");
        }
      }
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
      setNetworkInput("");
      resetN8nState();
      // Reset step on close to ensure fresh start animation next time
      setTimeout(() => setStep("start"), 300);
    }
  }, [isOpen, initialData, defaultValues, getDefaults, resetN8nState]);

  // AUTO-SAVE DRAFT
  useEffect(() => {
    if (isOpen && isLoaded && !initialData && !defaultValues && !createdSession) {
      const timeoutId = setTimeout(() => {
        // Save everything to local storage
        saveSessionDraft(form);
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [form, isOpen, isLoaded, initialData, defaultValues, createdSession]);

  // STEP 1 → STEP 2: Validation basique avant de passer à la suite
  const handleCancelClick = () => {
    setShowConfirmCancel(true);
  };

  // Confirmation de l'annulation : on efface le brouillon et on réinitialise
  const confirmCancel = () => {
    // Clear local storage logic must happen and prevent auto-save from recreating it immediately
    clearSessionDraft();
    setForm(getDefaults());
    setNetworkInput("");
    setHasDraft(false);
    setShowConfirmCancel(false);
    // Important: Close modal directly
    onClose();
  };

  const closeAfterSave = () => {
    setCreatedSession(null);
    setShowN8nImportConfirm(false);
    onClose();
  };

  const handleN8nImport = async () => {
    if (!createdSession) return;

    setIsN8nImporting(true);
    try {
      await HomeAssistantService.importChargingCurveFromN8n(createdSession);
      await onRefresh();
    } catch (error) {
      logger.error("Import N8N après création de session échoué", error);
      const reason = error instanceof Error ? error.message : "Erreur inconnue lors de l'import via webhook N8N.";
      onImportFailure(`Recharge enregistrée, mais la courbe n'a pas été importée : ${reason}`);
    } finally {
      setIsN8nImporting(false);
      closeAfterSave();
    }
  };

  // Handle le changement de lieu : on cherche une visite précédente au même endroit pour pré-remplir le réseau, la carte et le type de chargeur
  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocation = e.target.value;
    let updates: Partial<typeof form> = {};
    let matched = false;

    // Autofill depuis une visite précédente au même lieu
    if (!initialData) {
      const previousVisit = sessions.find((s) => normalizeText(s.location) === normalizeText(newLocation));
      if (previousVisit) {
        // On cherche le réseau correspondant via networkId (source de vérité)
        const linkedNetwork = previousVisit.chargingNetworkId ? networks.find((n) => n.id === previousVisit.chargingNetworkId) : null;
        updates = {
          chargingNetworkId: previousVisit.chargingNetworkId,
          paymentCard: previousVisit.paymentCard,
          chargerType: previousVisit.chargerType,
          chargerPowerKw: previousVisit.chargerPowerKw,
        };
        setNetworkInput(linkedNetwork ? networkDisplayLabel(linkedNetwork) : "");
        matched = true;
      }
    }

    setForm((prev) => ({ ...prev, location: newLocation, ...updates }));
    if (matched) {
      setAutofilled(true);
      setTimeout(() => setAutofilled(false), 3000);
    }
  };

  /**
   * Résout le chargingNetworkId depuis le texte saisi dans l'input réseau.
   * Cherche une correspondance exacte sur le label complet affiché.
   */
  const resolveNetworkFromLabel = (label: string): { chargingNetworkId?: string; chargerType: "AC" | "DC"; chargerPowerKw: number } => {
    const trimmedLabel = label.trim();
    const normalizedLabel = normalizeText(trimmedLabel);

    // Correspondance exacte sur le label "Nom - TYPE PWkW"
    const exact = networks.find((n) => normalizeText(networkDisplayLabel(n)) === normalizedLabel);
    if (exact) {
      return { chargingNetworkId: exact.id, chargerType: exact.chargerType, chargerPowerKw: exact.powerKw };
    }
    // Aucun réseau trouvé : on préserve l'ac/dc et la puissance si déjà renseignés
    return { chargingNetworkId: undefined, chargerType: form.chargerType, chargerPowerKw: form.chargerPowerKw };
  };

  const getSuggestedPaymentCard = (networkId: string): string | undefined => {
    const previousSession = sessions
      .filter((session) => session.chargingNetworkId === networkId && session.paymentCard.trim())
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())[0];
    if (previousSession) return previousSession.paymentCard;

    const network = networks.find((item) => item.id === networkId);
    const configuredCards = Array.from(
      new Set(
        (network?.pricingRules ?? [])
          .flatMap((rule) => rule.paymentMethods ?? [])
          .map((card) => card.trim())
          .filter(Boolean)
      )
    );
    return configuredCards.length === 1 ? configuredCards[0] : undefined;
  };

  const resolveNetworkForCurrentSelection = React.useCallback(
    (currentNetworkInput: string, chargingNetworkId: string | undefined, chargerType: "AC" | "DC", chargerPowerKw: number) => {
      const trimmedInput = currentNetworkInput.trim();
      const normalizedInput = normalizeText(trimmedInput);

      const selectedNetwork = chargingNetworkId ? networks.find((n) => n.id === chargingNetworkId) : null;
      if (selectedNetwork && selectedNetwork.chargerType === chargerType && selectedNetwork.powerKw === chargerPowerKw) {
        return selectedNetwork;
      }

      if (trimmedInput) {
        const exactLabelMatch = networks.find(
          (n) => normalizeText(networkDisplayLabel(n)) === normalizedInput && n.chargerType === chargerType && n.powerKw === chargerPowerKw
        );
        if (exactLabelMatch) return exactLabelMatch;
      }

      if (!trimmedInput) {
        return networks.find((n) => n.chargerType === chargerType && n.powerKw === chargerPowerKw) ?? null;
      }

      return null;
    },
    [networks]
  );

  // Dernier couple type/puissance vu par l'effet ci-dessous
  const lastChargerSelectionRef = useRef({ chargerType: form.chargerType, chargerPowerKw: form.chargerPowerKw });

  React.useEffect(() => {
    if (!isOpen) return;

    const previousSelection = lastChargerSelectionRef.current;
    lastChargerSelectionRef.current = { chargerType: form.chargerType, chargerPowerKw: form.chargerPowerKw };
    const chargerSelectionChanged = previousSelection.chargerType !== form.chargerType || previousSelection.chargerPowerKw !== form.chargerPowerKw;

    // Champ réseau vidé par l'utilisateur : on ne re-sélectionne pas automatiquement un réseau.
    // La sélection automatique par type/puissance ne se fait que lorsque ceux-ci viennent de changer.
    if (!networkInput.trim() && !chargerSelectionChanged) return;

    const matchedNetwork = resolveNetworkForCurrentSelection(networkInput, form.chargingNetworkId, form.chargerType, form.chargerPowerKw);
    if (matchedNetwork?.id && matchedNetwork.id !== form.chargingNetworkId) {
      setForm((prev) => ({ ...prev, chargingNetworkId: matchedNetwork.id }));
      setNetworkInput(networkDisplayLabel(matchedNetwork));
    }
  }, [form.chargerType, form.chargerPowerKw, form.chargingNetworkId, isOpen, networkInput, resolveNetworkForCurrentSelection]);

  // handleSubmit doit calculer les champs dérivés avant d'appeler onSubmit, pour que la session soit enregistrée avec toutes les données nécessaires (notamment consommation kWh/100km)
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const errors = validateSessionForm(form);
    if (errors.length > 0) {
      setErrorMsg(
        <ul className="list-disc pl-5 space-y-1">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      );
      return;
    }

    setLoading(true);
    try {
      const matchedNetwork = resolveNetworkForCurrentSelection(networkInput, form.chargingNetworkId, form.chargerType, form.chargerPowerKw);
      let activeNetwork = matchedNetwork ?? (form.chargingNetworkId ? networks.find((n) => n.id === form.chargingNetworkId) : null);

      // Si aucun réseau existant ne correspond au choix actuel, on crée un réseau à la volée
      if (!activeNetwork && networkInput.trim()) {
        activeNetwork = await NetworkService.addNetwork({
          name: networkInput.trim(),
          chargerType: form.chargerType,
          powerKw: form.chargerPowerKw || DEFAULT_CHARGER_POWER_KW,
          color: "#3b82f6",
          notes: "",
          sampleCount: 0,
          pricingRules: [],
          fixedOverheadMin: 4,
          lossFactor: 0.1,
          efficiencyPreRamp: 0.8,
          efficiencyPostRamp: 0.4,
          rampDownThresholdPct: 80,
        });
      }

      if (!activeNetwork) {
        setErrorMsg("Veuillez saisir un réseau de recharge.");
        setLoading(false);
        return;
      }

      const payload: Omit<ChargingSession, "id"> = {
        startTime: new Date(form.startTime).toISOString(),
        location: form.location,
        paymentCard: form.paymentCard,
        chargingNetworkId: activeNetwork.id,
        chargerPowerKw: form.chargerPowerKw || activeNetwork.powerKw || DEFAULT_CHARGER_POWER_KW,
        chargerType: form.chargerType,
        startBatteryPercent: Number(form.startBatteryPercent),
        endBatteryPercent: Number(form.endBatteryPercent),
        kwhRecharged: Number(form.kwhRecharged),
        sessionCostEur: Number(form.sessionCostEur),
        vehicleTotalKm: Math.round(Number(form.vehicleTotalKm)),
        sessionDurationMin: Math.round(Number(form.sessionDurationMin)),
        remarks: form.remarks,
      };

      const createdSessionId = await onSubmit(payload);

      if (!initialData) {
        clearSessionDraft();
        if (createdSessionId && (import.meta as ImportMeta).env.VITE_HA_WEBHOOK_URL) {
          setCreatedSession({ ...payload, id: createdSessionId });
          setShowN8nImportConfirm(true);
          return;
        }
      }
      closeAfterSave();
    } catch (error) {
      logger.error(error);
      setErrorMsg("Une erreur technique est survenue lors de l'enregistrement. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  };

  // handlePause : juste fermer le modal, la session n'est pas encore créée donc pas de risque de données incomplètes. Le brouillon est sauvegardé automatiquement, donc à la réouverture on retrouvera tout.
  const handlePause = () => {
    // Just close, useEffect handles save
    onClose();
  };

  // Handlers des étapes : une saisie manuelle invalide la valeur récupérée depuis N8N
  const handleStartTimeChange = (value: string) => {
    n8n.clearStartSessionFlags();
    setForm({ ...form, startTime: value });
  };

  const handleNetworkInputChange = (label: string) => {
    const resolved = resolveNetworkFromLabel(label);
    setNetworkInput(label);
    setForm((prev) => {
      const networkChanged = resolved.chargingNetworkId && resolved.chargingNetworkId !== prev.chargingNetworkId;
      const suggestedPaymentCard = networkChanged ? getSuggestedPaymentCard(resolved.chargingNetworkId!) : undefined;
      return {
        ...prev,
        chargingNetworkId: resolved.chargingNetworkId,
        chargerType: resolved.chargerType,
        chargerPowerKw: resolved.chargerPowerKw,
        ...(suggestedPaymentCard ? { paymentCard: suggestedPaymentCard } : {}),
      };
    });
  };

  const handleStartBatteryChange = (v: number) => {
    n8n.clearStartBatteryFlags();
    setForm({ ...form, startBatteryPercent: v });
  };

  const handleEndBatteryChange = (v: number) => {
    n8n.clearEndBatteryFlags();
    setForm({ ...form, endBatteryPercent: v });
  };

  const handleVehicleKmChange = (value: string) => {
    n8n.clearVehicleKmFlags();
    setForm((prev) => ({
      ...prev,
      vehicleTotalKm: value === "" ? "" : Number(value),
    }));
  };

  if (!isOpen) return null;

  // Chips réseau : les plus utilisés d'abord, puis les plus récemment utilisés.
  const networkUsage = new Map<string, { count: number; lastUsed: number }>();
  sessions.forEach((session) => {
    const usedNetwork = networks.find((network) => network.id === session.chargingNetworkId);
    if (!usedNetwork) return;

    const key = normalizeText(usedNetwork.name);
    const usage = networkUsage.get(key) ?? { count: 0, lastUsed: 0 };
    usage.count += 1;
    usage.lastUsed = Math.max(usage.lastUsed, new Date(session.startTime).getTime() || 0);
    networkUsage.set(key, usage);
  });

  const quickNetworkObjects = Array.from(new Map(networks.filter(isSuggestedNetwork).map((network) => [normalizeText(network.name), network])).values())
    .sort((a, b) => {
      const usageA = networkUsage.get(normalizeText(a.name)) ?? { count: 0, lastUsed: 0 };
      const usageB = networkUsage.get(normalizeText(b.name)) ?? { count: 0, lastUsed: 0 };
      return usageB.count - usageA.count || usageB.lastUsed - usageA.lastUsed || a.name.localeCompare(b.name);
    })
    .slice(0, 4);
  const quickCards = existingPaymentMethods.slice(0, 6);
  const quickPowerChips = Array.from(new Set(sessions.map((session) => session.chargerPowerKw))).sort((a, b) => a - b);
  return (
    <>
      <Modal
        layer="sheet"
        onClose={onClose}
        bottomSheetOnMobile
        ariaLabel={initialData ? "Modifier la recharge" : "Nouvelle recharge"}
        panelClassName="bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl shadow-2xl flex flex-col h-[90dvh] sm:h-auto sm:max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-10 duration-300"
      >
        {/* HEADER */}
        <AddSessionModalHeader
          step={step}
          isEditing={Boolean(initialData)}
          hasDraft={hasDraft}
          canClearDraft={Boolean(form.location || form.chargingNetworkId || hasDraft)}
          onClearDraft={handleCancelClick}
          onClose={onClose}
        />

        {/* PROGRESS BAR */}
        <div className="h-1 w-full bg-slate-100 flex">
          <div className={`h-full bg-blue-600 transition-all duration-500 ${step === "start" ? "w-1/2" : "w-full"}`}></div>
        </div>

        {/* CONTENT AREA */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-5 bg-white relative">
          <SessionStartStep
            isActive={step === "start"}
            form={form}
            setForm={setForm}
            autofilled={autofilled}
            existingLocations={existingLocations}
            existingPaymentMethods={existingPaymentMethods}
            networks={networks}
            networkInput={networkInput}
            setNetworkInput={setNetworkInput}
            networkInputRef={networkInputRef}
            quickNetworkObjects={quickNetworkObjects}
            quickCards={quickCards}
            quickPowerChips={quickPowerChips}
            onStartTimeChange={handleStartTimeChange}
            onLocationChange={handleLocationChange}
            onNetworkInputChange={handleNetworkInputChange}
            onStartBatteryChange={handleStartBatteryChange}
            onRefreshStartBattery={() => n8n.refreshStartSessionData("startBattery")}
            isFetchingStartSessionData={n8n.isFetchingStartSessionData}
            startBatteryBadge={n8n.startBatteryBadge}
            startBatteryFeedback={n8n.startBatteryN8nFeedback}
          />

          <SessionEndStep
            isActive={step === "end"}
            form={form}
            setForm={setForm}
            onEndBatteryChange={handleEndBatteryChange}
            onRefreshEndBattery={n8n.refreshEndSessionData}
            isFetchingEndSessionData={n8n.isFetchingEndSessionData}
            endBatteryBadge={n8n.endBatteryBadge}
            endBatteryFeedback={n8n.endN8nFeedback}
            onVehicleKmChange={handleVehicleKmChange}
            onRefreshVehicleKm={() => n8n.refreshStartSessionData("vehicleKm")}
            isFetchingStartSessionData={n8n.isFetchingStartSessionData}
            vehicleKmBadge={n8n.vehicleKmBadge}
            vehicleKmFeedback={n8n.vehicleKmN8nFeedback}
          />
        </div>

        {/* BOTTOM ACTION BAR */}
        <AddSessionModalActions
          step={step}
          isEditing={Boolean(initialData)}
          loading={loading}
          canContinue={Boolean(form.chargingNetworkId)}
          onPause={handlePause}
          onContinue={() => {
            if (!form.chargingNetworkId) {
              setErrorMsg("Veuillez sélectionner un réseau existant avant de continuer.");
              return;
            }
            setStep("end");
          }}
          onBack={() => setStep("start")}
          onSubmit={() => handleSubmit()}
        />
      </Modal>

      <ConfirmModal
        isOpen={showConfirmCancel}
        onClose={() => setShowConfirmCancel(false)}
        onConfirm={confirmCancel}
        title="Abandonner la saisie ?"
        message="Voulez-vous vraiment supprimer cette saisie ? Les données seront perdues."
        confirmLabel="Supprimer"
        variant="danger"
      />

      <ConfirmModal
        isOpen={!!errorMsg}
        onClose={() => setErrorMsg(null)}
        onConfirm={() => setErrorMsg(null)}
        title="Enregistrement impossible"
        message={errorMsg}
        confirmLabel="OK"
        cancelLabel={null}
        variant="danger"
      />

      <ConfirmModal
        isOpen={showN8nImportConfirm}
        onClose={closeAfterSave}
        onConfirm={handleN8nImport}
        title="Importer la courbe de recharge ?"
        message="Cette session ne contient pas encore de courbe. Voulez-vous récupérer les données de puissance et de SOC depuis N8N maintenant ?"
        confirmLabel="Importer via N8N"
        cancelLabel="Plus tard"
        variant="info"
        isLoading={isN8nImporting}
      />
    </>
  );
};
