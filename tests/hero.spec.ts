import { expect, type Locator, test } from "@playwright/test";

async function expectTopCorner(button: Locator, side: "left" | "right") {
  const corner = await button.evaluate((el) => {
    const hero = el.closest(".marquee-hero")?.getBoundingClientRect();
    if (!hero) throw new Error("Missing hero");
    const rect = el.getBoundingClientRect();
    return {
      top: rect.top - hero.top,
      left: rect.left - hero.left,
      right: hero.right - rect.right,
    };
  });
  for (const inset of [corner.top, corner[side]]) {
    expect(inset).toBeGreaterThanOrEqual(0);
    expect(inset).toBeLessThan(24);
  }
}

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
});

test("keyboard control freezes and resumes the actual shader clock", async ({
  page,
}) => {
  await page.goto("/");
  const hero = page.getByRole("region", { name: "For the love of music" });
  const canvas = hero.locator("canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  const time = () =>
    canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext("webgl2");
      if (!gl) throw new Error("WebGL 2 is required for this test");
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      const location = gl.getUniformLocation(program, "time");
      if (!location) throw new Error("Missing shader clock");
      return gl.getUniform(program, location) as number;
    });
  await expect.poll(time).toBeGreaterThan(0);
  await hero.getByRole("link", { name: "Browse archive" }).focus();
  await page.keyboard.press("Tab");
  const button = hero.getByRole("button", { name: /lights/ });
  await expect(button).toBeFocused();
  const icon = button.locator('svg[data-icon="ph:disco-ball"]');
  await expect(icon).toBeVisible();
  await expectTopCorner(button, "left");
  await page.keyboard.press("Space");
  await expect(button).toHaveAccessibleName("Resume lights");
  await expect(icon).toBeVisible();
  const paused = await time();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const start = performance.now();
        function frame(now: number) {
          if (now - start >= 150) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }),
  );
  expect(await time()).toBe(paused);
  await page.keyboard.press("Enter");
  await expect(button).toHaveAccessibleName("Pause lights");
  await expect.poll(time).toBeGreaterThan(paused);
});

test("mobile reduced motion and context loss leave the static hero usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const canvas = page.locator(".hero-lights");
  const toggle = page.locator(".lights-toggle");
  await expect(canvas).toBeHidden();
  await expect(toggle).toBeHidden();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(canvas).toBeVisible();
  await expect(toggle).toBeVisible();
  await expectTopCorner(toggle, "right");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const loss = element
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context");
    if (!loss) throw new Error("Cannot simulate WebGL context loss");
    loss.loseContext();
  });
  await expect(canvas).toBeHidden();
  await expect(toggle).toBeHidden();
  await expect(page.locator(".marquee-hero")).toHaveCSS(
    "background-image",
    /radial-gradient/,
  );
  await expect(
    page
      .locator(".hero-actions")
      .getByRole("link", { name: "Play latest show" }),
  ).toBeVisible();
});

for (const [width, sideBySide] of [
  [919, false],
  [920, true],
] as const) {
  test(`hero and next-show rail keep their layout at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const content = await page.locator(".hero-content").boundingBox();
    const rail = await page.locator(".hero-next-show-rail").boundingBox();
    if (!content || !rail) throw new Error("Missing hero content or rail");
    if (sideBySide)
      expect(rail.x).toBeGreaterThanOrEqual(content.x + content.width);
    else expect(rail.y).toBeGreaterThanOrEqual(content.y + content.height);
  });
}

test("shader preserves its appearance and copy contrast across the colour cycle", async ({
  page,
}) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Pause lights" });
  await button.click();
  const result = await page
    .locator(".hero-lights")
    .evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext("webgl2");
      const copy = document.querySelector(".hero-copy");
      const ctx = document.createElement("canvas").getContext("2d");
      if (!gl || !copy || !ctx)
        throw new Error("Missing hero rendering context");
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      const time = gl.getUniformLocation(program, "time");
      const linear = Array.from({ length: 256 }, (_, i) => {
        const c = i / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      function luminance(rgb: Uint8Array | Uint8ClampedArray, i: number) {
        return (
          0.2126 * linear[rgb[i]] +
          0.7152 * linear[rgb[i + 1]] +
          0.0722 * linear[rgb[i + 2]]
        );
      }
      ctx.fillStyle = getComputedStyle(copy).color;
      ctx.fillRect(0, 0, 1, 1);
      const foreground = luminance(ctx.getImageData(0, 0, 1, 1).data, 0);
      const { width, height } = canvas;
      const pixels = new Uint8Array(width * height * 4);
      let brightest = 0;
      let image = "";
      // Read synchronously before WebGL discards its drawing buffer.
      for (let seconds = 0; seconds < 84; seconds += 4) {
        gl.uniform1f(time, seconds);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (seconds === 0) image = canvas.toDataURL();
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        for (let i = 0; i < pixels.length; i += 4) {
          brightest = Math.max(brightest, luminance(pixels, i));
        }
      }
      return {
        image,
        contrast: (foreground + 0.05) / (brightest + 0.05),
        error: gl.getError(),
      };
    });
  expect(result.error).toBe(0);
  expect(result.contrast).toBeGreaterThanOrEqual(4.5);
  expect(Buffer.from(result.image.split(",")[1], "base64")).toMatchSnapshot(
    "hero-lights.png",
    {
      threshold: 0.03,
      maxDiffPixelRatio: 0.005,
    },
  );
});
