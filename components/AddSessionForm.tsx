import React, { useState, useEffect, useRef } from "react";
import { ChargingSession, ChargingNetwork, GlobalStats } from "../types";
import { Save, X, Loader2, MessageSquare, StopCircle, Zap, MapPin, CreditCard, ChevronRight, ChevronLeft, Trash2 } from "lucide-react";
import { DRAFT_KEY } from "../App";
import { ConfirmModal } from "./ConfirmModal";
import { RangeSlider } from "./ui/RangeSlider";
import { logger } from "../services/logger";
import { networkDisplayLabel } from "../services/sessionCalculations";
import { useMileageEstimation } from "../hooks/useMileageEstimation";

interface AddSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  lastSession: ChargingSession | null;
  initialData?: ChargingSession | null; // Used for EDITING
  defaultValues?: Partial<ChargingSession> | null; // Used for DUPLICATING
  sessions: ChargingSession[];
  existingLocations: string[];
  networks: ChargingNetwork[];
  existingPaymentMethods: string[];
  stats: GlobalStats;
  onSubmit: (session: Omit<ChargingSession, "id">) => Promise<void>;
}

// Helper: Convert Date (or UTC string) to Local ISO String (YYYY-MM-DDThh:mm)
const toLocalISOString = (dateStr?: string) => {
  const date = dateStr ? new Date(dateStr) : new Date();
  const offset = date.getTimezoneOffset() * 60000;
  const localDate = new Date(date.getTime() - offset);
  return localDate.toISOString().slice(0, 16);
};

export const AddSessionModal: React.FC<AddSessionModalProps> = ({
  isOpen,
  onClose,
  lastSession,
  initialData,
  defaultValues,
  sessions,
  existingLocations,
  networks,
  existingPaymentMethods,
  onSubmit,
  stats,
}) => {
  type SessionFormState = {
    startTime: string;
    location: string;
    paymentCard: string;
    chargingNetworkId?: string;
    chargerType: "AC" | "DC";
    chargerPowerKw: number;
    startBatteryPercent: number;
    endBatteryPercent: number;
    kwhRecharged: number | string;
    sessionCostEur: number | string;
    vehicleTotalKm: number | string;
    sessionDurationMin: number | string;
    remarks: string;
  };

  const [loading, setLoading] = useState(false);
  const [autofilled, setAutofilled] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showConfirmCancel, setShowConfirmCancel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [networkInput, setNetworkInput] = useState("");

  // STEPPER STATE: 'start' (Context, Battery Start) -> 'end' (Battery End, Cost, Odo)
  const [step, setStep] = useState<"start" | "end">("start");

  // On garde une ref de la session précédente pour les calculs et pré-remplissages, même si elle change pendant que le modal est ouvert (ex: on enregistre une session avec une date antérieure)
  const lastSessionRef = useRef(lastSession);
  const getNetworkLabelById = React.useCallback(
    (chargingNetworkId?: string) => {
      if (!chargingNetworkId) return "";
      const network = networks.find((n) => n.id === chargingNetworkId);
      return network ? networkDisplayLabel(network) : "";
    },
    [networks]
  );

  // STEP 1 → STEP 2: Validation basique avant de passer à la suite
  // Generate defaults
  const getDefaults = React.useCallback(
    (): SessionFormState => ({
      startTime: toLocalISOString(),
      location: "",
      paymentCard: "",
      chargingNetworkId: undefined as string | undefined,
      chargerType: "DC" as "AC" | "DC",
      chargerPowerKw: 0 as number,
      startBatteryPercent: 20 as number,
      endBatteryPercent: 80 as number,
      kwhRecharged: "" as number | string,
      sessionCostEur: "" as number | string,
      vehicleTotalKm: (lastSessionRef.current ? lastSessionRef.current.vehicleTotalKm : "") as number | string,
      sessionDurationMin: "" as number | string,
      remarks: "",
    }),
    []
  );

  // Form State: On stocke tout dans un seul objet pour faciliter la gestion et le reset. Les champs sont tous pré-remplis pour éviter les problèmes de controlled/uncontrolled inputs.
  const [form, setForm] = useState(getDefaults());

  // On met à jour le mileage manuellement uniquement si l'utilisateur a modifié le champ, sinon on continue de l'estimer automatiquement en fonction de l'énergie rechargée et du kilométrage précédent
  const [mileageManual, setMileageManual] = useState(false);

  // AUTO-CALCUL DU KILOMÉTRAGE basé sur l'énergie rechargée
  const estimatedMileage = useMileageEstimation({
    kwh: Number(form.kwhRecharged),
    lastMileage: lastSession?.vehicleTotalKm ?? 0,
    avgConso: stats.avgConso100km,
    enabled: !mileageManual,
  });

  // Si la session précédente change (ex: on enregistre une session avec une date antérieure), on met à jour le mileage estimé
  useEffect(() => {
    if (!estimatedMileage) return;
    if (mileageManual) return;
    if (!lastSession) return;

    setForm((prev) => ({
      ...prev,
      vehicleTotalKm: estimatedMileage,
    }));
  }, [estimatedMileage, mileageManual, lastSession]);

  // RÉINITIALISATION À L'OUVERTURE : 3 scénarios
  useEffect(() => {
    if (isOpen) {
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
        setNetworkInput(getNetworkLabelById(initialData.chargingNetworkId));
        setMileageManual(true);
        setHasDraft(false);
        setStep("start"); // Or smart detect? Let's start at beginning for edit
      } else if (defaultValues) {
        // DUPLICATE MODE
        setForm({
          ...getDefaults(),
          ...defaultValues,
        });
        setNetworkInput(getNetworkLabelById(defaultValues.chargingNetworkId));
        setMileageManual(false);
        setHasDraft(false);
        setStep("start");
      } else {
        // NEW MODE: Check for Draft
        const savedDraft = localStorage.getItem(DRAFT_KEY);
        if (savedDraft) {
          try {
            const parsed = JSON.parse(savedDraft);
            const { network: _legacyNetwork, ...draftData } = parsed as SessionFormState & { network?: string };
            setForm({ ...getDefaults(), ...draftData });
            setNetworkInput(getNetworkLabelById(draftData.chargingNetworkId));
            setMileageManual(false);
            setHasDraft(true);

            // Smart Resume: If location is set, assume we want to finish
            if (draftData.location && draftData.chargingNetworkId) {
              setStep("end");
            } else {
              setStep("start");
            }
          } catch {
            setForm(getDefaults());
            setNetworkInput("");
          }
        } else {
          setForm(getDefaults());
          setNetworkInput("");
          setMileageManual(false);
          setHasDraft(false);
          setStep("start");
        }
      }
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
      setNetworkInput("");
      // Reset step on close to ensure fresh start animation next time
      setTimeout(() => setStep("start"), 300);
    }
  }, [isOpen, initialData, defaultValues, getDefaults, getNetworkLabelById]);

  // AUTO-SAVE DRAFT
  useEffect(() => {
    if (isOpen && isLoaded && !initialData && !defaultValues) {
      const timeoutId = setTimeout(() => {
        // Save everything to local storage
        localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
      }, 500);
      return () => clearTimeout(timeoutId);
    }
  }, [form, isOpen, isLoaded, initialData, defaultValues]);

  // Si la session précédente change pendant que le modal est ouvert (ex: on enregistre une session avec une date antérieure), on met à jour le mileage de départ et ré-estime le kilométrage
  useEffect(() => {
    if (isOpen) {
      lastSessionRef.current = lastSession;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // FOCUS INPUT: Scroll pour éviter le clavier sur mobile
  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    // Use 'start' block to put input at top of view (avoiding keyboard)
    // 'scroll-mt-24' CSS class provides margin for header
    const target = e.target;
    setTimeout(() => {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 400);
  };

  // STEP 1 → STEP 2: Validation basique avant de passer à la suite
  const handleCancelClick = () => {
    setShowConfirmCancel(true);
  };

  // Confirmation de l'annulation : on efface le brouillon et on réinitialise
  const confirmCancel = () => {
    // Clear local storage logic must happen and prevent auto-save from recreating it immediately
    localStorage.removeItem(DRAFT_KEY);
    setForm(getDefaults());
    setNetworkInput("");
    setMileageManual(false);
    setHasDraft(false);
    setShowConfirmCancel(false);
    // Important: Close modal directly
    onClose();
  };

  // Handle le changement de lieu : on cherche une visite précédente au même endroit pour pré-remplir le réseau, la carte et le type de chargeur
  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newLocation = e.target.value;
    let updates: Partial<typeof form> = {};
    let matched = false;

    // Autofill depuis une visite précédente au même lieu
    if (!initialData) {
      const previousVisit = sessions.find((s) => s.location.toLowerCase() === newLocation.toLowerCase());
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
   * Cherche d'abord une correspondance exacte sur le label affiché,
   * puis une correspondance sur le nom seul (pour les chips rapides).
   */
  const resolveNetworkFromLabel = (label: string): { chargingNetworkId?: string; chargerType: "AC" | "DC"; chargerPowerKw: number } => {
    // Correspondance exacte sur le label "Nom - TYPE PWkW"
    const exact = networks.find((n) => networkDisplayLabel(n) === label);
    if (exact) {
      return { chargingNetworkId: exact.id, chargerType: exact.charger_type, chargerPowerKw: exact.power_kw };
    }
    // Correspondance sur le nom seul (chip rapide ou saisie partielle)
    const byName = networks.find((n) => n.name.toLowerCase() === label.trim().toLowerCase());
    if (byName) {
      return { chargingNetworkId: byName.id, chargerType: byName.charger_type, chargerPowerKw: byName.power_kw };
    }
    // Aucun réseau trouvé : on préserve l'ac/dc et la puissance si déjà renseignés
    return { chargingNetworkId: undefined, chargerType: form.chargerType, chargerPowerKw: form.chargerPowerKw };
  };

  // handleSubmit doit calculer les champs dérivés avant d'appeler onSubmit, pour que la session soit enregistrée avec toutes les données nécessaires (notamment consommation kWh/100km)
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      // Résolution du réseau directement depuis le state
      const linkedNetwork = form.chargingNetworkId ? networks.find((n) => n.id === form.chargingNetworkId) : null;
      if (!linkedNetwork) {
        setErrorMsg("Veuillez sélectionner un réseau existant afin d'enregistrer la session.");
        setLoading(false);
        return;
      }

      const payload: Omit<ChargingSession, "id"> = {
        startTime: new Date(form.startTime).toISOString(),
        location: form.location,
        paymentCard: form.paymentCard,
        chargingNetworkId: form.chargingNetworkId,
        chargerPowerKw: linkedNetwork.power_kw,
        chargerType: linkedNetwork.charger_type,
        startBatteryPercent: Number(form.startBatteryPercent),
        endBatteryPercent: Number(form.endBatteryPercent),
        kwhRecharged: Number(form.kwhRecharged) || 0,
        sessionCostEur: Number(form.sessionCostEur) || 0,
        vehicleTotalKm: Number(form.vehicleTotalKm) || 0,
        sessionDurationMin: Number(form.sessionDurationMin) || 0,
        remarks: form.remarks,
      };

      await onSubmit(payload);

      if (!initialData) {
        localStorage.removeItem(DRAFT_KEY);
      }
      onClose();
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

  if (!isOpen) return null;

  // Added scroll-mt-24 for better visibility when scrolled to top
  const inputClass =
    "w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none text-slate-800 text-base font-medium transition-all shadow-sm scroll-mt-24";
  const labelClass = "block text-xs font-bold text-slate-500 mb-1.5 ml-1 uppercase tracking-wide";

  // SUGGESTION CHIPS — 4 réseaux uniques par nom
  const quickNetworkObjects = networks
    .filter((n, i, arr) => arr.findIndex((x) => x.name === n.name) === i)
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 4);
  const quickCards = existingPaymentMethods.slice(0, 3);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200">
      {/* MAIN MODAL CONTAINER */}
      <div className="bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl shadow-2xl flex flex-col h-[90dvh] sm:h-auto sm:max-h-[90vh] overflow-hidden animate-in slide-in-from-bottom-10 duration-300">
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 z-20">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-0.5">
              {initialData ? "Modification" : hasDraft ? "Reprise session" : "Nouvelle recharge"}
            </span>
            <h3 className="text-xl font-bold text-slate-900 leading-none">{step === "start" ? "Début de charge" : "Fin de charge"}</h3>
          </div>

          <div className="flex gap-2">
            {!initialData && (form.location || form.chargingNetworkId || hasDraft) && (
              <button
                type="button"
                onClick={handleCancelClick}
                className="p-2 text-red-400 hover:text-red-600 bg-red-50 hover:bg-red-100 rounded-full transition-colors"
                title="Supprimer la saisie"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            <button onClick={onClose} className="p-2 bg-slate-100 rounded-full hover:bg-slate-200 text-slate-600 transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* PROGRESS BAR */}
        <div className="h-1 w-full bg-slate-100 flex">
          <div className={`h-full bg-blue-600 transition-all duration-500 ${step === "start" ? "w-1/2" : "w-full"}`}></div>
        </div>

        {/* CONTENT AREA */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-5 bg-white relative">
          {/* STEP 1: START */}
          <div className={`space-y-6 transition-all duration-300 ${step === "start" ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-full hidden"}`}>
            {/* Date & Time */}
            <div>
              <label className={labelClass}>Date & Heure début</label>
              <input
                type="datetime-local"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                onFocus={handleInputFocus}
                className={inputClass}
              />
            </div>

            {/* Location */}
            <div className="relative">
              <label className={labelClass}>
                Lieu
                {autofilled && <span className="ml-2 text-blue-600 animate-pulse text-[10px] bg-blue-50 px-1.5 py-0.5 rounded">Auto-complété</span>}
              </label>
              <div className="relative">
                <MapPin className="absolute left-3 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  list="locs"
                  placeholder="Ex: Aire de Mornas..."
                  value={form.location}
                  onChange={handleLocationChange}
                  onFocus={handleInputFocus}
                  className={`${inputClass} pl-10 pr-10`}
                  autoComplete="off"
                />
                {form.location && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, location: "" })}
                    className="absolute right-3 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <datalist id="locs">
                  {existingLocations.map((l, i) => (
                    <option key={i} value={l} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Network & Card Group */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Réseau</label>
                <div className="relative">
                  <input
                    type="text"
                    list="nets"
                    placeholder="Tesla..."
                    value={networkInput}
                    onChange={(e) => {
                      const label = e.target.value;
                      const resolved = resolveNetworkFromLabel(label);
                      setNetworkInput(label);
                      setForm((prev) => ({
                        ...prev,
                        chargingNetworkId: resolved.chargingNetworkId,
                        chargerType: resolved.chargerType,
                        chargerPowerKw: resolved.chargerPowerKw,
                      }));
                    }}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pr-10`}
                  />
                  {networkInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setNetworkInput("");
                        setForm({ ...form, chargingNetworkId: undefined });
                      }}
                      className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {/* Datalist : affiche "Nom - TYPE PWkW" comme valeur sélectionnable */}
                <datalist id="nets">
                  {networks.map((n) => (
                    <option key={n.id} value={networkDisplayLabel(n)} />
                  ))}
                </datalist>
                {/* Quick Chips : sélectionne le réseau ET stocke chargingNetworkId */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {quickNetworkObjects.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setNetworkInput(networkDisplayLabel(n));
                        setForm((prev) => ({
                          ...prev,
                          chargingNetworkId: n.id,
                          chargerType: n.charger_type,
                          chargerPowerKw: n.power_kw,
                        }));
                      }}
                      className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100"
                    >
                      {n.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass}>Carte Paiement</label>
                <div className="relative">
                  <input
                    type="text"
                    list="cards"
                    placeholder="Carte..."
                    value={form.paymentCard}
                    onChange={(e) => setForm({ ...form, paymentCard: e.target.value })}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pr-10`}
                  />
                  {form.paymentCard && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, paymentCard: "" })}
                      className="absolute right-2 top-3.5 text-slate-300 hover:text-slate-500 p-1 rounded-full transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <datalist id="cards">
                  {existingPaymentMethods.map((c, i) => (
                    <option key={i} value={c} />
                  ))}
                </datalist>
                {/* Quick Chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {quickCards.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm({ ...form, paymentCard: c })}
                      className="text-[10px] bg-slate-50 border border-slate-200 px-2 py-1 rounded-full text-slate-600 active:bg-blue-100"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Charger Tech */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <label className={labelClass}>Type de borne & Puissance</label>
              <div className="flex gap-4 items-center">
                <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, chargerType: "AC" })}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.chargerType === "AC" ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:bg-slate-50"}`}
                  >
                    AC
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, chargerType: "DC" })}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${form.chargerType === "DC" ? "bg-amber-500 text-white shadow" : "text-slate-500 hover:bg-slate-50"}`}
                  >
                    DC
                  </button>
                </div>
                <div className="relative flex-1">
                  <input
                    type="number"
                    placeholder="Puissance"
                    value={form.chargerPowerKw}
                    onChange={(e) => {
                      setForm({ ...form, chargerPowerKw: e.target.value });
                    }}
                    onFocus={handleInputFocus}
                    className={`${inputClass} text-center font-bold`}
                  />
                  <span className="absolute right-3 top-1 text-slate-400 text-xs font-medium">kW</span>
                </div>
              </div>
            </div>

            {/* Battery Slider */}
            <div className="pt-2 pb-4">
              <RangeSlider
                label="Batterie Départ"
                value={form.startBatteryPercent}
                onChange={(v: number) => setForm({ ...form, startBatteryPercent: v })}
                variant="slate"
              />
            </div>
          </div>

          {/* STEP 2: END */}
          <div className={`space-y-6 transition-all duration-300 ${step === "end" ? "opacity-100 translate-x-0" : "opacity-0 translate-x-full hidden"}`}>
            {/* Battery Slider End */}
            <div className="pt-2 pb-6">
              <RangeSlider
                label="Batterie Fin"
                value={form.endBatteryPercent}
                min={form.startBatteryPercent} // Constraint
                onChange={(v: number) => setForm({ ...form, endBatteryPercent: v })}
                variant="emerald"
              />
            </div>

            {/* Grid Inputs */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Énergie</label>
                <div className="relative">
                  <Zap className="absolute left-3 top-3.5 w-5 h-5 text-amber-500" />
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={form.kwhRecharged}
                    onChange={(e) => {
                      setForm({ ...form, kwhRecharged: e.target.value });
                    }}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pl-10`}
                  />
                  <span className="absolute right-3 top-1 text-slate-400 text-xs font-bold">kWh</span>
                </div>
              </div>
              <div>
                <label className={labelClass}>Coût</label>
                <div className="relative">
                  <CreditCard className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={form.sessionCostEur}
                    onChange={(e) => setForm({ ...form, sessionCostEur: e.target.value })}
                    onFocus={handleInputFocus}
                    className={`${inputClass} pl-10`}
                  />
                  <span className="absolute right-3 top-1 text-slate-400 text-xs font-bold">€</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Durée (min)</label>
                <input
                  type="number"
                  placeholder="min"
                  value={form.sessionDurationMin}
                  onChange={(e) => {
                    setForm({ ...form, sessionDurationMin: e.target.value });
                  }}
                  onFocus={handleInputFocus}
                  className={inputClass}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5 ml-1">
                  <label className={labelClass + " mb-0 ml-0"}>Kilométrage</label>

                  <div className="flex items-center gap-2">
                    {/* Badge état */}
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${mileageManual ? "bg-slate-200 text-slate-600" : "bg-blue-50 text-blue-600"}`}
                    >
                      {mileageManual ? (
                        <button type="button" onClick={() => setMileageManual(false)}>
                          Recalculer
                        </button>
                      ) : (
                        "Auto"
                      )}
                    </span>
                  </div>
                </div>

                <input
                  type="number"
                  placeholder="Total"
                  value={form.vehicleTotalKm}
                  onChange={(e) => {
                    setMileageManual(true);

                    setForm((prev) => ({
                      ...prev,
                      vehicleTotalKm: Number(e.target.value),
                    }));
                  }}
                  onFocus={handleInputFocus}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Remarks */}
            <div>
              <label className={labelClass}>Remarque</label>
              <div className="relative">
                <MessageSquare className="absolute left-3 top-3.5 w-5 h-5 text-slate-300" />
                <textarea
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  onFocus={handleInputFocus}
                  className={`${inputClass} pl-10 resize-none`}
                  placeholder="..."
                />
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM ACTION BAR */}
        <div className="p-4 bg-white border-t border-slate-100 flex gap-3 shrink-0 pb-6 sm:pb-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-20">
          {step === "start" ? (
            <>
              <button
                type="button"
                onClick={handlePause}
                className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <StopCircle className="w-5 h-5" />
                Pause
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!form.chargingNetworkId) {
                    setErrorMsg("Veuillez sélectionner un réseau existant avant de continuer.");
                    return;
                  }
                  setStep("end");
                }}
                disabled={!form.chargingNetworkId}
                className="flex-1 py-4 rounded-xl font-bold text-white bg-blue-600 shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Suivant
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep("start")}
                className="w-14 py-4 rounded-xl font-bold text-slate-500 bg-white border border-slate-200 hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              {/* BUTTON PAUSE (VISIBLE STEP 2) */}
              {!initialData && (
                <button
                  type="button"
                  onClick={handlePause}
                  className="flex-1 py-4 rounded-xl font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                  title="Mettre en pause"
                >
                  <StopCircle className="w-5 h-5" />
                  Pause
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={loading}
                className="flex-1 py-4 rounded-xl font-bold text-white bg-emerald-600 shadow-lg shadow-emerald-200 hover:bg-emerald-700 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                Terminer
              </button>
            </>
          )}
        </div>
      </div>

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
        title="Erreur"
        message={errorMsg}
        confirmLabel="OK"
        cancelLabel={null}
        variant="danger"
      />
    </div>
  );
};
