import { expect, test } from "@playwright/test";
import nextShow from "../src/data/next-show.generated.json" with { type: "json" };
import { SHOW_TIME_FORMAT_OPTIONS } from "../src/lib/local-time";

const timezoneId = "America/New_York";

test.use({ timezoneId, locale: "en-US" });

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

test("next show time is shown in the visitor's time zone", async ({
  page,
}) => {
  test.skip(
    nextShow.status !== "upcoming" || !("show" in nextShow),
    "No upcoming show in the generated data",
  );
  const startsAtUtc = (nextShow as { show: { startsAtUtc: string } }).show
    .startsAtUtc;
  const expected = new Intl.DateTimeFormat("en-US", {
    ...SHOW_TIME_FORMAT_OPTIONS,
    timeZone: timezoneId,
  }).format(new Date(startsAtUtc));

  await page.goto("/");
  const time = page.locator("[data-next-show-time]");
  await expect(time).toHaveAttribute("datetime", startsAtUtc);
  await expect(time).toHaveText(expected);
  await expect(time).toHaveAttribute("title", `Local time: ${timezoneId}`);
});
