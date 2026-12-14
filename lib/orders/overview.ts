export type DashboardOverviewData = {
  date: string;
  timeZone: string;
  updatedAt: number;
  todayOrders: number;
  orderValueCents: number;
  averageCents: number;
  active: { new: number; preparing: number; delivery: number };
  recent: {
    id: string;
    customer: string;
    items: string;
    total: number;
    status: "new" | "preparing" | "delivery" | "done" | "cancelled";
    createdAt: number;
    fulfillment?: "delivery" | "pickup";
  }[];
};
