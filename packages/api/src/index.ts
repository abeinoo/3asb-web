// Platform-neutral entry: contract types only, no runtime code, no DOM.
// Safe to import from packages/core and, later, from apps/mobile.
//
// The types come from the vendored, generated src/schema.d.ts (Work Pulse
// clients/api-client, pinned in SOURCE.json). Never hand-write API types.
import type { components, operations, paths } from "./schema";

export type { components, operations, paths };

type Schemas = components["schemas"];

/** The signed-in user's context from GET /api/v1/me. UI convenience only: Rails authorizes every action. */
export type MeContext = Schemas["MeContext"];
export type MeAccess = MeContext["access"];
export type MeBusiness = MeContext["business"];

export type LegacySuccess = Schemas["LegacySuccess"];
export type LegacyError = Schemas["LegacyError"];
export type StandardSuccess = Schemas["StandardSuccess"];
export type StandardError = Schemas["StandardError"];
export type DeviseUnauthenticated = Schemas["DeviseUnauthenticated"];
export type Pagination = Schemas["Pagination"];

/** The closed set of `error.code` values the standard contract can return. */
export type StandardErrorCode = StandardError["error"]["code"];
export type StandardErrorDetail = StandardError["error"]["details"][number];
