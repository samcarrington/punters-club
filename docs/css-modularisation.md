# CSS modularisation assessment

_Date: 2026-12-21 · Scope: `src/styles/`, `src/components/`, `src/layouts/`, `src/pages/` · Astro 7.5_

## TL;DR

- **Yes, it's worth doing, but for maintainability, not performance.** Site CSS reaches the browser in two ways. Most of it is in one shared, cacheable stylesheet (about 31 KB minified, **about 6 KB gzipped**). The rest is small scoped styles inlined into each page's HTML (up to about 1.4 KB on the home page, 58 bytes on show pages). Splitting the shared file would move CSS between these two routes. It wouldn't noticeably change page weight or speed.
- The real cost of `global.css` is **ownership**. About 80% of its 1,717 lines style exactly one component, yet they sit away from that component's markup. Because of this, several rules are already split, duplicated or dead (details below).
- **Recommendation:** move to a **component-owned styles + thin shared layer** model using Astro scoped `<style>`, with a small `@layer`-ordered global base. Do **not** adopt formal Atomic Design (atoms, molecules, organisms) or utility-first CSS. Extract a few small primitive components (`Button`, `ExternalLink`, `GenrePill`, `Panel`/`Band`) where markup is repeated.
- Do it **incrementally, one component per PR**. Total effort is small (roughly 1–2 days). Risk is low if the pitfalls listed in [Astro-specific constraints](#5-astro-specific-constraints) are respected.

---

## 1. Current state

### 1.1 Files and loading

| File | Lines | Role |
| --- | ---: | --- |
| `src/styles/global.css` | 1,717 | Reset, element base, primitives, **and almost every component's styles** |
| `src/styles/tokens.css` | 60 | `:root` design tokens (colour, space, type, radius, motion) |
| Scoped `<style>` in `HomeHero`, `NextShow`, `PlaylistGrid`, `shows/[slug]` | ~90 total | Small top-ups to global rules |

- Each **page** imports the CSS (`pages/index.astro:2-3`, `pages/shows/index.astro:15-16`, `pages/shows/[slug].astro:2-3`). The layout (`PuntersLayout.astro`) does not. A new page that forgets these imports renders unstyled.
- Import order is `global.css` **then** `tokens.css`. This only works because custom properties resolve at computed-value time. It's the reverse of the natural dependency order.
- Build output (`pnpm run build`, 27 pages) delivers CSS in two ways:
  - **Shared external stylesheet:** `/_astro/structured-data.<hash>.css`, 30,849 bytes minified (5,959 gzipped), linked from every page and cached after the first visit. It holds `global.css` and `tokens.css`. No scoped component CSS ends up here today. The odd name is a Vite chunk-naming artefact: the chunk is named after a shared JS module.
  - **Inline per-page `<style>`:** scoped component styles that fall under Astro's `build.inlineStylesheets: "auto"` threshold are inlined into each HTML document. They are not cached separately and are downloaded again with every page. Today this is 1,370 bytes on the home page (`HomeHero`, `NextShow`, `PlaylistGrid`), 58 bytes on each show page (only the dead `.mixcloud-widget` rule, §2.1), and nothing on `/shows/`.
  - The Google Fonts stylesheet is a third, external link. It isn't affected by anything in this report.

### 1.2 What's in `global.css` (approximate lines by concern)

| Concern | ≈ lines | Used by |
| --- | ---: | --- |
| Site search dialog | 323 | `SiteSearch.astro` only |
| Archive index page | 268 | `pages/shows/index.astro` only |
| Shared primitives (btn, panel, band, link-external, sr-only, platform-icon, feature-card, mixcloud-widget) | 236 | many |
| Next show insert | 181 | `NextShow.astro` only |
| Home archive grid | 163 | `ShowArchive.astro` only |
| Nav / header | 158 | `AppHeader.astro` only |
| Show detail + tracklist | 146 | `pages/shows/[slug].astro` only |
| Cookie consent | 85 | `CookieConsent.astro` only |
| Base / reset / element typography | 81 | global |
| Footer / about | 79 | `AppFooter.astro` only |
| Hero | 75 | `HomeHero.astro` only |
| Playlist grid | 75 | `PlaylistGrid.astro` only |

Only about 300 lines (base + primitives) are genuinely global. The rest belong to a single component or page.

The file is also arranged in **append order**. Sections were added as features shipped ("Hallmark: Archive Redesign", "Detail Page", "Cookie Consent"), not grouped by layer. Responsive overrides for one component can sit hundreds of lines from its base rule. For example, the nav rules are at the top but their `@media (min-width: 769px)` overrides are around line 690.

---

## 2. Concrete problems found

These are the strongest argument for modularising. Each one comes from styles being separated from their markup.

### 2.1 Dead code and duplication

1. **A dead scoped rule.** `pages/shows/[slug].astro` has a scoped `.mixcloud-widget { background: transparent }`. The iframe is rendered inside `MixcloudWidget.astro`, which doesn't forward the scope attribute, so the built rule `.mixcloud-widget[data-astro-cid-nmqb3hjl]` matches nothing (checked in `dist/shows/*/index.html`). The page only looks right because `global.css` also has `.show-detail .mixcloud-widget { background: transparent; }`.
2. **`.hero` is declared twice** in `global.css`: once near line 185 (padding, border, gradients) and again in the "next-show hero insert" section (`display: grid; gap`) with its own `@media (min-width: 920px)` block.
3. **Styles split across files for the same element:**
   - `.next-show-poster`: global (aspect ratio, border, filter) plus `NextShow.astro` scoped (`width`, `height: auto`). `width: 100%` is declared in both.
   - `.playlist-card-body__cta-text`: global (grid placement) plus `PlaylistGrid.astro` scoped (flex layout).
   - `.link-external-full`: global (grid/subgrid) plus scoped (`text-decoration`).
   - `.mixcloud-widget` background: global, plus a global contextual override, plus the dead scoped rule above.
4. **Probably unused selectors:**
   - `.is-hover`, `.is-focus` and `.is-disabled` state classes. They appear on `a`, `.btn`, archive links and index items, but no markup or script ever sets them. They look like leftover design-review hooks.
   - `.feature-artwork`.
   - `.mixcloud-widget-mini` has no rules.
   - The reduced-motion block resets `transform` on `.btn:hover` and `.archive-grid a:hover`, but nothing ever sets a transform on them.

### 2.2 Cross-component reach (styles that break encapsulation)

- `.archive-index-tags .archive-genre-pill`: the archive index page restyles a pill that belongs to `ShowArchive`. The pill markup is copied into both files.
- `.show-detail .mixcloud-widget`: a page reaches into a child component.
- `.nav-disclosure :where(.btn)` and `.feature-card :where(.btn)`: these contextual layout tweaks are reasonable, and `:where()` keeps specificity low. They'd be cleaner as a parent-owned wrapper class.
- **Bare element selectors inside components:** `.archive-grid a`, `.cookie-consent div`, `.cookie-consent p`, `.panel h2`, `.playlist-card h3/p`, `.feature-card-info h3/p`, `.about-copy p`. These are fragile: adding any `<a>` or `<div>` inside these components inherits the styles.
- **Global `h1` sizing:** `max-width: 20ch` and a responsive `clamp()` apply to every page. `.archive-masthead h1` and `.show-detail-title` then have to override them.

### 2.3 Token and breakpoint drift

- **Hard-coded colours bypass tokens:** `oklch(43% 0.16 326)` appears twice (`.site-search-clear/.site-search-retry`, `.site-search-show-list a`), plus `white` (`.site-search-control`) and `black` (dialog shadow). These are the overlay theme's "accent on light" colour and are missing from `tokens.css`.
- **Eight different breakpoints:** 376, 415, 500, 600, 768, **769**, 920 and `width < 920`. Both 768 and 769 are used for what is meant to be the same tablet step. `SiteSearch.astro` also calls `matchMedia("(min-width: 768px)")` to label the analytics trigger variant, while the CSS switches the label at 769 px. At exactly 768 px, analytics records "label" but the user sees the icon.
- Media queries can't use custom properties, so breakpoints can't be stored as tokens today.

### 2.4 Coupling that a refactor must respect

- `src/lib/site-search-html.test.ts` reads `src/styles/global.css` and checks the `.site-search-track-title` font-weight. Moving search styles will break this test unless it's updated, for example to read `SiteSearch.astro` instead.
- `tests/hero.spec.ts` (Playwright) selects `.marquee-hero`, `.hero-lights`, `.lights-toggle`, `.hero-actions` and `.hero-copy`. Class names must stay the same.
- `ShowArchive` relies on `.has-js [data-show-archive-extra]` (set on `<html>` by an inline script). AGENTS.md requires this behaviour to stay scoped to the component. If it moves into a scoped `<style>`, it needs `:global(.has-js)`.

---

## 3. Is there an advantage in further modularisation?

### Advantages (real for this codebase)

| Benefit | Why it applies here |
| --- | --- |
| **Locality / change safety** | Every bug in §2.1 came from markup and styles living apart. Co-locating them makes a component's full contract visible in one file. |
| **Deletability** | Removing a component, such as cookie consent or search, currently leaves orphaned CSS. With scoped styles it disappears with the component. |
| **Encapsulation** | Astro's scoped styles stop `.panel h2`-style rules leaking into unrelated markup. |
| **Easier review, by people and AI agents** | PRs touching one component would show one file. Several features have been built with agent help (Hallmark, Impeccable). Smaller context means more precise edits and less accidental regression. |
| **Less specificity fighting** | A layered global base with unlayered scoped component styles gives a predictable cascade (see §4.2). |
| **Primitive reuse** | `btn`, external-link and genre-pill markup is copied 2–6 times. Small components remove that copying along with the CSS. |

### Non-advantages (don't expect these)

- **Performance:** today the shared file is about 6 KB gzipped and cached across pages, and inline styles add at most about 0.5 KB gzipped per page. If component styles move into scoped `<style>` blocks, Astro decides per page whether to inline them (under 4 KB with `build.inlineStylesheets: "auto"`) or emit them as a separate cacheable file. The shared file would shrink and each page's inline `<style>` would grow. Chrome components that appear on every page (header, footer, search, consent) would be repeated in every HTML document unless they stay in the shared file (see [Astro-specific constraints](#5-astro-specific-constraints)). That helps the first visit slightly and costs repeat visits slightly. Either way the change is a few KB, so expect no noticeable difference. Re-measure both routes after migrating.
- **Scale:** this is a three-template site. A full design-system build-out or Atomic Design taxonomy would cost more than it returns.

### Verdict

Worth doing as low-risk, incremental hygiene. The return comes from fewer split, dead or duplicated rules and from changes staying local. "More atomic" should mean **a handful of small presentational components plus component-owned CSS**, not a strict atoms/molecules/organisms hierarchy or utility classes.

---

## 4. Proposed target architecture

### 4.1 File layout

```text
src/styles/
  layers.css        # single source of truth for cascade layer order
  tokens.css        # unlayered custom properties
  base.css          # @layer reset, base: box-sizing, reduced motion, html/body, a, h1–h3, main
  primitives.css    # imported into @layer primitives: .band, .sr-only, .nav-control, shared artwork
  index.css         # imports layers.css first, then the files above (single entry)
src/layouts/PuntersLayout.astro   # imports styles/index.css once (pages stop importing CSS)
src/components/*.astro             # each owns its own <style> block
```

Repeated primitives that now have components with scoped styles:

| Component | Replaces | Current call sites |
| --- | --- | --- |
| `Button.astro` (`variant="primary" \| "secondary"`, `href?`, `type?`) | `class="btn btn-*"` | AppHeader, HomeHero (×2), CookieConsent (×2), `[slug]` |
| `Panel.astro` (`as="div" \| "section"`, `flush?`, `class?`) | `class="panel panel-flush"` | Tracklist and homepage sections |
| `ExternalLink.astro` (`href`, `icon?`, `inline?`, `class?`) | `target="_blank"` link + sr-only "(opens in new tab)" + `gridicons:external` icon | LatestShow, NextShow, ShowArchive, PlaylistGrid, `shows/index` |
| `GenreList.astro` (`tags`, `variant?`, `class?`) + `GenrePill.astro` | Genre list markup and the `.archive-genre-pill` cross-component override | ShowArchive, ArchiveIndexItem |
| `Tracklist.astro` | tracklist markup + CSS | `shows/[slug]` |
| `ArchiveIndexItem.astro` | archive index row | `shows/index` |

`Button`, `Panel` and `ExternalLink` keep their scoped styles in the `primitives` layer, keep the existing class names and forward HTML attributes. Every component uses Astro's `class` prop convention.

- `Button` renders an anchor when given `href` and a `<button type="button">` otherwise. Its prop types reject `disabled` on links.
- `ExternalLink` always opens a new tab and announces it to screen readers. Set `icon={false}` when the caller places its own icon, and `inline={false}` when the caller lays out the link, such as a playlist card or a link in running text.
- `GenreList` renders nothing without tags, otherwise a labelled `role="list"` of pills.

### 4.2 Cascade layers

```css
/* styles/layers.css — the only place the order is written */
@layer reset, base, primitives;

/* styles/index.css */
@import "./layers.css";
@import "./tokens.css";
@import "./base.css"; /* declares reset and base layers */
@import "./primitives.css" layer(primitives);
```

A component that writes layered rules imports `layers.css` at the top of its `<style>` block. Astro can emit component CSS before the entry stylesheet, and the first layer a browser sees fixes the order. `src/styles/style-conventions.test.ts` fails if:

- any other file declares a layer order;
- a component writes layered rules without importing `layers.css` first;
- an undeclared layer name is used.

Astro scoped component styles are **unlayered**, so they automatically override every layered global rule, whatever the specificity. This is the ordering we want: component styles win over primitives, which win over base. Base link rules therefore apply to `a` directly, with no `:not(.btn)` guard.

> Caveat: once the global CSS is layered, any **remaining** unlayered global rule also beats every layer. Migrate a whole file into layers at once rather than partially.
> Important declarations reverse layer order. Reduced-motion overrides therefore live in the first (`reset`) layer, so they also override important component declarations.

### 4.3 Conventions to adopt

1. **A component owns every rule whose subject is its own markup.** Parents style only a wrapper they render. They never reach into a child's classes (no `.show-detail .mixcloud-widget`). Use a prop for variants instead, for example `<MixcloudWidget transparent />` or `variant`.
2. **Use classes, not bare element selectors**, inside components (`.archive-grid a` → `.archive-show-link`). Two exceptions remain, because the component cannot class the element: `Panel` styles a slotted `h2` with `:global(h2)`, and `PlaylistGrid` sizes the injected platform SVG with `:global(svg)`.
3. **No raw colour literals** outside `tokens.css`. Add `--color-overlay-accent` (`oklch(43% 0.16 326)`) and `--color-overlay-field` (white).
4. **Mobile-first breakpoints.** Write base rules for the smallest screen, then add `@media (min-width: …)` blocks after them in ascending order. Never use `max-width` or `width <` queries. To undo a narrower layout at a wider size, override it in the wider block. `style-conventions.test.ts` rejects `max-width` queries. The breakpoints in use are 376, 415, 500, 600, 769 and 920 px; 769 is the tablet step. Naming them is future work: document them in `tokens.css` or adopt Lightning CSS `@custom-media` (`vite.css.transformer: "lightningcss"` with `drafts.customMedia`) once build and browser support are checked.
5. **Keep class names stable** wherever tests depend on them (§2.4).

---

## 5. Astro-specific constraints

| Situation | Behaviour | Handling |
| --- | --- | --- |
| Child **Astro component** markup | Parent scoped styles **don't apply** unless the child forwards the `data-astro-cid-*` attribute or `class` prop. This is the cause of the dead rule in §2.1. | Style in the child. Expose variants via props. |
| Built-in `<Image>` | **Does** receive the parent's scope attribute (checked: `img.next-show-poster` has `data-astro-cid-xecjkvce`). | Scoped styles work. |
| DOM created by client script | `SiteSearch.astro` builds result rows with `document.createElement`. They **won't have** the scope attribute. | Wrap result-row selectors in `:global()` under the scoped root, for example `.site-search-results :global(.site-search-result)`, or use `<style is:global>` for that block. |
| `set:html` content | The SVG injected into `.platform-icon` has no scope attribute. | `.platform-icon :global(svg)`. |
| State hooks set on `<html>` | `.has-js` is outside the component. | `:global(.has-js) [data-show-archive-extra]`. |
| Specificity | Scoped selectors gain an attribute selector (`.x[data-astro-cid]` = 0,2,0). | Mostly harmless. Layers (§4.2) make this a non-issue. |
| Delivery | Small scoped CSS is inlined per page. `SiteSearch`, `AppHeader`, `AppFooter` and `CookieConsent` appear on every page, so their CSS would be repeated in every HTML document (a few KB). | Acceptable. Alternatively keep chrome CSS in the shared bundle via `is:global` or a dedicated imported file. |

---

## 6. Migration plan (incremental, one PR each)

Each step should leave `pnpm run build`, `pnpm run lint`, `pnpm run typecheck` and `pnpm test` green, plus the full browser suite (`pnpm exec playwright test`, run on a development machine), and the pages visually unchanged. Compare screenshots at 375, 414, 768, 769 and 1280 px.

All steps are complete. The tablet breakpoint is now 769 px throughout;
at exactly 768 px the archive masthead and show title use their mobile layouts.
The menu and search buttons share a global `.nav-control` primitive.

0. **Complete — quick wins (no restructure):**
   - Delete the dead scoped rule in `[slug].astro`.
   - Merge the two `.hero` blocks.
   - Remove the unused `.is-*` state classes, `.feature-artwork` and the no-op reduced-motion transform reset.
   - Tokenise the hard-coded overlay colours.
   - Align the 768/769 breakpoint and the `matchMedia` call.
1. **Complete — single entry point:** create `styles/index.css`, import it once in `PuntersLayout.astro`, and remove the per-page imports. Fixes the import order and the "new page forgets CSS" risk.
2. **Complete — leaf components first** (no children, few dependencies): `CookieConsent`, `AppFooter`, `PlaylistGrid` (merge its split rules), `NextShow` (merge `.next-show-poster`), `MixcloudWidget` (add a `transparent` or variant prop and drop the page override).
3. **Complete — `SiteSearch`:** the largest block (about 320 lines). Use `:global()` for script-generated rows. Update `site-search-html.test.ts` to read the component file.
4. **Complete — `AppHeader` / nav:** collect the base rule and its breakpoint overrides in one place.
5. **Complete — `HomeHero`:** fold the global `.hero*` rules into the existing scoped block. Keep the Playwright-tested class names.
6. **Complete — `ShowArchive` + `GenrePill`:** extract the pill, remove the cross-component override, and keep `.has-js` behaviour component-scoped via `:global(.has-js)`.
7. **Complete — page-level styles:** move archive index and show detail CSS into `shows/index.astro` and `shows/[slug].astro`, and extract `ArchiveIndexItem` and `Tracklist` with their own styles.
8. **Complete — layer the remainder:** split the global rules into `base.css` and `primitives.css` under `@layer`, move latest-show rules to their owners, then delete `global.css`.
9. **Complete — follow-up from code review:**
   - Extract `Button`, `Panel`, `ExternalLink` and `GenreList`.
   - Make `layers.css` the only place the layer order is written.
   - Replace bare element selectors with classes.
   - Rewrite breakpoints mobile-first and remove dead selectors.
   - Type-check `.astro` files with `@astrojs/ts-content-mapper`.

Expected end state: about 300 lines of global CSS (tokens, base, primitives). Every other rule lives next to its markup.

## 7. Risks

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Visual regressions from cascade/order changes | Medium | One component per PR, plus before/after screenshots at the listed widths |
| Script-rendered search results losing styles | High if ignored | `:global()` for generated nodes (§5), checked manually in the dialog |
| Tests coupled to file paths/class names | Certain | Update `site-search-html.test.ts`. Keep the Playwright selectors unchanged. |
| Partial `@layer` adoption inverting the cascade | Medium | Layer whole files at once (step 8) |
| Chrome CSS repeated in every HTML page | Low impact | Accept it, or keep chrome styles `is:global` in the shared bundle |
