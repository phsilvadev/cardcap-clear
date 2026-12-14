"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { onIdTokenChanged } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { getFirebaseAuth, getFirebaseFunctions } from "@/lib/firebase/client";
import type { DashboardOverviewData } from "@/lib/orders/overview";
import { useStoreSettings } from "../_components/settings/store-settings-provider";
export function useDashboardOverview(storeId: string) {
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { data: profile } = useStoreSettings();
  const generation = useRef(0),
    active = useRef(false),
    pending = useRef<number | null>(null),
    lastAttempt = useRef(0);
  const refresh = useCallback(
    async (force = false) => {
      if (
        !active.current ||
        document.visibilityState === "hidden" ||
        document.getElementById("view-overview")?.hidden ||
        pending.current !== null ||
        (!force && Date.now() - lastAttempt.current < 15000)
      )
        return;
      const version = generation.current;
      pending.current = version;
      lastAttempt.current = Date.now();
      setLoading(true);
      try {
        const response = await httpsCallable<
          { storeId: string },
          DashboardOverviewData
        >(
          getFirebaseFunctions(),
          "tenantDashboardOverview",
        )({ storeId });
        if (!active.current || generation.current !== version) return;
        setData(response.data);
        setError("");
      } catch {
        if (active.current && generation.current === version)
          setError(
            "Não foi possível atualizar o resumo. Confira a conexão e tente novamente.",
          );
      } finally {
        if (pending.current === version) pending.current = null;
        if (generation.current === version) setLoading(false);
      }
    },
    [storeId],
  );
  useEffect(() => {
    const stop = onIdTokenChanged(getFirebaseAuth(), (user) => {
      generation.current++;
      pending.current = null;
      active.current = user?.uid === storeId;
      setData(null);
      setError("");
      setLoading(active.current);
      lastAttempt.current = 0;
      if (active.current) void refresh(true);
      else
        setError("Entre com a conta do proprietário para consultar o resumo.");
    });
    const update = () => {
      void refresh();
    };
    const changed = () => {
      void refresh(true);
    };
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    window.addEventListener("cardap:dashboard-view", update);
    window.addEventListener("cardap:orders-updated", changed);
    document.addEventListener("visibilitychange", update);
    return () => {
      active.current = false;
      generation.current++;
      pending.current = null;
      stop();
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("cardap:dashboard-view", update);
      window.removeEventListener("cardap:orders-updated", changed);
      document.removeEventListener("visibilitychange", update);
    };
  }, [storeId, refresh]);
  useEffect(() => {
    void refresh(true);
  }, [profile?.status, refresh]);
  return { data, error, loading, refresh: () => refresh(true) };
}
