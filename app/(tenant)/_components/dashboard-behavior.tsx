"use client";
import { useCallback } from "react";
import Behavior from "@/components/behavior";
import initializeDashboard from "@/app/(tenant)/_lib/dashboard";
import { initializeLiveDashboard } from "@/app/(tenant)/_lib/live-dashboard-navigation";
import type { Tenant } from "@/lib/tenant";

export default function PageBehavior({
  tenant,
  storeId,
}: {
  tenant: Tenant;
  storeId?: string;
}) {
  const initialize = useCallback(
    () => (storeId ? initializeLiveDashboard() : initializeDashboard(tenant)),
    [tenant.slug, tenant.name, storeId],
  );
  return <Behavior initialize={initialize} />;
}
