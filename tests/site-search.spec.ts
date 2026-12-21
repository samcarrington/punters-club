import { expect, test } from "@playwright/test";

for (const [width, columns] of [
  [375, 1],
  [769, 2],
] as const) {
  test(`script-generated search results remain styled at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/tracks.json") {
        return route.fulfill({
          json: {
            version: 1,
            entries: [
              {
                artist: "Music Artist",
                title: "Music Title",
                appearances: [
                  {
                    showTitle: "Show One",
                    showPath: "/shows/one/",
                    position: 2,
                  },
                  {
                    showTitle: "Show Two",
                    showPath: "/shows/two/",
                    position: 5,
                  },
                ],
              },
            ],
          },
        });
      }
      return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
    });

    await page.goto("/");
    await page.locator("[data-site-search-trigger]").click();
    const input = page.locator("[data-site-search-input]");
    await input.fill("music");
    const result = page.locator(".site-search-result");
    await expect(result).toHaveCount(1);
    await expect(result).toHaveCSS("display", "grid");
    await expect(result).toHaveCSS("border-bottom-style", "solid");
    expect(
      await result.evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      ),
    ).toBe(columns);
    await expect(result.locator(".site-search-track-title")).toHaveCSS(
      "font-weight",
      "700",
    );
    await expect(result.locator(".site-search-show-list")).toHaveCSS(
      "list-style-type",
      "none",
    );
    await expect(result.locator(".site-search-show-list li").first()).toHaveCSS(
      "display",
      "grid",
    );
    const showLink = result.getByRole("link", { name: "Show One" });
    await expect(showLink).toHaveCSS("font-weight", "600");
    await input.press("ArrowDown");
    await expect(showLink).toBeFocused();
    await expect(showLink).toHaveCSS("outline-style", "solid");
  });
}
