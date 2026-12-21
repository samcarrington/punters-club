import { rm, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { describeError } from "./enrich-utils";

type PosterRefresh = {
  path: string;
  origin: string;
  posterUrl?: string;
  previousPosterUrl?: string;
  headers: HeadersInit;
};

export async function refreshNextShowPoster({
  path,
  origin,
  posterUrl,
  previousPosterUrl,
  headers,
}: PosterRefresh): Promise<void> {
  if (!posterUrl) {
    await rm(path, { force: true });
    return;
  }

  let poster: Buffer;
  try {
    const url = new URL(posterUrl);
    if (
      url.origin !== origin ||
      !url.pathname.startsWith("/wp-content/uploads/")
    ) {
      throw new Error("not a Radio Waters uploads URL");
    }

    const response = await fetch(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    poster = await sharp(await response.arrayBuffer(), {
      limitInputPixels: 25_000_000,
    })
      .autoOrient()
      .resize({ width: 896, withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer();
  } catch (error) {
    console.warn(
      `[next-show] poster refresh failed for ${posterUrl}: ${describeError(error)}`,
    );
    if (posterUrl !== previousPosterUrl) {
      await rm(path, { force: true });
    }
    return;
  }

  await writeFile(path, poster);
}
