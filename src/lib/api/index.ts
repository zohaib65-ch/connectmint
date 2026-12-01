// The service layer. Server Components and Server Actions call `api`; components never import an adapter.
// NEXT_PUBLIC_API_MODE=mock (default) | real.

import "server-only";
import type { ConnectMintApi, MockControls } from "./contract";
import { httpApi } from "./http";
import { mockApi, mockControls } from "./mock";

export const apiMode: "mock" | "real" = process.env.NEXT_PUBLIC_API_MODE === "real" ? "real" : "mock";

export const api: ConnectMintApi = apiMode === "real" ? httpApi : mockApi;

/** Account switcher and demo reset. Null in real mode, so callers must handle its absence. */
export const mock: MockControls | null = apiMode === "mock" ? mockControls : null;

export { ApiError } from "./errors";
export type { Session } from "./contract";
