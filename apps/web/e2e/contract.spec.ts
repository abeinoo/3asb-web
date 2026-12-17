/**
 * Runtime checks of contract behaviour the UI depends on, against local Work
 * Pulse. Findings feed docs/backend-bugs/. Evidence is sanitized: statuses,
 * codes and key names only; no tokens, cookies or personal data.
 */
import { expect, test } from "@playwright/test";
import { sessionFile, useLocale } from "./support";

type Probe = { status: number; contentType: string | null; body: unknown };

/** Replaces values with their types, keeping keys and error codes, so evidence carries no data. */
function shape(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.length ? [shape(value[0])] : [];
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, shape(v, k)]));
  }
  if (key === "code" || key === "success") return value;
  return typeof value;
}

test.beforeEach(async ({ page }) => useLocale(page, "en"));

test.describe("as staff without a role", () => {
  test.use({ storageState: sessionFile("staff") });

  test("CG-002: a CSRF refusal and a permission refusal look the same", async ({ page }, testInfo) => {
    await page.goto("/app/");
    const probes = await page.evaluate(async () => {
      const read = async (response: Response): Promise<Probe> => ({
        status: response.status,
        contentType: response.headers.get("content-type"),
        body: await response.json().catch(() => null),
      });
      const headers = { Accept: "application/json" };
      // A browser write with a wrong token (the session itself is valid).
      const csrfRefused = await read(
        await fetch("/api/v1/auth/logout", { method: "DELETE", headers: { ...headers, "X-CSRF-Token": "not-a-valid-token" } }),
      );
      // listBranches requires manage_branches (contract summary); this user has none.
      const permissionRefused = await read(await fetch("/api/v1/branches", { headers }));
      return { csrfRefused, permissionRefused };
    });

    const evidence = {
      csrfRefused: { ...probes.csrfRefused, body: shape(probes.csrfRefused.body) },
      permissionRefused: { ...probes.permissionRefused, body: shape(probes.permissionRefused.body) },
    };
    await testInfo.attach("cg-002-evidence.json", { body: JSON.stringify(evidence, null, 2), contentType: "application/json" });
    console.log(`CG-002 evidence ${JSON.stringify(evidence)}`);

    expect(probes.csrfRefused.status).toBe(403);
    expect(probes.permissionRefused.status).toBe(403);
  });
});

test.describe("as owner", () => {
  test.use({ storageState: sessionFile("owner") });

  test("GET /me returns every field the MeContext schema requires", async ({ page }, testInfo) => {
    await page.goto("/app/");
    const body = (await page.evaluate(async () => (await fetch("/api/v1/me", { headers: { Accept: "application/json" } })).json())) as {
      data: Record<string, Record<string, unknown>>;
    };
    const me = body.data;
    await testInfo.attach("me-shape.json", { body: JSON.stringify(shape(me), null, 2), contentType: "application/json" });
    for (const key of ["user", "employee", "business", "access", "session", "features"]) expect(me, key).toHaveProperty(key);
    for (const key of ["id", "first_name", "last_name", "full_name", "active", "owner"]) expect(me["user"], `user.${key}`).toHaveProperty(key);
    for (const key of ["id", "name", "timezone", "default_locale", "currency", "business_day_start_hour", "business_date"]) {
      expect(me["business"], `business.${key}`).toHaveProperty(key);
    }
    for (const key of ["role", "permissions", "scopes", "branches", "self_service"]) {
      expect(me["access"], `access.${key}`).toHaveProperty(key);
    }
    for (const key of ["realm", "locale"]) expect(me["session"], `session.${key}`).toHaveProperty(key);
    expect(me["business"]?.["business_date"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

test("CG-001: the CSRF token arrives in data.csrf_token, documented only in prose", async ({ page }) => {
  await page.goto("/app/sign-in");
  const body = await page.evaluate(async () => (await fetch("/api/v1/auth/csrf", { headers: { Accept: "application/json" } })).json());
  expect(shape(body)).toEqual({ success: true, data: { csrf_token: "string", header: "string", param: "string" }, meta: {}, request_id: "string" });
});
