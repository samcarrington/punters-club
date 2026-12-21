import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import ArchiveIndexItem from "./ArchiveIndexItem.astro";
import Tracklist from "./Tracklist.astro";

describe("archive components", () => {
  it("renders a row with missing optional metadata and zero listens", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(ArchiveIndexItem, {
      props: {
        show: {
          title: "Test show",
          slug: "test-show",
          url: "https://example.com/show/",
          playCount: 0,
        },
      },
    });
    expect(html).toContain('href="/shows/test-show/"');
    expect(html).toMatch(/data-date(?:="")?(?:\s|>)/);
    expect(html).toContain('data-listens="0"');
    expect(html).toContain("Date unavailable");
    expect(html).toContain("Listens");
    expect(html).not.toContain('aria-label="Genres"');
    expect(html).toContain('aria-hidden="true"');
  });

  it.each([undefined, []])(
    "renders the tracklist empty state for %s",
    async (tracks) => {
      const container = await AstroContainer.create();
      const html = await container.renderToString(Tracklist, {
        props: { tracks },
      });
      expect(html).toContain("No tracklist available for this show");
      expect(html).not.toContain('class="tracklist-item"');
    },
  );

  it("renders tracks in order with their positions, titles and artists", async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(Tracklist, {
      props: {
        tracks: [
          { position: 1, title: "First title", artist: "First artist" },
          { position: 2, title: "Second title", artist: "Second artist" },
        ],
      },
    });
    expect(html).not.toContain("No tracklist available");
    expect(html).toContain("First artist");
    expect(html).toContain("Second artist");
    expect(html.indexOf("First title")).toBeLessThan(
      html.indexOf("Second title"),
    );
  });
});
