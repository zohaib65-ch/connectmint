// Map domain contract: one method per endpoint in docs/api-contract.md.
// The image and file endpoints (GET …/map/versions/{versionId}/image and …/file) return binaries the browser loads
// directly from the URLs in these records, so they have no method here.
import type { Session } from "../../contract";
import type { CampMap, CreateMapVersionInput, MapVersion } from "./types";

export interface MapApi {
  // GET /camps/{campId}/map → { map: CampMap | null }. Only the current published version (MAP-01, GDE-01).
  campMap(session: Session, campId: string): Promise<{ map: CampMap | null }>;
  // GET /camps/{campId}/map/versions (ADM only; 403 otherwise)
  mapVersions(session: Session, campId: string): Promise<{ items: MapVersion[] }>;
  // GET /camps/{campId}/map/versions/{versionId} (ADM only)
  mapVersion(session: Session, campId: string, versionId: string): Promise<MapVersion>;
  // POST /camps/{campId}/map/versions { uploadId, label, notes? } → 201 MapVersion (processing). 409 duplicate, 422
  createMapVersion(session: Session, campId: string, input: CreateMapVersionInput): Promise<MapVersion>;
  // POST /camps/{campId}/map/versions/{versionId}/publish { confirmNoSensitiveDetails: true }, If-Match.
  // 409 version_processing, already_published; 412; 422 confirmation_required
  publishMapVersion(
    session: Session,
    campId: string,
    versionId: string,
    input: { confirmNoSensitiveDetails: boolean },
    ifMatch: string,
  ): Promise<MapVersion>;
  // DELETE /camps/{campId}/map/versions/{versionId} → 204. 409 published_version
  deleteMapVersion(session: Session, campId: string, versionId: string): Promise<void>;
}
