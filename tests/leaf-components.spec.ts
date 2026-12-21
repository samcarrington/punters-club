import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

test("cookie preferences remain usable after styles are scoped", async ({
  page,
}) => {
  await page.goto("/");
  const banner = page.locator("[data-cookie-consent]");
  const preferences = page.locator("[data-cookie-consent-change]");
  await expect(banner).toBeVisible();
  await expect(preferences).toBeHidden();
  await page.locator("[data-cookie-consent-deny]").click();
  await expect(banner).toBeHidden();
  await expect(preferences).toBeVisible();
  await preferences.click();
  await expect(banner).toBeVisible();
  await expect(preferences).toBeHidden();
});

test("Mixcloud players retain their respective background variants", async ({
  page,
}) => {
  await page.goto("/");
  const mini = page.locator(".mixcloud-widget");
  await expect(mini).toHaveClass(/mixcloud-widget-mini/);
  const background = await mini.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  expect(background).not.toBe("rgba(0, 0, 0, 0)");

  await page.goto("/shows/");
  await page.locator(".archive-index-item").first().click();
  const classic = page.locator(".mixcloud-widget");
  await expect(classic).toHaveClass(/mixcloud-widget--transparent/);
  await expect(classic).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(classic).toHaveCSS("aspect-ratio", "3 / 2");
});

test("playlist hover styles still apply to the card and its call to action", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.locator(".link-external-full").first();
  const card = link.locator(".playlist-card");
  const initialBorder = await card.evaluate(
    (element) => getComputedStyle(element).borderTopColor,
  );
  await link.hover();
  await expect(link.locator(".playlist-card-body__cta-text")).toHaveCSS(
    "text-decoration-line",
    "underline",
  );
  await expect(card).not.toHaveCSS("border-top-color", initialBorder);
});
