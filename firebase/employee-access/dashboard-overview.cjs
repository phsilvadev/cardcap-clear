const ACTIVE = ["new", "preparing", "delivery"];
const VALID = [...ACTIVE, "done", "cancelled"];
function businessDay(time) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(time)
      .map((part) => [part.type, part.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  // São Paulo uses UTC-03, without daylight saving since 2019.
  const start = Date.parse(`${date}T00:00:00-03:00`);
  return { date, start, end: start + 86400000 };
}
function createDashboardOverview({
  db,
  HttpsError,
  aggregateFields,
  now = Date.now,
}) {
  return async ({ auth, data = {} }) => {
    if (!auth)
      throw new HttpsError(
        "unauthenticated",
        "Entre com a conta do proprietário.",
      );
    const { storeId } = data;
    if (
      typeof storeId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(storeId) ||
      auth.uid !== storeId
    )
      throw new HttpsError(
        "permission-denied",
        "Você não tem acesso a este restaurante.",
      );
    const tenant = (await db.doc(`tenants/${storeId}`).get()).data();
    if (
      !tenant ||
      tenant.ownerUid !== auth.uid ||
      !["pending", "configured", "active"].includes(tenant.status)
    )
      throw new HttpsError(
        "permission-denied",
        "Cadastro da loja indisponível.",
      );
    const time = now(),
      day = businessDay(time);
    const base = {
      date: day.date,
      timeZone: "America/Sao_Paulo",
      updatedAt: time,
      todayOrders: 0,
      orderValueCents: 0,
      averageCents: 0,
      active: { new: 0, preparing: 0, delivery: 0 },
      recent: [],
    };
    if (tenant.status === "pending") return base;
    const orders = db
      .collection(`tenants/${storeId}/orders`)
      .where("storeId", "==", storeId);
    const today = orders
      .where("createdAt", ">=", new Date(day.start))
      .where("createdAt", "<", new Date(day.end));
    const [count, value, recent, ...active] = await Promise.all([
      today.count().get(),
      today
        .where("status", "in", [...ACTIVE, "done"])
        .aggregate({
          count: aggregateFields.count(),
          total: aggregateFields.sum("total"),
        })
        .get(),
      orders.orderBy("createdAt", "desc").limit(3).get(),
      ...ACTIVE.map((status) =>
        orders.where("status", "==", status).count().get(),
      ),
    ]);
    const amount = value.data();
    const result = {
      ...base,
      todayOrders: count.data().count,
      orderValueCents: amount.total,
      averageCents: amount.count ? Math.round(amount.total / amount.count) : 0,
      active: Object.fromEntries(
        ACTIVE.map((status, index) => [status, active[index].data().count]),
      ),
      recent: recent.docs.map((doc) => {
        const order = doc.data(),
          createdAt = order.createdAt?.toMillis?.();
        if (
          !VALID.includes(order.status) ||
          typeof order.customer !== "string" ||
          typeof order.items !== "string" ||
          !Number.isSafeInteger(order.total) ||
          order.total < 0 ||
          !Number.isFinite(createdAt)
        )
          throw new HttpsError(
            "failed-precondition",
            "Existem pedidos com dados incompletos. Confira os pedidos da loja.",
          );
        return {
          id: doc.id,
          customer: order.customer,
          items: order.items,
          total: order.total,
          status: order.status,
          createdAt,
          ...(order.fulfillment ? { fulfillment: order.fulfillment } : {}),
        };
      }),
    };
    if (
      ![
        result.todayOrders,
        result.orderValueCents,
        result.averageCents,
        ...Object.values(result.active),
      ].every((value) => Number.isSafeInteger(value) && value >= 0)
    )
      throw new HttpsError(
        "failed-precondition",
        "Não foi possível conferir os totais dos pedidos.",
      );
    return result;
  };
}
module.exports = { businessDay, createDashboardOverview };
