import { expect, test } from "@playwright/test";

for (const [width, variant] of [
  [768, "icon"],
  [769, "label"],
] as const) {
  test(`search trigger and analytics agree at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).hostname === "127.0.0.1"
        ? route.continue()
        : route.abort(),
    );
    await page.goto("/");

    const label = page.locator(".site-search-trigger-label");
    if (variant === "label") await expect(label).toBeVisible();
    else await expect(label).toBeHidden();

    await page.evaluate(() => {
      const events: object[] = [];
      Reflect.set(window, "searchTestEvents", events);
      Reflect.set(window, "puntersAnalytics", {
        track: (event: object) => events.push(event),
      });
    });
    await page.locator("[data-site-search-trigger]").click();
    const events = await page.evaluate(() =>
      Reflect.get(window, "searchTestEvents"),
    );
    expect(events).toContainEqual(
      expect.objectContaining({
        event: "track_search_open",
        trigger_variant: variant,
      }),
    );
  });

  test(`archive and show detail use the ${variant === "label" ? "desktop" : "mobile"} breakpoint at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).hostname === "127.0.0.1"
        ? route.continue()
        : route.abort(),
    );
    await page.goto("/shows/");
    const heading = await page.locator(".archive-masthead h1").boundingBox();
    const copy = await page.locator(".archive-masthead-copy").boundingBox();
    if (!heading || !copy) throw new Error("Missing archive masthead");
    if (variant === "label") expect(copy.x).toBeGreaterThan(heading.x);
    else expect(copy.y).toBeGreaterThan(heading.y);

    await page.locator(".archive-index-item").first().click();
    await expect(page.locator(".show-detail-title")).toHaveCSS(
      "font-size",
      variant === "label" ? "52px" : "44px",
    );
  });
}
