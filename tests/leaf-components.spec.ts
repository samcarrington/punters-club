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

test("injected playlist icons retain their scoped sizing", async ({ page }) => {
  await page.goto("/");
  const icon = page.locator(".platform-icon").first();
  const svg = icon.locator("svg");
  await svg.evaluate((element) => element.setAttribute("viewBox", "0 0 24 48"));
  await expect(svg).toHaveCSS("display", "block");
  const dimensions = await icon.evaluate((element) => {
    const child = element.querySelector("svg");
    if (!child) throw new Error("Missing playlist icon");
    return {
      container: element.getBoundingClientRect().height,
      icon: child.getBoundingClientRect().height,
    };
  });
  expect(dimensions.icon).toBeCloseTo(dimensions.container, 1);
});

test("panels and buttons preserve their markup and attributes", async ({
  page,
}) => {
  await page.goto("/");
  const archive = page.locator("section#archive.panel");
  const playlists = page.locator("section#playlists.panel.panel-flush");
  await expect(archive).toHaveAttribute("aria-labelledby", "archive-title");
  await expect(playlists).toHaveAttribute("aria-labelledby", "playlist-title");
  await expect(archive.locator("h2")).toHaveCSS("margin-bottom", "16px");
  await expect(
    page.getByRole("link", { name: "Play latest show" }),
  ).toHaveAttribute("href", "/#latest-show");
  const deny = page.locator("button[data-cookie-consent-deny]");
  await expect(deny).toHaveAttribute("type", "button");
  await deny.click();
  await expect(page.locator("[data-cookie-consent]")).toBeHidden();

  await page.goto("/shows/punters-club-easter-weekend-on-radio-waters/");
  await expect(page.locator("div.show-detail-tracklist.panel")).toBeVisible();
  await expect(page.locator(".show-detail-tracklist h2")).toHaveCSS(
    "margin-bottom",
    "16px",
  );
});
