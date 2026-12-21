import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

for (const [width, position] of [
  [414, "static"],
  [415, "sticky"],
] as const) {
  test(`header positioning changes at the intended breakpoint (${width}px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator(".site-header")).toHaveCSS("position", position);
  });
}

test("mobile menu and search retain their disclosure and focus behaviour", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/");
  const menu = page.locator("[data-nav-menu-trigger]");
  const disclosure = page.locator("[data-nav-disclosure]");
  const search = page.locator("[data-site-search-trigger]");
  await expect(disclosure).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(disclosure).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(disclosure).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await search.click();
  await expect(disclosure).toBeHidden();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("[data-site-search-dialog]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
});

test("wordmark preserves the shared link colour", async ({ page }) => {
  await page.goto("/");
  const colors = await page.locator(".wordmark").evaluate((wordmark) => {
    const probe = document.createElement("span");
    probe.style.color = "var(--color-accent)";
    wordmark.append(probe);
    const expected = getComputedStyle(probe).color;
    const actual = getComputedStyle(wordmark).color;
    probe.remove();
    return { actual, expected };
  });
  expect(colors.actual).toBe(colors.expected);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("navigation links remain available on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto("/");
    await expect(page.locator("[data-nav-disclosure]")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Archive", exact: true }),
    ).toBeVisible();
  });
});
