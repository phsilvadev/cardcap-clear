"use client";
import StoreReadinessCard from "../onboarding/store-readiness-card";
import { useDashboardOverview } from "../../_hooks/use-dashboard-overview";
import type { DashboardOverviewData } from "@/lib/orders/overview";
import { formatProductPrice } from "@/lib/menu/product-validation";
const stages = [
  { id: "new", label: "Novos pedidos", detail: "Aguardando sua confirmação" },
  { id: "preparing", label: "Em preparo", detail: "Pedidos na cozinha" },
  {
    id: "delivery",
    label: "Em entrega ou retirada",
    detail: "Aguardando conclusão",
  },
] as const;
const labels = {
  new: "Novo",
  preparing: "Em preparo",
  delivery: "Entrega ou retirada",
  done: "Concluído",
  cancelled: "Cancelado",
};
export default function LiveDashboardOverview({
  storeId,
}: {
  storeId: string;
}) {
  const control = useDashboardOverview(storeId);
  return <DashboardOverviewView storeId={storeId} {...control} />;
}
export function DashboardOverviewView({
  storeId,
  data,
  loading,
  error,
  refresh,
}: {
  storeId: string;
  data: DashboardOverviewData | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
}) {
  const number = (value?: number) =>
    value === undefined ? "—" : String(value);
  const money = (value?: number) =>
    value === undefined ? "—" : formatProductPrice(value);
  const active = data
    ? Object.values(data.active).reduce((sum, value) => sum + value, 0)
    : undefined;
  return (
    <section
      id="view-overview"
      className="dashboard-view"
      aria-label="Visão geral"
    >
      <StoreReadinessCard storeId={storeId} />
      <div className="section-heading">
        <p className="settings-section-note">
          {data
            ? `Dia ${data.date.split("-").reverse().join("/")} · Horário de Brasília · Atualizado às ${new Date(data.updatedAt).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}`
            : "Resumo dos pedidos do restaurante"}
        </p>
        <button
          type="button"
          className="text-button"
          disabled={loading}
          onClick={() => void refresh()}
        >
          {loading ? "Atualizando…" : "Atualizar resumo"}
        </button>
      </div>
      {error && (
        <p role="alert" className="flow-status">
          {error}
          {data
            ? " Os números exibidos são da última atualização bem-sucedida."
            : ""}
        </p>
      )}
      <div className="stats-grid" aria-busy={loading}>
        <article className="stat-card">
          <p>Pedidos do dia</p>
          <strong id="stat-orders">{number(data?.todayOrders)}</strong>
          <small>Inclui cancelados</small>
        </article>
        <article className="stat-card">
          <p>Em andamento</p>
          <strong id="stat-active">{number(active)}</strong>
          <small>Todos os dias</small>
        </article>
        <article className="stat-card">
          <p>Valor em pedidos do dia</p>
          <strong id="stat-sales">{money(data?.orderValueCents)}</strong>
          <small>Sem cancelados; inclui pedidos a pagar</small>
        </article>
        <article className="stat-card">
          <p>Ticket médio do dia</p>
          <strong id="stat-average">{money(data?.averageCents)}</strong>
          <small>Pedidos não cancelados</small>
        </article>
      </div>
      <div className="overview-grid">
        <section className="panel">
          <h2>Em andamento</h2>
          <div id="operation-rows">
            {stages.map((stage) => (
              <a
                key={stage.id}
                className="action-row"
                href={`/dashboard/pedidos?status=${stage.id}`}
              >
                <span>
                  <strong>{stage.label}</strong>
                  <small>{stage.detail}</small>
                </span>
                <b>{number(data?.active[stage.id])}</b>
              </a>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>Gerenciar restaurante</h2>
          <a className="action-row" href="/dashboard/cardapio">
            <span>
              <strong>Produtos e disponibilidade</strong>
              <small>Organize seu cardápio</small>
            </span>
            <span aria-hidden="true">›</span>
          </a>
          <a className="action-row" href="/dashboard?view=settings">
            <span>
              <strong>Dados do restaurante</strong>
              <small>Confira o cadastro e as configurações</small>
            </span>
            <span aria-hidden="true">›</span>
          </a>
          <a className="action-row" href="/dashboard/pedidos">
            <span>
              <strong>Todos os pedidos</strong>
              <small>Acompanhe cada etapa</small>
            </span>
            <span aria-hidden="true">›</span>
          </a>
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="section-heading">
          <h2>Pedidos recentes</h2>
          <a className="text-button" href="/dashboard/pedidos">
            Ver todos
          </a>
        </div>
        <div id="recent-orders" className="order-list">
          {!data ? (
            <p role="status">
              {loading ? "Carregando pedidos…" : "Resumo indisponível."}
            </p>
          ) : data.recent.length === 0 ? (
            <p className="settings-section-note">
              Seu restaurante ainda não recebeu pedidos.
            </p>
          ) : (
            data.recent.map((order) => (
              <article className="order-card" key={order.id}>
                <div>
                  <h3>
                    #{order.id} · {order.customer}
                  </h3>
                  <p>
                    {order.items} ·{" "}
                    {new Date(order.createdAt).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                    })}
                  </p>
                </div>
                <div className="order-side">
                  <strong>{money(order.total)}</strong>
                  <span className={`status-pill ${order.status}`}>
                    {labels[order.status]}
                  </span>
                  <a
                    className="order-action"
                    href={`/dashboard/pedidos?pedido=${encodeURIComponent(order.id)}`}
                  >
                    Ver pedido
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </section>
  );
}
