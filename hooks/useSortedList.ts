import { useCallback, useMemo, useState } from "react";

export type SortDirection = "asc" | "desc";

export interface SortConfig<K extends string> {
  key: K;
  direction: SortDirection;
}

/** Valeur de tri de chaque clé. Doit être une référence stable (constante de module). */
export type SortValueGetters<T, K extends string> = Record<K, (item: T) => string | number>;

/**
 * Liste triée selon une clé et un sens. Choisir la clé déjà active inverse le sens,
 * une nouvelle clé commence en ordre décroissant.
 */
export const useSortedList = <T, K extends string>(items: T[], getters: SortValueGetters<T, K>, initial: SortConfig<NoInfer<K>>) => {
  const [sortConfig, setSortConfig] = useState<SortConfig<K>>(initial);

  const changeSort = useCallback((key: K) => {
    setSortConfig((current) => ({ key, direction: current.key === key && current.direction === "desc" ? "asc" : "desc" }));
  }, []);

  const sorted = useMemo(() => {
    const getValue = getters[sortConfig.key];
    const factor = sortConfig.direction === "asc" ? 1 : -1;
    return [...items].sort((a, b) => {
      const valA = getValue(a);
      const valB = getValue(b);
      if (valA < valB) return -factor;
      if (valA > valB) return factor;
      return 0;
    });
  }, [getters, items, sortConfig]);

  return { sorted, sortConfig, changeSort };
};
