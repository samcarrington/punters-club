import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const srcDir = path.resolve(import.meta.dirname, "..");
const layersFile = path.join(srcDir, "styles/layers.css");

const sourceFiles = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(fullPath);
      return /\.(astro|css)$/.test(entry.name) ? [fullPath] : [];
    }),
  );
  return files.flat();
};

const declaredLayers = async () => {
  const source = await readFile(layersFile, "utf8");
  const order = source.match(/@layer\s+([\w\s,-]+);/)?.[1];
  if (!order) throw new Error("layers.css must declare the layer order");
  return order.split(",").map((name) => name.trim());
};

const layerBlockNames = (source: string) =>
  [...source.matchAll(/@layer\s+([\w-]+)\s*\{/g)].map((match) => match[1]);

const importLayer = (source: string) =>
  [...source.matchAll(/@import\s+"[^"]+"\s+layer\(([\w-]+)\)/g)].map(
    (match) => match[1],
  );

describe("cascade layer order", () => {
  it("is declared only in layers.css", async () => {
    for (const file of await sourceFiles(srcDir)) {
      if (file === layersFile) continue;
      const source = await readFile(file, "utf8");
      expect(source, path.relative(srcDir, file)).not.toMatch(
        /@layer\s+[\w-]+\s*,[^{]*;/,
      );
    }
  });

  it("is imported before any other rule by the entry stylesheet", async () => {
    const entry = await readFile(path.join(srcDir, "styles/index.css"), "utf8");
    expect(entry.trimStart()).toMatch(/^@import\s+"\.\/layers\.css";/);
  });

  it("is imported by every component that writes layered rules", async () => {
    for (const file of await sourceFiles(srcDir)) {
      if (!file.endsWith(".astro")) continue;
      const source = await readFile(file, "utf8");
      const style = source.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? "";
      const firstLayer = style.search(/@layer\s+[\w-]+\s*\{/);
      if (firstLayer === -1) continue;
      const layerImport = style.search(/@import\s+"[^"]*styles\/layers\.css";/);
      expect(layerImport, path.relative(srcDir, file)).toBeGreaterThan(-1);
      expect(layerImport, path.relative(srcDir, file)).toBeLessThan(firstLayer);
    }
  });

  it("uses only declared layer names", async () => {
    const layers = await declaredLayers();
    for (const file of await sourceFiles(srcDir)) {
      const source = await readFile(file, "utf8");
      for (const name of [...layerBlockNames(source), ...importLayer(source)]) {
        expect(
          layers,
          `${path.relative(srcDir, file)} uses @layer ${name}`,
        ).toContain(name);
      }
    }
  });
});

describe("responsive styles", () => {
  it("are written mobile-first with min-width media queries", async () => {
    for (const file of await sourceFiles(srcDir)) {
      const source = await readFile(file, "utf8");
      for (const [query] of source.matchAll(/@media[^{]*\{/g)) {
        expect(query, path.relative(srcDir, file)).not.toMatch(
          /max-width|width\s*<|<\s*width/,
        );
      }
    }
  });
});
