import { afterEach, describe, expect, it, vi } from "vitest";
import { initHeroLights } from "./hero-lights";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup({ reduced = false, available = true, linked = true } = {}) {
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const tab = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("matchMedia", () => media);
  vi.stubGlobal("document", tab);
  let intersect: (visible: boolean) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        intersect = (isIntersecting) => callback([{ isIntersecting }]);
      }
      observe() {}
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
    },
  );
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (key: number) => frames.delete(key));

  const gl = {
    createProgram: vi.fn(),
    createShader: () => ({}),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    deleteShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: () => linked,
    getProgramInfoLog: () => "link failed",
    deleteProgram: vi.fn(),
    useProgram: vi.fn(),
    getUniformLocation: vi.fn(),
    uniform1f: vi.fn(),
    drawArrays: vi.fn(),
  };
  const canvas = new EventTarget() as HTMLCanvasElement;
  const toggle = new EventTarget() as HTMLButtonElement;
  toggle.toggleAttribute = vi.fn();
  const getContext = vi.fn(() => (available ? gl : null));
  Object.assign(canvas, { hidden: true, closest: () => null, getContext });
  toggle.hidden = true;
  initHeroLights(canvas, toggle);
  return {
    canvas,
    toggle,
    gl,
    getContext,
    frames,
    visible: (value: boolean) => intersect(value),
    reduce(value: boolean) {
      media.matches = value;
      media.dispatchEvent(new Event("change"));
    },
    hideTab(value: boolean) {
      tab.hidden = value;
      tab.dispatchEvent(new Event("visibilitychange"));
    },
    tick(ms: number) {
      now += ms;
      const pending = [...frames.values()];
      frames.clear();
      for (const callback of pending) callback(now);
    },
  };
}

describe("hero lights", () => {
  it("defers WebGL until visible and permitted, then honours live motion changes", () => {
    const hero = setup({ reduced: true });
    hero.visible(true);
    expect(hero.getContext).not.toHaveBeenCalled();
    hero.reduce(false);
    expect(hero.canvas.hidden).toBe(false);
    expect(hero.frames.size).toBe(1);
    hero.reduce(true);
    expect(hero.frames.size).toBe(0);
    expect(hero.canvas.hidden).toBe(true);
    expect(hero.toggle.hidden).toBe(true);
    hero.reduce(false);
    expect(hero.getContext).toHaveBeenCalledTimes(1);
  });

  it("suspends offscreen and in hidden tabs without skipping time or duplicating loops", () => {
    const hero = setup();
    expect(hero.getContext).not.toHaveBeenCalled();
    hero.visible(true);
    hero.tick(16);
    expect(hero.gl.drawArrays).toHaveBeenCalledTimes(1);
    hero.tick(24);
    hero.visible(false);
    expect(hero.frames.size).toBe(0);
    hero.hideTab(true);
    hero.visible(true);
    expect(hero.frames.size).toBe(0);
    hero.tick(5000);
    hero.hideTab(false);
    hero.visible(true);
    expect(hero.frames.size).toBe(1);
    hero.tick(40);
    expect(hero.gl.uniform1f.mock.lastCall?.[1]).toBeCloseTo(0.08);
  });

  it("keeps a manual pause through visibility and motion preference changes", () => {
    const hero = setup();
    hero.visible(true);
    hero.toggle.dispatchEvent(new Event("click"));
    expect(hero.frames.size).toBe(0);
    hero.visible(false);
    hero.visible(true);
    hero.reduce(true);
    hero.reduce(false);
    expect(hero.frames.size).toBe(0);
    expect(hero.canvas.hidden).toBe(false);
    hero.toggle.dispatchEvent(new Event("click"));
    expect(hero.frames.size).toBe(1);
  });

  it.each([{ available: false }, { linked: false }])(
    "stays static on renderer failure %o",
    (options) => {
      const report = vi
        .spyOn(console, "available" in options ? "warn" : "error")
        .mockImplementation(() => {});
      const hero = setup(options);
      hero.visible(true);
      hero.visible(false);
      hero.visible(true);
      expect(report).toHaveBeenCalledTimes(1);
      expect(hero.canvas.hidden).toBe(true);
      expect(hero.toggle.hidden).toBe(true);
      expect(hero.frames.size).toBe(0);
    },
  );
});
