import type { MeAccess } from "@3asb/api";
import { describe, expect, it } from "vitest";
import { hasAnyPermissionHint, hasPermissionHint, permissionScopeHint, selfServiceHint } from "./access";
import { directionFor, intlLocaleTag, resolveLocale, toAppLocale } from "./locale";

const access: MeAccess = {
  role: "staff",
  assigned_role: { id: 4, name: "Branch supervisor" },
  permissions: ["employees.view", "attendance.view"],
  scopes: {
    "attendance.view": { type: "branch", scope: "selected_branches", branch_ids: [2, 5] },
  },
  branches: [{ id: 2, name: "North", active: true }],
  self_service: { requests: true, advances: false },
};

describe("access hints (UI only; Rails authorizes)", () => {
  it("reads the permission list exactly as /me returned it", () => {
    expect(hasPermissionHint(access, "employees.view")).toBe(true);
    expect(hasPermissionHint(access, "payroll.view")).toBe(false);
    expect(hasAnyPermissionHint(access, ["payroll.view", "attendance.view"])).toBe(true);
    expect(hasAnyPermissionHint(access, [])).toBe(false);
  });

  it("does not infer permissions from the role", () => {
    const owner: MeAccess = { ...access, role: "owner", permissions: [] };
    expect(hasPermissionHint(owner, "employees.view")).toBe(false);
  });

  it("returns scopes unchanged and never widens them", () => {
    expect(permissionScopeHint(access, "attendance.view")).toEqual(access.scopes["attendance.view"]);
    expect(permissionScopeHint(access, "employees.view")).toBeNull();
    expect(permissionScopeHint(access, "constructor")).toBeNull();
  });

  it("treats only an explicit true as a self-service hint", () => {
    expect(selfServiceHint(access, "requests")).toBe(true);
    expect(selfServiceHint(access, "advances")).toBe(false);
    expect(selfServiceHint(access, "missing")).toBe(false);
    expect(selfServiceHint(access, "hasOwnProperty")).toBe(false);
  });
});

describe("resolveLocale (FD-16, architecture §7)", () => {
  const me = {
    user: { preferred_locale: "en" },
    session: { locale: "ar" },
    business: { default_locale: "ar" },
  };

  it("prefers the choice stored on this device", () => {
    expect(resolveLocale({ stored: "ar", me })).toBe("ar");
  });

  it("then mirrors Rails: user → session → business", () => {
    expect(resolveLocale({ me })).toBe("en");
    expect(resolveLocale({ me: { ...me, user: { preferred_locale: null } } })).toBe("ar");
    expect(resolveLocale({ me: { business: { default_locale: "en" } } })).toBe("en");
  });

  it("then the device languages, then Arabic", () => {
    expect(resolveLocale({ deviceLanguages: ["fr-FR", "en-GB"] })).toBe("en");
    expect(resolveLocale({ deviceLanguages: ["fr-FR"] })).toBe("ar");
    expect(resolveLocale({})).toBe("ar");
  });

  it("ignores unsupported stored values", () => {
    expect(resolveLocale({ stored: "de", me })).toBe("en");
  });
});

describe("locale helpers", () => {
  it("maps direction and tags", () => {
    expect(directionFor("ar")).toBe("rtl");
    expect(directionFor("en")).toBe("ltr");
    expect(toAppLocale("AR-sa")).toBe("ar");
    expect(toAppLocale("en_US")).toBe("en");
    expect(toAppLocale("")).toBeNull();
    expect(intlLocaleTag({ locale: "ar", numberingSystem: "arab", calendar: "gregory" })).toBe("ar-u-ca-gregory-nu-arab");
  });
});
