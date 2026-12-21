import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshNextShowPoster } from "../../scripts/lib/next-show-poster";

const origin = "https://www.radiowaters.co.uk";
const posterUrl = `${origin}/wp-content/uploads/poster.jpg`;

describe("next-show poster refresh", () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "next-show-poster-"));
    path = join(directory, "poster.webp");
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await rm(directory, { recursive: true, force: true });
  });

  it("writes a bounded local image and preserves its aspect ratio", async () => {
    const original = await sharp({
      create: {
        width: 1200,
        height: 600,
        channels: 3,
        background: "blue",
      },
    })
      .jpeg()
      .toBuffer();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(Uint8Array.from(original))),
    );

    await refreshNextShowPoster({ path, origin, posterUrl, headers: {} });

    await expect(sharp(path).metadata()).resolves.toMatchObject({
      format: "webp",
      width: 896,
      height: 448,
    });
  });

  it.each([
    ["the same", posterUrl, true],
    ["a different", `${origin}/wp-content/uploads/old.jpg`, false],
  ])(
    "handles %s cached poster when the download fails",
    async (_, previousPosterUrl, keep) => {
      await writeFile(path, "cached poster");
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 503 })),
      );
      const warning = vi.spyOn(console, "warn").mockImplementation(() => {});

      await refreshNextShowPoster({
        path,
        origin,
        posterUrl,
        previousPosterUrl,
        headers: {},
      });

      expect(warning).toHaveBeenCalledWith(expect.stringContaining("HTTP 503"));
      if (keep) {
        await expect(readFile(path, "utf8")).resolves.toBe("cached poster");
      } else {
        await expect(readFile(path)).rejects.toMatchObject({ code: "ENOENT" });
      }
    },
  );

  it("removes the saved poster when there is no poster URL", async () => {
    await writeFile(path, "cached poster");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    await refreshNextShowPoster({ path, origin, headers: {} });

    expect(fetch).not.toHaveBeenCalled();
    await expect(readFile(path)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
