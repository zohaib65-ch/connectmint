import { describe, expect, it } from "vitest";
import { pageImageUrl } from "./components/MapScreen";
import { formatVersionDate, publishInput } from "./schemas";

describe("map helpers", () => {
  it("formats the local version date without shifting it", () => {
    expect(formatVersionDate("2026-02-14")).toBe("14 February 2026");
  });

  it("picks the image or the page preview", () => {
    expect(pageImageUrl({ type: "image", imageUrl: "/a.svg" }, 1)).toBe("/a.svg");
    expect(pageImageUrl({ type: "pdf", previewImageUrl: "/p.png", pagePreviewUrls: ["/1.svg", "/2.svg"] }, 2)).toBe("/2.svg");
    expect(pageImageUrl({ type: "pdf", previewImageUrl: "/camps/c/map/versions/v/image" }, 3)).toBe("/camps/c/map/versions/v/image?page=3");
  });

  it("refuses to publish without the confirmation", () => {
    expect(publishInput.safeParse({ campId: "c", versionId: "v", etag: '"v1"', confirmNoSensitiveDetails: false }).success).toBe(false);
    expect(publishInput.safeParse({ campId: "c", versionId: "v", etag: '"v1"', confirmNoSensitiveDetails: true }).success).toBe(true);
  });
});
