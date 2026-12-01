import { describe, expect, it } from "vitest";
import { safeAuthNext, verifyPath } from "./next";

describe("safeAuthNext (rule 1)", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeAuthNext("/c/alder/home")).toBe("/c/alder/home");
    expect(safeAuthNext("/join")).toBe("/join");
    expect(safeAuthNext("/invite/abc?x=1")).toBe("/invite/abc?x=1");
  });
  it("drops other origins and auth routes that would loop", () => {
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "/login", "/register?x=1", "/verify", "", null])
      expect(safeAuthNext(bad)).toBeNull();
  });
  it("builds the verify path with a safe next only", () => {
    expect(verifyPath("/join")).toBe("/verify?next=%2Fjoin");
    expect(verifyPath("//evil")).toBe("/verify");
  });
});
