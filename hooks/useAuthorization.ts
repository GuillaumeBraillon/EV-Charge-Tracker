import { useCallback, useEffect, useState } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "../services/supabaseClient";
import { logger } from "../services/logger";

/** Violation d'unicité : la ligne existe déjà (deux vérifications simultanées). */
const UNIQUE_VIOLATION_CODE = "23505";

/**
 * Hook vérifiant si l'utilisateur connecté est autorisé via la whitelist.
 * `error` signale une vérification impossible (panne réseau) : à distinguer d'un accès refusé (`isAuthorized === false`).
 */
export const useAuthorization = (session: Session | null) => {
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Valeurs simples : un rafraîchissement du jeton change l'objet session, mais ne relance pas la vérification
  const email = session?.user?.email ?? null;
  const metadata = session?.user?.user_metadata;
  const name: string | null = metadata?.full_name || metadata?.name || null;
  const avatarUrl: string | null = metadata?.avatar_url || metadata?.picture || null;

  useEffect(() => {
    setIsAuthorized(null);
    setError(null);
    setLoading(true);
    if (!email) return;

    let isCancelled = false;

    const checkAuthorization = async () => {
      const { data, error: readError } = await supabase.from("authorized_users").select("email, is_allowed").eq("email", email).maybeSingle();
      if (readError) throw readError;

      // Utilisateur inconnu : demande d'accès créée, en attente de validation
      if (!data) {
        const { error: insertError } = await supabase
          .from("authorized_users")
          .insert({ email, name, avatar_url: avatarUrl, is_allowed: false, added_at: new Date().toISOString() });
        if (insertError && insertError.code !== UNIQUE_VIOLATION_CODE) logger.error("Création de la demande d'accès échouée", insertError);
        return false;
      }

      if (data.is_allowed !== true) return false;

      const { error: updateError } = await supabase
        .from("authorized_users")
        .update({ last_login_at: new Date().toISOString(), name, avatar_url: avatarUrl })
        .eq("email", email);
      // Sans conséquence sur l'accès : simple information de connexion
      if (updateError) logger.error("Mise à jour de la dernière connexion échouée", updateError);
      return true;
    };

    checkAuthorization()
      .then((authorized) => {
        if (!isCancelled) setIsAuthorized(authorized);
      })
      .catch((err: unknown) => {
        logger.error("Authorization check error:", err);
        if (!isCancelled) setError("Erreur lors de la vérification de vos autorisations.");
      })
      .finally(() => {
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [email, name, avatarUrl, attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return { isAuthorized, loading, error, retry };
};
