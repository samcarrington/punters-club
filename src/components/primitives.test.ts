import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import Button from "./Button.astro";
import ExternalLink from "./ExternalLink.astro";
import GenreList from "./GenreList.astro";

const render = async (
  component: Parameters<AstroContainer["renderToString"]>[0],
  props: Record<string, unknown>,
  slot = "Label",
) => {
  const container = await AstroContainer.create();
  return container.renderToString(component, {
    props,
    slots: { default: slot },
  });
};

describe("Button", () => {
  it("renders a single type attribute, defaulting to button", async () => {
    const submit = await render(Button, { type: "submit" });
    expect(submit.match(/\stype=/g)).toHaveLength(1);
    expect(submit).toContain('type="submit"');

    const plain = await render(Button, {});
    expect(plain.match(/\stype=/g)).toHaveLength(1);
    expect(plain).toContain('type="button"');
  });

  it("renders a link without a type when given an href", async () => {
    const html = await render(Button, {
      href: "/shows/",
      variant: "secondary",
    });
    expect(html).toMatch(/^<a\b/);
    expect(html).not.toMatch(/\stype=/);
    expect(html).toContain('class="btn btn-secondary"');
  });
});

describe("ExternalLink", () => {
  it("opens in a new tab and announces it", async () => {
    const html = await render(ExternalLink, {
      href: "https://example.com/",
      class: "extra",
    });
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noreferrer"');
    expect(html).toContain("(opens in new tab)");
    expect(html).toMatch(/class="link-external extra"/);
    expect(html).toContain("<svg");
  });

  it("can omit the icon and the inline layout class", async () => {
    const html = await render(ExternalLink, {
      href: "https://example.com/",
      icon: false,
      inline: false,
    });
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("link-external");
    expect(html).toContain("(opens in new tab)");
  });
});

describe("GenreList", () => {
  it("renders an accessible list of pills", async () => {
    const html = await render(GenreList, {
      tags: [{ name: "Disco" }, { name: "House" }],
      variant: "index",
    });
    expect(html).toContain('role="list"');
    expect(html).toContain('aria-label="Genres"');
    expect(html.match(/role="listitem"/g)).toHaveLength(2);
    expect(html.match(/archive-genre-pill--index/g)).toHaveLength(2);
  });

  it("renders nothing without tags", async () => {
    expect((await render(GenreList, { tags: [] })).trim()).toBe("");
    expect((await render(GenreList, {})).trim()).toBe("");
  });
});
