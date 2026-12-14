// Refuse to run against a live Firebase project.
const assert = require("node:assert/strict");
assert.equal(process.env.GCLOUD_PROJECT, "demo-cardap-test");
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8180");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const {
  getFirestore,
  Timestamp,
  AggregateField,
} = require("firebase-admin/firestore");
const { createRequire } = require("node:module");
const functionsRequire = createRequire(
  require.resolve("../firebase/employee-access/package.json"),
);
const { HttpsError } = functionsRequire("firebase-functions/v2/https");
const {
  createDashboardOverview,
} = require("../firebase/employee-access/dashboard-overview.cjs");
const { createCheckout } = require("../firebase/employee-access/checkout.cjs");
const {
  createTenantOrders,
} = require("../firebase/employee-access/tenant-orders.cjs");
(async () => {
  const app = initializeApp({ projectId: "demo-cardap-test" });
  const db = getFirestore(app),
    storeId = "overview-emulator-owner",
    now = Date.parse("2026-12-03T15:00:00Z");
  try {
    const tenant = db.doc(`tenants/${storeId}`),
      orders = db.collection(`tenants/${storeId}/orders`);
    const batch = db.batch();
    batch.set(tenant, {
      ownerUid: storeId,
      name: "Piloto emulado",
      slug: "overview-piloto",
      status: "active",
      receivingOrders: true,
      acceptsDelivery: true,
      acceptsPickup: true,
      deliveryFeeCents: 590,
      asaasWalletId: "wallet-emulator-only",
    });
    for (let i = 0; i < 125; i++)
      batch.set(orders.doc(`seed-${i}`), {
        storeId,
        status: "done",
        total: 1000,
        customer: "Cliente de teste",
        items: "Prato",
        createdAt: Timestamp.fromMillis(now - i * 1000),
      });
    batch.set(orders.doc("cancelled"), {
      storeId,
      status: "cancelled",
      total: 500,
      customer: "Cliente de teste",
      items: "Prato",
      createdAt: Timestamp.fromMillis(now),
    });
    batch.set(orders.doc("old"), {
      storeId,
      status: "preparing",
      total: 100,
      customer: "Cliente de teste",
      items: "Prato",
      createdAt: Timestamp.fromMillis(now - 86400000),
    });
    batch.set(orders.doc("foreign"), {
      storeId: "other",
      status: "new",
      total: 999999,
      customer: "Outra loja",
      items: "Prato",
      createdAt: Timestamp.fromMillis(now),
    });
    batch.set(db.doc("tenantDomains/overview-piloto"), { tenantId: storeId });
    batch.set(db.doc(`tenants/${storeId}/categories/food`), {
      storeId,
      name: "Pratos",
    });
    batch.set(db.doc(`tenants/${storeId}/products/burger`), {
      storeId,
      available: true,
      categoryId: "food",
      name: "Prato do piloto",
      priceCents: 2500,
    });
    await batch.commit();
    const overview = createDashboardOverview({
      db,
      HttpsError,
      aggregateFields: AggregateField,
      now: () => now,
    });
    const request = { auth: { uid: storeId }, data: { storeId } };
    const before = await overview(request);
    assert.equal(before.todayOrders, 126);
    assert.equal(before.orderValueCents, 125000);
    assert.equal(before.active.preparing, 1);
    assert.equal(before.active.new, 0);
    assert.equal(before.recent.length, 3);
    await assert.rejects(overview({ ...request, auth: { uid: "other" } }), {
      code: "permission-denied",
    });
    const timestamp = () => Timestamp.fromMillis(now + 1);
    const checkout = createCheckout({
      db,
      HttpsError,
      timestamp,
      now: () => now,
      pixEnabled: () => false,
    });
    const input = {
      slug: "overview-piloto",
      requestId: "pilot-emulator-idempotent-request",
      fulfillment: "delivery",
      payment: "cash",
      customer: {
        name: "Cliente do piloto",
        phone: "11999990000",
        address: "Rua de teste, 10",
        cpf: "52998224725",
      },
      items: [{ productId: "burger", quantity: 1, groups: [], parts: [] }],
      notes: "Teste no emulador",
    };
    const call = async (action, values = {}) =>
      checkout.handler({
        data: { ...input, ...values, action },
        rawRequest: { ip: "127.0.0.1" },
      });
    const quote = await call("quote");
    const receipt = await call("create", { pricingHash: quote.pricingHash });
    const repeated = await call("create", { pricingHash: quote.pricingHash });
    assert.equal(receipt.id, repeated.id);
    const operations = createTenantOrders({ db, HttpsError, timestamp });
    const operation = async (action, fields) =>
      operations.handler({
        auth: { uid: storeId },
        data: { storeId, action, ...fields },
      });
    let expected = "new";
    for (const target of ["preparing", "delivery", "done"]) {
      await operation("transition", { orderId: receipt.id, expected, target });
      expected = target;
    }
    await operation("confirmPayment", { orderId: receipt.id, confirmed: true });
    const after = await overview(request);
    assert.equal(after.todayOrders, 127);
    assert.equal(after.orderValueCents, 128090);
    assert.equal(
      (await orders.doc(receipt.id).get()).data().paymentStatus,
      "paid",
    );
    assert.equal(
      (await db.collection(`tenants/${storeId}/printJobs`).get()).size,
      1,
    );
    console.log(
      "PASS: real Firestore aggregation beyond 50 orders; tenant isolation; checkout → idempotent retry → acceptance → delivery → completion → payment confirmation → single print job → dashboard totals.",
    );
  } finally {
    await db.recursiveDelete(db.doc(`tenants/${storeId}`));
    await db.doc("tenantDomains/overview-piloto").delete();
    await deleteApp(app);
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
