import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

test("archive reveals its remaining shows and profile", async ({ page }) => {
  await page.goto("/");
  const archive = page.locator("[data-show-archive]");
  const shows = archive.locator(".archive-show-link");
  const more = archive.locator("[data-show-archive-more]");
  const profile = archive.locator("[data-show-archive-profile]");
  expect(await shows.count()).toBeGreaterThan(6);
  await expect(shows.locator("visible=true")).toHaveCount(6);
  await expect(profile).toBeHidden();
  await more.click();
  await expect(shows.locator("visible=true")).toHaveCount(await shows.count());
  await expect(profile).toBeVisible();
  await expect(more).toBeHidden();
});

test("disclosure styles do not hide unrelated elements", async ({ page }) => {
  await page.goto("/");
  const outside = await page.evaluateHandle(() => {
    const element = document.createElement("span");
    element.textContent = "Outside archive";
    element.setAttribute("data-show-archive-extra", "");
    document.body.append(element);
    return element;
  });
  expect(
    await outside.evaluate((element) => getComputedStyle(element).display),
  ).not.toBe("none");
});

test("archive controls preserve their hover borders and keyboard focus", async ({
  page,
}) => {
  await page.goto("/");
  const archive = page.locator("[data-show-archive]");
  const show = archive.locator(".archive-show-link").first();
  const more = archive.locator("[data-show-archive-more]");
  const profile = archive.locator("[data-show-archive-profile]");
  const colors = await archive.evaluate((element) => {
    const probe = document.createElement("span");
    element.append(probe);
    probe.style.borderColor = "var(--color-accent)";
    const accent = getComputedStyle(probe).borderColor;
    probe.style.borderColor = "var(--color-accent-alt)";
    const alternate = getComputedStyle(probe).borderColor;
    probe.remove();
    return { accent, alternate };
  });
  await show.hover();
  await expect(show).toHaveCSS("border-color", colors.accent);
  await more.hover();
  await expect(more).toHaveCSS("border-color", colors.alternate);
  await more.click();
  await profile.hover();
  await expect(profile).toHaveCSS("border-color", colors.accent);
  await page.keyboard.press("Tab");
  await profile.focus();
  await expect(profile).toHaveCSS("outline-style", "solid");
});

test("genre pills retain their homepage and archive-index variants", async ({
  page,
}) => {
  await page.goto("/");
  const homePill = page
    .locator(".archive-genre-list .archive-genre-pill")
    .first();
  await expect(homePill).toBeVisible();
  const homeStyle = await homePill.evaluate((element) => ({
    fontSize: getComputedStyle(element).fontSize,
    background: getComputedStyle(element).backgroundColor,
  }));
  await page.goto("/shows/");
  const indexPill = page
    .locator(".archive-index-tags .archive-genre-pill")
    .first();
  await expect(indexPill).toBeVisible();
  const indexStyle = await indexPill.evaluate((element) => ({
    fontSize: getComputedStyle(element).fontSize,
    background: getComputedStyle(element).backgroundColor,
  }));
  expect(Number.parseFloat(indexStyle.fontSize)).toBeLessThan(
    Number.parseFloat(homeStyle.fontSize),
  );
  expect(indexStyle.background).not.toBe(homeStyle.background);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("all shows and the profile remain accessible", async ({ page }) => {
    await page.goto("/");
    const archive = page.locator("[data-show-archive]");
    const shows = archive.locator(".archive-show-link");
    expect(await shows.count()).toBeGreaterThan(6);
    await expect(shows.locator("visible=true")).toHaveCount(
      await shows.count(),
    );
    await expect(archive.locator("[data-show-archive-profile]")).toBeVisible();
  });
});
