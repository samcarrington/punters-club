import { describe, expect, it } from "vitest";
import type { Show } from "./mixcloud";
import {
  buildTrackSearchIndex,
  normalizeSearchText,
  searchTrackIndex,
} from "./track-search";

const shows: Show[] = [
  {
    title: "Newest show",
    url: "https://example.com/newest",
    slug: "newest-show",
    tracklist: [
      { position: 1, artist: "Sísý Ey", title: "Restless (Club Mix)" },
      { position: 2, artist: "Four Tet", title: "31 Bloom" },
    ],
  },
  {
    title: "Older show",
    url: "https://example.com/older",
    slug: "older-show",
    tracklist: [
      { position: 8, artist: "SÍSÝ EY", title: "RESTLESS (CLUB MIX)" },
      { position: 9, artist: "Four Tet", title: "Three Drums" },
    ],
  },
  {
    title: "No slug",
    url: "https://example.com/no-slug",
    tracklist: [{ position: 1, artist: "Hidden", title: "Track" }],
  },
];

describe("normalizeSearchText", () => {
  it("normalizes case, diacritics, and whitespace", () => {
    expect(normalizeSearchText("  Sísý   EY ")).toBe("sisy ey");
  });

  it("normalizes typographic apostrophes for matching", () => {
    expect(normalizeSearchText("We‘ve we’ve weʼve")).toBe("we've we've we've");
  });
});

describe("buildTrackSearchIndex", () => {
  it("groups the same artist and title across shows", () => {
    const index = buildTrackSearchIndex(shows);
    const restless = index.find(
      (entry) => entry.title === "Restless (Club Mix)",
    );

    expect(restless?.appearances).toEqual([
      {
        showTitle: "Newest show",
        showPath: "/shows/newest-show/",
        position: 1,
      },
      {
        showTitle: "Older show",
        showPath: "/shows/older-show/",
        position: 8,
      },
    ]);
  });

  it("ignores shows without a stable slug", () => {
    expect(buildTrackSearchIndex(shows)).not.toContainEqual(
      expect.objectContaining({ artist: "Hidden" }),
    );
  });

  it("groups apostrophe variants while keeping the first display text and distinct tracks", () => {
    const index = buildTrackSearchIndex([
      {
        title: "First show",
        url: "https://example.com/first",
        slug: "first",
        tracklist: [
          {
            artist: "Fred again..",
            title: "Marea (we’ve lost dancing)",
            position: 7,
          },
          {
            artist: "Fred again..",
            title: "Marea (we’ve lost dancing)",
            position: 7,
          },
        ],
      },
      {
        title: "Second show",
        url: "https://example.com/second",
        slug: "second",
        tracklist: [
          {
            artist: "Fred again..",
            title: "Marea (we've lost dancing)",
            position: 13,
          },
          {
            artist: "Another artist",
            title: "Marea (we've lost dancing)",
            position: 14,
          },
        ],
      },
    ]);

    expect(index).toHaveLength(2);
    const track = index.find((entry) => entry.artist === "Fred again..");
    expect(track).toEqual({
      artist: "Fred again..",
      title: "Marea (we’ve lost dancing)",
      appearances: [
        { showTitle: "First show", showPath: "/shows/first/", position: 7 },
        { showTitle: "Second show", showPath: "/shows/second/", position: 13 },
      ],
    });
    expect(searchTrackIndex(index, "we've lost dancing")).toContainEqual(track);
    expect(searchTrackIndex(index, "we’ve lost dancing")).toContainEqual(track);
  });

  it("normalizes artist apostrophes without removing them", () => {
    const index = buildTrackSearchIndex([
      {
        title: "Show",
        url: "https://example.com/show",
        slug: "show",
        tracklist: [
          { artist: "D’Artist", title: "Song", position: 1 },
          { artist: "D'Artist", title: "Song", position: 2 },
          { artist: "Dartist", title: "Song", position: 3 },
        ],
      },
    ]);

    expect(index).toHaveLength(2);
    expect(
      index.find((entry) => entry.artist === "D’Artist")?.appearances,
    ).toHaveLength(2);
    expect(
      index.find((entry) => entry.artist === "Dartist")?.appearances,
    ).toHaveLength(1);
  });
});

describe("searchTrackIndex", () => {
  const index = buildTrackSearchIndex(shows);

  it("matches artists and titles case- and diacritic-insensitively", () => {
    expect(searchTrackIndex(index, "SISY")[0]?.title).toBe(
      "Restless (Club Mix)",
    );
    expect(searchTrackIndex(index, "three drums")[0]?.artist).toBe("Four Tet");
  });

  it("matches query tokens across artist and title", () => {
    expect(searchTrackIndex(index, "four bloom")[0]?.title).toBe("31 Bloom");
  });

  it("ranks exact artist matches before other artist tracks", () => {
    expect(
      searchTrackIndex(index, "Four Tet").map((entry) => entry.title),
    ).toEqual(["31 Bloom", "Three Drums"]);
  });

  it("requires two characters and respects the result limit", () => {
    expect(searchTrackIndex(index, "f")).toEqual([]);
    expect(searchTrackIndex(index, "four", 1)).toHaveLength(1);
  });
});
