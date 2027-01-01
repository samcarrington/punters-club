# Copilot instructions for The Punters' Club

Follow [AGENTS.md](../AGENTS.md) for repository conventions and [PRODUCT.md](../PRODUCT.md) for design and accessibility goals.

- Use pnpm and keep the site static. Do not fetch live metadata during `pnpm run build` or add a runtime service for [track search](../docs/decisions/001-static-track-search.md).
- Edit show and playlist source files rather than hand-editing generated metadata. Keep [the show reference](../docs/shows.md) aligned with show changes. Run the relevant enrichment script when output needs to be refreshed, and report any fallback warnings.
- Keep styles with the owning Astro page or component. Use mobile-first `min-width` queries; where the tablet breakpoint applies, preserve mobile at 768px and desktop at 769px. Declare layer order only in [layers.css](../src/styles/layers.css) and import it before layered component rules.
- Preserve keyboard access, reduced-motion and WebGL fallbacks for the hero, and archive browsing without JavaScript. Keep the homepage archive disclosure scoped to [ShowArchive](../src/components/ShowArchive.astro).
- For code changes, run the relevant checks from the [README](../README.md#checks-and-commands). Use `pnpm run typecheck` for `.astro` changes and `pnpm exec playwright test tests/<relevant>.spec.ts` for browser behaviour changes. Review visual diffs before updating snapshots.
