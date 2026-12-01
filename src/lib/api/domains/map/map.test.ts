import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";
import { mapEtag } from "./types";

const as = async (key: string) => ({ token: (await mockControls.signInAs(key)).token });
const err = (p: Promise<unknown>) =>
  p.then(
    () => ({ status: 200, code: "" }),
    (e: unknown) => (e instanceof ApiError ? { status: e.status, code: e.problem.code } : { status: 500, code: "" }),
  );
const A = "camp_alder";
const B = "camp_birch";

async function uploadFor(key: string, campId: string, contentType = "image/png") {
  const s = await as(key);
  const t = await mockApi.createUpload(s, campId, { purpose: "map", fileName: "map.png", contentType, size: 2048, sha256: "x" });
  mockControls.recordUpload(t.uploadId, 2048);
  await mockApi.completeUpload(s, campId, t.uploadId);
  return t.uploadId;
}

beforeEach(() => mockControls.reset());

describe("resident map (MAP-01)", () => {
  it("returns only the published version", async () => {
    const { map } = await mockApi.campMap(await as("resident"), A);
    expect(map?.versionId).toBe("mapv_alder_2026");
    expect(map?.type).toBe("image");
    expect(map?.versionDate).toBe("2026-02-14");
    expect(JSON.stringify(map)).not.toContain("gate-2");
  });

  it("serves Birch's PDF with page previews", async () => {
    const { map } = await mockApi.campMap(await as("residentB"), B);
    expect(map?.type).toBe("pdf");
    expect(map?.pageCount).toBe(2);
    expect(map?.previewImageUrl).toBe("/mock/maps/birch.svg");
    expect(map?.fileUrl).toMatch(/\.pdf$/);
    expect(map?.imageUrl).toBeUndefined();
  });

  it("isolates tenants with 404", async () => {
    expect(await err(mockApi.campMap(await as("resident"), B))).toEqual({ status: 404, code: "not_found" });
  });
});

describe("admin versions (ADM-09)", () => {
  it("forbids non-admins and hides other camps' versions", async () => {
    expect((await err(mockApi.mapVersions(await as("resident"), A))).status).toBe(403);
    expect((await err(mockApi.mapVersion(await as("admin"), A, "mapv_birch_2026"))).status).toBe(404);
    expect((await err(mockApi.mapVersions(await as("admin"), B))).status).toBe(404);
  });

  it("lists every status newest first", async () => {
    const { items } = await mockApi.mapVersions(await as("admin"), A);
    expect(items.map((v) => v.status).sort()).toEqual(["draft", "processing", "published", "superseded"]);
    expect((items[0]?.createdAt ?? "") >= (items[1]?.createdAt ?? "")).toBe(true);
  });

  it("requires the confirmation, rejects processing, stale and published versions", async () => {
    const s = await as("admin");
    const draft = await mockApi.mapVersion(s, A, "mapv_alder_gate2");
    expect(await err(mockApi.publishMapVersion(s, A, draft.id, { confirmNoSensitiveDetails: false }, mapEtag(draft.version)))).toEqual({
      status: 422,
      code: "validation_failed",
    });
    expect((await err(mockApi.publishMapVersion(s, A, draft.id, { confirmNoSensitiveDetails: true }, '"v0"'))).status).toBe(412);
    expect((await err(mockApi.publishMapVersion(s, A, "mapv_alder_winter", { confirmNoSensitiveDetails: true }, mapEtag(1)))).code).toBe(
      "version_processing",
    );
    const live = await mockApi.mapVersion(s, A, "mapv_alder_2026");
    expect((await err(mockApi.publishMapVersion(s, A, live.id, { confirmNoSensitiveDetails: true }, mapEtag(live.version)))).code).toBe(
      "already_published",
    );
  });

  it("publishes a draft, supersedes the old one and residents see the new map", async () => {
    const s = await as("admin");
    const draft = await mockApi.mapVersion(s, A, "mapv_alder_gate2");
    const out = await mockApi.publishMapVersion(s, A, draft.id, { confirmNoSensitiveDetails: true }, mapEtag(draft.version));
    expect(out.status).toBe("published");
    expect((await mockApi.mapVersion(s, A, "mapv_alder_2026")).status).toBe("superseded");
    const { map } = await mockApi.campMap(await as("resident"), A);
    expect(map?.versionId).toBe(draft.id);
    expect(map?.type).toBe("pdf");
  });

  it("republishes a superseded version", async () => {
    const s = await as("admin");
    const old = await mockApi.mapVersion(s, A, "mapv_alder_2025");
    await mockApi.publishMapVersion(s, A, old.id, { confirmNoSensitiveDetails: true }, mapEtag(old.version));
    expect((await mockApi.campMap(await as("resident"), A)).map?.versionId).toBe(old.id);
  });

  it("creates a processing version from an upload and validates the label", async () => {
    const s = await as("admin");
    const uploadId = await uploadFor("admin", A);
    expect((await err(mockApi.createMapVersion(s, A, { uploadId, label: "ab" }))).status).toBe(422);
    const v = await mockApi.createMapVersion(s, A, { uploadId, label: "Spring 2027 with new pool" });
    expect(v.status).toBe("processing");
    expect(v.fileType).toBe("image");
    expect((await err(mockApi.createMapVersion(s, A, { uploadId, label: "Again" }))).code).toBe("duplicate");
  });

  it("deletes drafts only", async () => {
    const s = await as("admin");
    expect((await err(mockApi.deleteMapVersion(s, A, "mapv_alder_2025"))).code).toBe("published_version");
    await mockApi.deleteMapVersion(s, A, "mapv_alder_gate2");
    expect((await err(mockApi.mapVersion(s, A, "mapv_alder_gate2"))).status).toBe(404);
  });
});
