import { describe, expect, it } from "vitest";
import { contrastRatio, ensureContrast, isHexColor } from "./color";

describe("contrastRatio", () => {
  it("matches the measured palette pairs in docs/design-system.md", () => {
    expect(contrastRatio("#12302B", "#F5F8F7")).toBeCloseTo(13.25, 1);
    expect(contrastRatio("#FFFFFF", "#1F6B5C")).toBeCloseTo(6.33, 1);
    expect(contrastRatio("#12302B", "#A8E6CF")).toBeCloseTo(10.03, 1);
    expect(contrastRatio("#5B6F6A", "#A8E6CF")).toBeLessThan(4.5);
    expect(contrastRatio("#7A8E89", "#FFFFFF")).toBeGreaterThanOrEqual(3);
  });
});

describe("ensureContrast", () => {
  it("leaves a colour that already passes untouched", () => {
    expect(ensureContrast("#1f6b5c")).toEqual({ color: "#1F6B5C", adjusted: false, ratio: expect.any(Number) });
  });

  it.each(["#A8E6CF", "#E8A317", "#FFD400", "#9FC5FF", "#FFFFFF"])("darkens %s until white text reaches 4.5:1", (input) => {
    const result = ensureContrast(input);
    expect(result.adjusted).toBe(true);
    expect(result.ratio).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(result.color, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the hue family when darkening", () => {
    const { color } = ensureContrast("#E8A317");
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
  });
});

describe("isHexColor", () => {
  it("accepts six-digit hex with or without #", () => {
    expect(isHexColor("#1F6B5C")).toBe(true);
    expect(isHexColor("1f6b5c")).toBe(true);
    expect(isHexColor("#fff")).toBe(false);
    expect(isHexColor("green")).toBe(false);
  });
});
