import type { Page } from "@playwright/test";
// Browser-only simulation. No real challenge, signup or Cloudflare request is sent.
export async function mockTurnstile(page: Page, autoResolve = true) {
  await page.route(
    "https://challenges.cloudflare.com/turnstile/v0/api.js*",
    (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.turnstile = {
      render(element, options) {
        window.completeTestTurnstile = () => options.callback("turnstile-test-token");
        ${autoResolve ? 'queueMicrotask(() => options.callback("turnstile-test-token"));' : ""}
        return "test-widget";
      }, remove() {}
    };`,
      }),
  );
}
