import { expect, test } from "@playwright/test";

const FAKE_WIDGET = `<!doctype html><script>
  const send = (body) =>
    parent.postMessage(JSON.stringify({ mixcloud: "playerWidget", ...body }), "*");
  const emit = (eventName, args = []) =>
    send({ type: "event", data: { eventName, args } });
  addEventListener("message", (event) => {
    if (JSON.parse(event.data).type !== "getApi" || window.started) return;
    window.started = true;
    emit("play");
    emit("play");
    emit("progress", [90.4, 3600]);
    emit("pause");
    emit("ended");
  });
  send({ type: "ready" });
</script>`;

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1") return route.continue();
    if (
      url.hostname === "www.mixcloud.com" &&
      url.pathname === "/widget/iframe/"
    ) {
      return route.fulfill({
        contentType: "text/html",
        body: `<script>location.replace("https://player-widget.mixcloud.com/${url.search}")</script>`,
      });
    }
    if (url.hostname === "player-widget.mixcloud.com") {
      return route.fulfill({ contentType: "text/html", body: FAKE_WIDGET });
    }
    return route.abort();
  });
});

test("Mixcloud playback events reach the data layer keyed by show slug", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("[data-cookie-consent-allow]").click();

  const widget = page.locator("iframe[data-mixcloud-widget]");
  const showSlug = await widget.getAttribute("data-show-slug");
  expect(showSlug).toBeTruthy();
  await widget.scrollIntoViewIfNeeded();

  const playbackEvents = () =>
    page.evaluate(() =>
      ((window as Window & { dataLayer?: unknown[] }).dataLayer ?? []).filter(
        (entry) =>
          typeof entry === "object" &&
          entry !== null &&
          "event" in entry &&
          String(entry.event).startsWith("show_"),
      ),
    );

  await expect.poll(playbackEvents).toEqual([
    { event: "show_play", show_slug: showSlug, player_location: "latest_show" },
    {
      event: "show_pause",
      show_slug: showSlug,
      player_location: "latest_show",
      playback_position_seconds: 90,
      show_duration_seconds: 3600,
    },
    {
      event: "show_complete",
      show_slug: showSlug,
      player_location: "latest_show",
      playback_position_seconds: 90,
      show_duration_seconds: 3600,
    },
  ]);
});
