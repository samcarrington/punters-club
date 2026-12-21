import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

test("unlayered styles override layered primitives regardless of specificity", async ({
  page,
}) => {
  await page.goto("/");
  const heading = page.locator("#playlist-title");
  await expect(heading).not.toHaveCSS("font-size", "13px");
  await page.addStyleTag({ content: "h2 { font-size: 13px; }" });
  await expect(heading).toHaveCSS("font-size", "13px");
  const button = page.getByRole("link", { name: "Play latest show" });
  await page.addStyleTag({ content: ".btn { color: rgb(1, 2, 3); }" });
  await expect(button).toHaveCSS("color", "rgb(1, 2, 3)");
});

test("reduced motion overrides even unlayered important declarations", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.addStyleTag({
    content:
      ":root { --dur-fast: 123ms; } .feature-card { animation-duration: 5s !important; transition-duration: 5s !important; scroll-behavior: smooth !important; }",
  });
  const card = page.locator(".feature-card");
  await expect(card).toHaveCSS("animation-duration", "0.123s");
  await expect(card).toHaveCSS("transition-duration", "0.123s");
  await expect(card).toHaveCSS("scroll-behavior", "auto");
});

test("base link states never restyle link buttons", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Play latest show", "Browse archive"]) {
    const button = page.getByRole("link", { name });
    const color = await button.evaluate(
      (element) => getComputedStyle(element).color,
    );
    await button.hover();
    await expect(button).toHaveCSS("color", color);
    await expect(button).toHaveCSS("text-decoration-line", "none");
    await button.focus();
    await expect(button).toHaveCSS("outline-style", "solid");
    await expect(button).toHaveCSS("outline-offset", "4px");
  }
});
