/**
 * Utilitaire de logging conditionnel
 *
 * Niveaux de logs :
 * - log/warn : uniquement en développement (DEV)
 * - error : toujours actif (monitoring)
 */

// Safely access import.meta.env for environments where it might not be defined
const env: Record<string, string | boolean | undefined> = (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env ?? {};

const isDev = env.DEV ?? false;

export const logger = {
  /**
   * Logs standards (uniquement en dev)
   */
  log: (...args: unknown[]) => {
    if (isDev) console.log(...args); // eslint-disable-line no-console
  },

  /**
   * Warnings (uniquement en dev)
   */
  warn: (...args: unknown[]) => {
    if (isDev) console.warn(...args);
  },

  /**
   * Erreurs (toujours affichées pour monitoring)
   */
  error: (...args: unknown[]) => {
    console.error(...args);
  },
};
