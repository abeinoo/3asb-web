/**
 * Sign-in, sign-out and the session context, exactly as the contract describes
 * them (architecture §6.1). Rails authenticates and authorizes; nothing here
 * decides who may do what.
 */
import type { MeContext } from "@3asb/api";
import { ApiError, unwrap } from "@3asb/core";
import { queryOptions } from "@tanstack/react-query";
import { api, call, csrf } from "./client";

export const meQueryKey = ["getMe"] as const;

/** GET /api/v1/me (getMe). */
export async function fetchMe(): Promise<MeContext> {
  const success = unwrap(await call(() => api().GET("/api/v1/me")));
  if (!success.data) {
    // The contract marks data optional on the 200; a 200 without it cannot start a session.
    throw new ApiError({ status: success.status, code: "internal_error", message: "", requestId: success.requestId, contract: "unparsed" });
  }
  return success.data;
}

export const meQueryOptions = queryOptions({
  queryKey: meQueryKey,
  queryFn: fetchMe,
  // /me is no-store on the server; a minute avoids refetching on every navigation.
  staleTime: 60_000,
});

export interface Credentials {
  login: string;
  password: string;
}

/**
 * csrf (T0) → POST /auth/login with T0 → csrf again (T1; T0 is now refused) → /me.
 * Throws ApiError or NetworkError. Never retried: the caller shows the error.
 */
export async function signIn(credentials: Credentials): Promise<MeContext> {
  await csrf.refresh();
  unwrap(await call(() => api().POST("/api/v1/auth/login", { body: credentials })));
  await csrf.refresh();
  return fetchMe();
}

/**
 * DELETE /auth/logout. A 401 means the session had already ended, which is the
 * outcome the user asked for. On a 403 the token may be stale (CG-002: a CSRF
 * refusal looks like any other 403), so it is re-read for the next attempt; the
 * write itself is not retried.
 */
export async function signOut(): Promise<void> {
  await csrf.ensure();
  const result = await call(() => api().DELETE("/api/v1/auth/logout"));
  if (!result.ok && result.error.code !== "unauthenticated") {
    if (result.error.code === "forbidden") await csrf.refresh().catch(() => csrf.clear());
    throw result.error;
  }
  csrf.clear();
}
