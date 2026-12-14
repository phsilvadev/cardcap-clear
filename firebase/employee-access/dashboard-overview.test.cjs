const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  businessDay,
  createDashboardOverview,
} = require("./dashboard-overview.cjs");
class HttpsError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const time = Date.parse("2026-12-03T15:00:00Z");
function fixture({
  tenant = { ownerUid: "owner", status: "active" },
  rows = [],
  rejected = false,
} = {}) {
  const queries = [];
  const timestamp = (value) => ({ toMillis: () => value });
  const doc = (row, index) => ({
    id: String(index),
    data: () => ({
      storeId: "owner",
      status: "new",
      total: 1000,
      customer: "Cliente",
      items: "Prato",
      ...row,
      createdAt: timestamp(row.createdAt ?? time),
    }),
  });
  const records = rows.map(doc);
  const scalar = (value) =>
    value?.toMillis?.() ?? (value instanceof Date ? value.getTime() : value);
  function query(filters = [], max = Infinity, sorted = false) {
    const matches = () =>
      records.filter((record) =>
        filters.every(([key, op, value]) => {
          const actual = scalar(record.data()[key]);
          if (op === "in") return value.includes(actual);
          if (op === ">=") return actual >= scalar(value);
          if (op === "<") return actual < scalar(value);
          return actual === value;
        }),
      );
    const aggregate = (fields) => ({
      get: async () => {
        if (rejected) throw new Error("missing index");
        assert.equal(max, Infinity, "totals must not inherit pagination");
        queries.push({ filters, aggregate: true });
        const data = Object.fromEntries(
          Object.entries(fields).map(([key, field]) => [
            key,
            field === "count"
              ? matches().length
              : matches().reduce(
                  (sum, record) => sum + record.data()[field.sum],
                  0,
                ),
          ]),
        );
        return { data: () => data };
      },
    });
    return {
      where: (...filter) => query([...filters, filter], max, sorted),
      orderBy: (key, direction) => {
        assert.equal(key, "createdAt");
        assert.equal(direction, "desc");
        return query(filters, max, true);
      },
      limit: (value) => query(filters, value, sorted),
      count: () => aggregate({ count: "count" }),
      aggregate,
      get: async () => {
        queries.push({ filters, max });
        const list = matches();
        if (sorted)
          list.sort(
            (a, b) =>
              b.data().createdAt.toMillis() - a.data().createdAt.toMillis(),
          );
        return { docs: list.slice(0, max) };
      },
    };
  }
  const handler = createDashboardOverview({
    HttpsError,
    now: () => time,
    aggregateFields: { count: () => "count", sum: (field) => ({ sum: field }) },
    db: {
      doc: (path) => {
        assert.equal(path, "tenants/owner");
        return { get: async () => ({ data: () => tenant }) };
      },
      collection: (path) => {
        assert.equal(path, "tenants/owner/orders");
        return query();
      },
    },
  });
  return {
    queries,
    call: (uid = "owner", data = { storeId: "owner" }) =>
      handler({ auth: uid ? { uid } : undefined, data }),
  };
}
test("dia comercial usa Brasília inclusive na virada do dia e do ano", () => {
  assert.equal(
    businessDay(Date.parse("2027-01-01T02:59:59Z")).date,
    "2026-12-31",
  );
  const day = businessDay(Date.parse("2027-01-01T03:00:00Z"));
  assert.equal(day.date, "2027-01-01");
  assert.equal(day.end - day.start, 86400000);
});
test("resumo vazio retorna zero sem dados demonstrativos", async () => {
  const result = await fixture().call();
  assert.equal(result.todayOrders, 0);
  assert.equal(result.orderValueCents, 0);
  assert.deepEqual(result.recent, []);
  assert.deepEqual(result.active, { new: 0, preparing: 0, delivery: 0 });
});
test("totaliza além da primeira página e restringe recentes a três", async () => {
  const f = fixture({
    rows: Array.from({ length: 125 }, (_, i) => ({
      total: 100 + i,
      status: "done",
      createdAt: time - i * 1000,
    })),
  });
  const result = await f.call();
  assert.equal(result.todayOrders, 125);
  assert.equal(result.orderValueCents, 20250);
  assert.equal(result.averageCents, 162);
  assert.equal(result.recent.length, 3);
  assert.equal(f.queries.filter((query) => query.aggregate).length, 5);
});
test("separa total do dia de pedidos antigos em andamento e exclui cancelados do valor", async () => {
  const day = businessDay(time);
  const result = await fixture({
    rows: [
      { createdAt: day.start - 1, status: "preparing", total: 9000 },
      {
        createdAt: day.start,
        status: "new",
        total: 1000,
        paymentStatus: "due_on_fulfillment",
      },
      { status: "done", total: 3000, paymentStatus: "paid" },
      { status: "cancelled", total: 5000 },
      { createdAt: day.end, status: "done", total: 7000 },
    ],
  }).call();
  assert.equal(result.todayOrders, 3);
  assert.equal(result.orderValueCents, 4000);
  assert.equal(result.averageCents, 2000);
  assert.deepEqual(result.active, { new: 1, preparing: 1, delivery: 0 });
});
test("isola restaurante e não retorna endereço, telefone ou dados financeiros privados", async () => {
  const result = await fixture({
    rows: [
      { storeId: "other", total: 9999 },
      { phone: "secret-phone", address: "secret-address", cpf: "secret-cpf" },
    ],
  }).call();
  assert.equal(result.todayOrders, 1);
  assert.equal(result.orderValueCents, 1000);
  assert(!JSON.stringify(result).includes("secret-"));
});
test("somente proprietário de loja disponível pode consultar", async () => {
  const f = fixture();
  await assert.rejects(f.call(null), { code: "unauthenticated" });
  await assert.rejects(f.call("other"), { code: "permission-denied" });
  await assert.rejects(f.call("owner", { storeId: "../owner" }), {
    code: "permission-denied",
  });
  for (const tenant of [
    null,
    { ownerUid: "other", status: "active" },
    { ownerUid: "owner", status: "suspended" },
  ])
    await assert.rejects(fixture({ tenant }).call(), {
      code: "permission-denied",
    });
});
test("cadastro pendente mantém checklist e não consulta pedidos operacionais", async () => {
  const f = fixture({ tenant: { ownerUid: "owner", status: "pending" } });
  const result = await f.call();
  assert.equal(result.todayOrders, 0);
  assert.equal(f.queries.length, 0);
});
test("falha de consulta e dados inválidos não viram resumo fictício ou zero", async () => {
  await assert.rejects(fixture({ rejected: true }).call(), /missing index/);
  await assert.rejects(fixture({ rows: [{ total: -5 }] }).call(), {
    code: "failed-precondition",
  });
});
