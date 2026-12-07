/**
 * Génère un identifiant unique côté client (règles tarifaires, toasts…).
 *
 * `crypto.randomUUID()` n'existe que dans un contexte sécurisé (HTTPS ou localhost) :
 * en dev via l'IP locale (http://192.168.x.x:3000), on se rabat sur `crypto.getRandomValues`.
 */
export const generateId = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};
