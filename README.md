# The Punters' Club

[![Live Site](https://img.shields.io/badge/live-thepunters.club-CB6D43?logo=firefox&logoColor=white)](https://www.thepunters.club)
[![Deploy Status](https://deploy-badge.vercel.app/?url=https://www.thepunters.club&name=vercel&logo=vercel)](https://vercel.com/samcarrington-8470s-projects/punters-club/)
[![Astro](https://img.shields.io/badge/Astro-static-881ABD?logo=astro&logoColor=white)](https://astro.build)
[![Node](https://img.shields.io/badge/Node-%3E%3D22.12-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)

Static Astro site for The Punters' Club on Radio Waters: listen to the latest Mixcloud show, check when the next show airs, browse the archive, search past tracklists, and find related playlists.

## Requirements

- Node `>=22.12.0`
- pnpm (use the version pinned in [`package.json`](package.json))

## Quick start

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

You can develop and build the site from the committed data without running enrichment.

## Checks and commands

| Command | Purpose |
| --- | --- |
| `pnpm run build` | Build the static site to `dist/` without fetching live metadata. |
| `pnpm run preview` | Serve the built site locally. |
| `pnpm run lint` | Check formatting, lint rules and import order with Biome. |
| `pnpm run lint:fix` | Apply safe Biome fixes. |
| `pnpm run typecheck` | Typecheck TypeScript and `.astro` files. |
| `pnpm run test` | Run the Vitest suite. |

Run the local browser suite with Playwright, or use `pnpm run test:hero` for the
homepage hero's keyboard, motion, fallback and rendering checks. Playwright
builds and serves the production output locally.

```sh
pnpm exec playwright install chromium # once per Playwright version
pnpm exec playwright test
```

The visual baseline contains only the shader, not changing show data. After
an intentional lighting change, review the image diff before running
`pnpm run test:hero --update-snapshots` and committing the new baseline.

Verify the built homepage's structured data after building:

```sh
pnpm run build
pnpm run verify:structured-data
```

The verifier requires one CollectionPage and an Event only when the generated
next-show data has an upcoming show. It checks archive and playlist counts and
positions, plus the Event's identity and dates. Rebuild after content changes so
the HTML matches the current generated data.

To refresh generated show/playlist/next-show metadata locally:

```sh
pnpm run enrich    # runs enrich:shows, enrich:playlists, enrich:next-show in sequence
```

## Content and data flow

- Edit show inputs in `src/data/show-sources.json`.
- Keep `docs/shows.md` aligned as the human-readable show ordering/title reference.
- Edit playlist inputs in `src/data/playlist-sources.json`.
- `pnpm run enrich` updates:
  - `src/data/shows.generated.json` from Mixcloud API data
  - `src/data/playlists.generated.json` from Spotify oEmbed data
  - `src/data/next-show.generated.json` and the optional `src/data/next-show.poster.webp` from Radio Waters
- The next-show refresh saves the poster locally; Astro generates responsive WebP variants at build time without fetching it again. If the poster download fails, a saved image is reused only for the same source URL; otherwise the next show is shown without a poster and the next refresh retries.
- Enrichment falls back to previous generated data or source-only data when external fetches fail, and logs a warning with context when it does.
- Generated JSON is committed to the repo and kept fresh by scheduled GitHub Actions (`.github/workflows/shows-refresh.yml` and `.github/workflows/next-show-refresh.yml`), which open a PR when the data changes. The production build (`pnpm run build`) never calls Mixcloud/Spotify/Tidal/Tribe Events itself, so deploys aren't affected by unrelated upstream outages and rebuilding an old commit reproduces the same output.

Homepage ordering is defined in `src/pages/index.astro` using the shared `sortShows` helper from `src/lib/shows.ts`.

## Project layout and contributing

- [`src/pages/`](src/pages/) contains routes and static endpoints. Track search filters a [prerendered index](docs/decisions/001-static-track-search.md) in the browser; it does not need a runtime API.
- [`src/components/`](src/components/) owns reusable markup and scoped styles. [`src/styles/`](src/styles/) contains shared tokens, base styles and primitives.
- [`scripts/`](scripts/) contains metadata refresh and verification tools. [`vercel.json`](vercel.json) pins the production install, build and output settings.
- Read [`PRODUCT.md`](PRODUCT.md) for design and accessibility goals, [`AGENTS.md`](AGENTS.md) for repository conventions, and [Copilot instructions](.github/copilot-instructions.md) for practical guidance on changing the site.
