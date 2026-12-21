import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

test("archive sorting preserves rows, handles missing values and breaks ties", async ({
  page,
}) => {
  await page.goto("/shows/");
  const rows = page.locator(".archive-index-item");
  expect(await rows.count()).toBeGreaterThan(3);
  await rows.nth(0).evaluate((row) => {
    row.setAttribute("data-date", "1");
    row.setAttribute("data-listens", "1");
  });
  await rows.nth(1).evaluate((row) => {
    row.setAttribute("data-date", "1");
    row.setAttribute("data-listens", "1");
  });
  await rows.nth(2).evaluate((row) => {
    row.setAttribute("data-date", "");
    row.setAttribute("data-listens", "");
  });
  const original = await rows.evaluateAll((elements) =>
    elements.map((row) => ({
      href: row.getAttribute("href"),
      date: row.getAttribute("data-date") || "",
      listens: row.getAttribute("data-listens") || "",
      tie: row.getAttribute("data-tiebreak") || "",
    })),
  );
  const compareNumber = (a: string, b: string, direction: number) => {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    return (Number(a) - Number(b)) * direction;
  };
  for (const [option, field, direction] of [
    ["newest", "date", -1],
    ["oldest", "date", 1],
    ["listens-high", "listens", -1],
    ["listens-low", "listens", 1],
  ] as const) {
    const expected = [...original]
      .sort(
        (a, b) =>
          compareNumber(a[field], b[field], direction) ||
          compareNumber(a.date, b.date, -1) ||
          a.tie.localeCompare(b.tie),
      )
      .map((row) => row.href);
    await page.locator("#sort-shows").selectOption(option);
    await expect
      .poll(() =>
        rows.evaluateAll((elements) =>
          elements.map((row) => row.getAttribute("href")),
        ),
      )
      .toEqual(expected);
  }
});
