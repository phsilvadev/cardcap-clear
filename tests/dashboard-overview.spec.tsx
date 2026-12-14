import React from "react";
import fs from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { test, expect } from "@playwright/test";
import { DashboardOverviewView } from "../app/(tenant)/_components/dashboard/live-dashboard-overview";
import DashboardContent from "../app/(tenant)/_components/dashboard";
import type { DashboardOverviewData } from "../lib/orders/overview";
const summary: DashboardOverviewData = {
  date: "2026-12-03",
  timeZone: "America/Sao_Paulo",
  updatedAt: Date.parse("2026-12-03T15:00:00Z"),
  todayOrders: 125,
  orderValueCents: 20250,
  averageCents: 162,
  active: { new: 52, preparing: 4, delivery: 2 },
  recent: [
    {
      id: "order-real-1",
      customer: "Cliente do restaurante",
      items: "Prato do dia",
      total: 2500,
      status: "new",
      createdAt: Date.parse("2026-12-03T14:00:00Z"),
    },
  ],
};
const props = {
  storeId: "owner",
  loading: false,
  error: "",
  refresh: async () => {},
};
const css =
  fs.readFileSync("app/globals.css", "utf8") +
  fs.readFileSync("app/(tenant)/_styles/dashboard.css", "utf8") +
  fs.readFileSync("styles/flow.css", "utf8");
for (const width of [1440, 390])
  test(`resumo real e links de pedidos sem exemplos em ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    const markup = renderToStaticMarkup(
      <DashboardOverviewView {...props} data={summary} />,
    );
    await page.setContent(
      `<style>${css}</style><main style="padding:24px">${markup}</main>`,
    );
    await expect(page.locator("#stat-orders")).toHaveText("125");
    await expect(page.locator("#stat-active")).toHaveText("58");
    await expect(page.locator("#stat-sales")).toHaveText(/202,50/);
    await expect(page.locator("#stat-average")).toHaveText(/1,62/);
    await expect(page.getByText("Mariana Costa")).toHaveCount(0);
    await expect(page.getByText("Dados de exemplo")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Finalize sua loja/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ver pedido", exact: true }),
    ).toHaveAttribute("href", "/dashboard/pedidos?pedido=order-real-1");
    await expect(
      page.getByRole("link", { name: /Novos pedidos/ }),
    ).toHaveAttribute("href", "/dashboard/pedidos?status=new");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("loja sem pedidos mostra zeros; falha não se passa por restaurante sem pedidos", async ({
  page,
}) => {
  const empty = {
    ...summary,
    todayOrders: 0,
    orderValueCents: 0,
    averageCents: 0,
    active: { new: 0, preparing: 0, delivery: 0 },
    recent: [],
  };
  await page.setContent(
    renderToStaticMarkup(<DashboardOverviewView {...props} data={empty} />),
  );
  await expect(page.locator("#stat-orders")).toHaveText("0");
  await expect(
    page.getByText("Seu restaurante ainda não recebeu pedidos."),
  ).toBeVisible();
  await page.setContent(
    renderToStaticMarkup(
      <DashboardOverviewView
        {...props}
        data={null}
        error="Falha na consulta."
      />,
    ),
  );
  await expect(page.locator("#stat-orders")).toHaveText("—");
  await expect(page.getByRole("alert")).toContainText("Falha na consulta.");
  await expect(
    page.getByText("Seu restaurante ainda não recebeu pedidos."),
  ).toHaveCount(0);
});
test("dados anteriores ficam identificados quando uma atualização falha", async ({
  page,
}) => {
  await page.setContent(
    renderToStaticMarkup(
      <DashboardOverviewView
        {...props}
        data={summary}
        error="Falha na consulta."
      />,
    ),
  );
  await expect(page.getByRole("alert")).toContainText(
    "última atualização bem-sucedida",
  );
  await expect(page.locator("#stat-orders")).toHaveText("125");
});
test("dashboard de proprietário usa resumo real e conserva checklist", () => {
  const markup = renderToStaticMarkup(
    <DashboardContent
      tenant={{ slug: "loja", name: "Restaurante" }}
      storeId="owner"
    />,
  );
  expect(markup).not.toContain("Dados de exemplo");
  expect(markup).not.toContain("Mariana Costa");
  expect(markup).toContain("Finalize sua loja para aparecer na plataforma");
});
