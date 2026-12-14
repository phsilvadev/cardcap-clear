export function initializeLiveDashboard() {
  const controller = new AbortController();
  const show = (view: string) => {
    const settings = view === "settings";
    const overview = document.getElementById("view-overview"),
      panel = document.getElementById("view-settings");
    if (overview) overview.hidden = settings;
    if (panel) panel.hidden = !settings;
    const title = document.getElementById("view-title"),
      description = document.getElementById("view-description"),
      breadcrumb = document.getElementById("breadcrumb");
    if (title)
      title.textContent = settings
        ? "Do seu jeito."
        : "Tudo pronto para servir.";
    if (description)
      description.textContent = settings
        ? "Atualize os dados e as preferências do seu restaurante."
        : "Acompanhe os pedidos e cuide do seu restaurante.";
    if (breadcrumb)
      breadcrumb.textContent = settings ? "Configurações" : "Visão geral";
    document.querySelectorAll<HTMLElement>("[data-view]").forEach((link) => {
      if (link.dataset.view === (settings ? "settings" : "overview"))
        link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    window.dispatchEvent(new Event("cardap:dashboard-view"));
  };
  document
    .querySelectorAll<HTMLElement>(
      '[data-view="overview"], [data-view="settings"]',
    )
    .forEach((link) =>
      link.addEventListener(
        "click",
        (event) => {
          event.preventDefault();
          const view = link.dataset.view || "overview";
          history.replaceState(
            null,
            "",
            view === "settings" ? "/dashboard?view=settings" : "/dashboard",
          );
          show(view);
        },
        { signal: controller.signal },
      ),
    );
  show(new URLSearchParams(window.location.search).get("view") || "overview");
  const pop = () =>
    show(new URLSearchParams(window.location.search).get("view") || "overview");
  window.addEventListener("popstate", pop, { signal: controller.signal });
  return () => controller.abort();
}
