import { describe, expect, it } from "vitest";
import { findSection, isSectionVisible, SECTIONS, visibleGroups } from "./sections";

const ids = (permissions: string[]) => visibleGroups({ permissions }).flatMap((group) => group.sections.map((s) => s.id));

const SIGNED_IN_ONLY = ["attendance", "shifts", "requests", "advances", "adjustments", "payroll"];

describe("navigation rules (presentation only)", () => {
  it("a user with no permissions sees only the sections the contract opens to every caller", () => {
    expect(ids([])).toEqual(SIGNED_IN_ONLY);
  });

  it("named permissions add exactly their sections", () => {
    expect(ids(["manage_branches"])).toEqual([...SIGNED_IN_ONLY, "branches"]);
    expect(ids(["view_employees"])).toEqual(["employees", ...SIGNED_IN_ONLY]);
    expect(ids(["manage_settings"])).toEqual([...SIGNED_IN_ONLY, "departments", "job-titles"]);
    expect(ids(["manage_employees"])).toEqual([...SIGNED_IN_ONLY, "job-titles"]);
    expect(ids(["manage_evaluation_templates"])).toEqual([...SIGNED_IN_ONLY, "departments"]);
    expect(ids(["manage_holidays"])).toEqual([...SIGNED_IN_ONLY, "holidays"]);
  });

  it("does not infer anything from a role name or an unknown permission", () => {
    expect(ids(["owner", "admin", "manage_everything"])).toEqual(SIGNED_IN_ONLY);
  });

  it("groups appear in a fixed order and empty groups are dropped", () => {
    expect(visibleGroups({ permissions: [] }).map((g) => g.group)).toEqual(["time", "pay"]);
    expect(visibleGroups({ permissions: ["view_employees", "manage_holidays"] }).map((g) => g.group)).toEqual([
      "people",
      "time",
      "pay",
      "organization",
    ]);
  });

  it("every rule is traceable to its contract summary: each named permission appears in the quoted text", () => {
    for (const section of SECTIONS) {
      expect(section.contract.startsWith(`${section.operationId}: `), section.id).toBe(true);
      if (section.rule.kind === "any-permission") {
        for (const permission of section.rule.permissions) expect(section.contract, section.id).toContain(permission);
      } else {
        expect(section.contract, section.id).toMatch(/caller's scope|any authenticated user|visible to the caller/);
      }
    }
  });

  it("section ids are unique and findable", () => {
    expect(new Set(SECTIONS.map((s) => s.id)).size).toBe(SECTIONS.length);
    expect(findSection("payroll")?.operationId).toBe("listPayrollPeriods");
    expect(findSection("nope")).toBeUndefined();
    expect(isSectionVisible(findSection("branches")!, { permissions: [] })).toBe(false);
  });
});
