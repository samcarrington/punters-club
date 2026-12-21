import { resolve } from "node:path";
import { NEXT_SHOW } from "../src/lib/constants";
import {
  isSameResult,
  type NextShowConfig,
  type NextShowResult,
  selectNextShow,
  type TribeEvent,
} from "../src/lib/next-show";
import { readJson, writeJson } from "./lib/enrich-utils";
import { refreshNextShowPoster } from "./lib/next-show-poster";

const configPath = resolve("src/data/next-show-config.json");
const generatedPath = resolve("src/data/next-show.generated.json");
const posterPath = resolve("src/data/next-show.poster.webp");

const isoDate = (date: Date): string => date.toISOString().slice(0, 10);

const requestHeaders = {
  "User-Agent": "punters-club-site/next-show",
};

const dedupeEventKey = (event: TribeEvent): string | null => {
  if (event.slug && event.utc_start_date) {
    return `${event.slug}__${event.utc_start_date}`;
  }

  if (event.url) {
    return event.url;
  }

  return null;
};

const bySlugEndpoint = (endpoint: string, slug: string): string => {
  const url = new URL(endpoint);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/by-slug/${encodeURIComponent(slug)}`;
  url.search = "";
  return url.toString();
};

const isTribeEvent = (value: unknown): value is TribeEvent =>
  !!value && typeof value === "object";

const bySlugResponseToEvent = (body: unknown): TribeEvent | undefined => {
  if (!body || typeof body !== "object") {
    return undefined;
  }

  if ("event" in body) {
    const nested = body.event;
    return isTribeEvent(nested) ? nested : undefined;
  }

  return isTribeEvent(body) ? body : undefined;
};

const fetchEvents = async (config: NextShowConfig): Promise<TribeEvent[]> => {
  const today = new Date();
  const start = isoDate(today);
  const end = isoDate(
    new Date(today.getTime() + config.lookaheadDays * 24 * 60 * 60 * 1000),
  );
  const events: TribeEvent[] = [];
  const maxPages = 5;

  const collectionFilters: Array<{ label: string; organizerId?: number }> = [
    { label: "calendar" },
    ...Object.entries(config.organizerIds ?? {}).map(
      ([label, organizerId]) => ({
        label,
        organizerId,
      }),
    ),
  ];

  for (const filter of collectionFilters) {
    for (let page = 1; page <= maxPages; page++) {
      const url = new URL(config.endpoint);
      url.searchParams.set("start_date", start);
      url.searchParams.set("end_date", end);
      url.searchParams.set("per_page", "50");
      url.searchParams.set("page", String(page));
      if (filter.organizerId) {
        url.searchParams.set("organizer", String(filter.organizerId));
      }

      const response = await fetch(url, { headers: requestHeaders });
      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status} for ${filter.label} collection query`,
        );
      }

      const body = (await response.json()) as {
        events?: TribeEvent[];
        total_pages?: number;
      };
      events.push(...(body.events ?? []));

      if (!body.total_pages || page >= body.total_pages) {
        break;
      }
    }
  }

  const supplementalSlugs = new Set<string>([
    ...config.guestAppearances
      .filter(
        (guest) => !guest.date || (guest.date >= start && guest.date <= end),
      )
      .map((guest) => guest.slug),
    ...(config.knownEventSlugs ?? []),
  ]);

  for (const slug of supplementalSlugs) {
    const response = await fetch(bySlugEndpoint(config.endpoint, slug), {
      headers: requestHeaders,
    });

    if (!response.ok) {
      console.warn(
        `[next-show] by-slug fetch skipped for "${slug}": HTTP ${response.status}`,
      );
      continue;
    }

    const body = await response.json();
    const event = bySlugResponseToEvent(body);

    if (event?.slug === slug) {
      events.push(event);
    }
  }

  const deduped = new Map<string, TribeEvent>();
  for (const event of events) {
    const key = dedupeEventKey(event);
    if (!key) continue;
    deduped.set(key, event);
  }

  return [...deduped.values()];
};

const staleFallback = (previous: NextShowResult | null): NextShowResult => {
  if (previous?.status === NEXT_SHOW.upcomingStatus) {
    const stillFuture = new Date(previous.show.startsAtUtc) >= new Date();
    if (stillFuture) {
      return previous;
    }

    console.error(
      `[next-show] STATUS FLIP: discovery failed and the previously-known show "${previous.show.slug}" (${previous.show.startsAtUtc}) has passed. Downgrading to "none" - this may be a sustained fetch failure rather than a genuine schedule gap.`,
    );
  }

  return { status: NEXT_SHOW.noneStatus, source: NEXT_SHOW.source };
};

const main = async () => {
  const config = await readJson<NextShowConfig>(configPath);
  if (!config) {
    throw new Error("Missing or invalid next-show-config.json");
  }

  const previous = await readJson<NextShowResult>(generatedPath);

  let result: NextShowResult;
  try {
    const events = await fetchEvents(config);
    const selected = selectNextShow(events, config, new Date());
    result = selected.result;

    for (const warning of selected.warnings) {
      console.warn(`[next-show] ${warning}`);
    }
  } catch (error) {
    console.warn(`[next-show] fetch failed, using fallback: ${String(error)}`);
    result = staleFallback(previous);
  }

  await refreshNextShowPoster({
    path: posterPath,
    origin: new URL(config.endpoint).origin,
    posterUrl:
      result.status === NEXT_SHOW.upcomingStatus
        ? result.show.posterUrl
        : undefined,
    previousPosterUrl:
      previous?.status === NEXT_SHOW.upcomingStatus
        ? previous.show.posterUrl
        : undefined,
    headers: requestHeaders,
  });

  if (previous && isSameResult(previous, result)) {
    console.log("[next-show] no metadata change; skipping JSON write.");
    return;
  }

  await writeJson(generatedPath, result);
  console.log(
    `[next-show] wrote ${generatedPath} (status=${result.status}${result.status === NEXT_SHOW.upcomingStatus ? `, show=${result.show.url}` : ""})`,
  );
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
