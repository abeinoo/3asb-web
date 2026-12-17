/**
 * Permission-driven navigation (architecture §6.3). PRESENTATION ONLY.
 *
 * `/me` access hints decide what to show; Rails (Pundit) still decides what is
 * allowed on every request, so every screen must handle 403 and 404 anyway.
 *
 * Each rule is taken from the summary of the section's list operation in the
 * pinned contract (Work Pulse c59055c0, docs/api/openapi.yaml), quoted in
 * `contract`. The contract does not enumerate permission names or map them to
 * operations (CG-003), so nothing here goes beyond those summaries:
 * - a summary that names permissions → shown when /me holds any of them;
 * - a summary that says "the caller's scope" or "any authenticated user" →
 *   shown to every signed-in user, because Rails returns the rows that user may
 *   see (possibly none).
 *
 * The sections themselves are placeholders until their phase (3 and 4); none
 * is built in Phase 2.
 */
import type { MeContext, operations } from "@3asb/api";
import { hasAnyPermissionHint } from "@3asb/core";
import type { ShellMessageId } from "@3asb/i18n";

export type SectionGroup = "people" | "time" | "pay" | "organization";

export type VisibilityRule =
  | { kind: "signed-in" }
  | { kind: "any-permission"; permissions: readonly string[] };

export interface NavSection {
  id: string;
  group: SectionGroup;
  label: ShellMessageId;
  rule: VisibilityRule;
  /** The list operation the rule is read from; checked against the pinned contract at compile time. */
  operationId: keyof operations;
  /** That operation's summary in openapi.yaml, quoted. */
  contract: string;
}

export const GROUP_ORDER: readonly SectionGroup[] = ["people", "time", "pay", "organization"];

export const GROUP_LABELS: Readonly<Record<SectionGroup, ShellMessageId>> = {
  people: "nav.group.people",
  time: "nav.group.time",
  pay: "nav.group.pay",
  organization: "nav.group.organization",
};

const SIGNED_IN: VisibilityRule = { kind: "signed-in" };

export const SECTIONS: readonly NavSection[] = [
  {
    id: "employees",
    group: "people",
    label: "nav.employees",
    // Without view_employees the list holds only the caller, so a "People" section would mislead.
    rule: { kind: "any-permission", permissions: ["view_employees"] },
    operationId: "listEmployees",
    contract: "listEmployees: Employees within the caller's view_employees scope (without it, only the caller)",
  },
  {
    id: "attendance",
    group: "time",
    label: "nav.attendance",
    rule: SIGNED_IN,
    operationId: "listAttendanceRecords",
    contract: "listAttendanceRecords: Attendance records in the caller's scope (unpaginated)",
  },
  {
    id: "shifts",
    group: "time",
    label: "nav.shifts",
    rule: SIGNED_IN,
    operationId: "listShifts",
    contract: "listShifts: Active shifts of the business (any authenticated user)",
  },
  {
    id: "requests",
    group: "pay",
    label: "nav.requests",
    rule: SIGNED_IN,
    operationId: "listEmployeeRequests",
    contract: "listEmployeeRequests: Requests in the caller's scope (unpaginated)",
  },
  {
    id: "advances",
    group: "pay",
    label: "nav.advances",
    rule: SIGNED_IN,
    operationId: "listAdvances",
    contract: "listAdvances: Salary advances in the caller's scope",
  },
  {
    id: "adjustments",
    group: "pay",
    label: "nav.adjustments",
    rule: SIGNED_IN,
    operationId: "listAdjustments",
    contract: "listAdjustments: Standalone payroll adjustments visible to the caller (PayrollAdjustmentPolicy::Scope)",
  },
  {
    id: "payroll",
    group: "pay",
    label: "nav.payroll",
    rule: SIGNED_IN,
    operationId: "listPayrollPeriods",
    contract: "listPayrollPeriods: Payroll periods visible to the caller (status-gated, unpaginated)",
  },
  {
    id: "branches",
    group: "organization",
    label: "nav.branches",
    rule: { kind: "any-permission", permissions: ["manage_branches"] },
    operationId: "listBranches",
    contract: "listBranches: Branches (locations) of the business (manage_branches)",
  },
  {
    id: "departments",
    group: "organization",
    label: "nav.departments",
    rule: { kind: "any-permission", permissions: ["manage_evaluation_templates", "manage_settings"] },
    operationId: "listDepartments",
    contract: "listDepartments: Departments of the business (manage_evaluation_templates or manage_settings)",
  },
  {
    id: "job-titles",
    group: "organization",
    label: "nav.jobTitles",
    rule: { kind: "any-permission", permissions: ["manage_employees", "manage_settings"] },
    operationId: "listJobTitles",
    contract: "listJobTitles: Job titles of the business (manage_employees or manage_settings)",
  },
  {
    id: "holidays",
    group: "organization",
    label: "nav.holidays",
    rule: { kind: "any-permission", permissions: ["manage_holidays"] },
    operationId: "listHolidays",
    contract: "listHolidays: The business's holiday calendar for a year (manage_holidays)",
  },
];

export function findSection(id: string): NavSection | undefined {
  return SECTIONS.find((section) => section.id === id);
}

/** A UI hint only: whether to show a section to this user. */
export function isSectionVisible(section: NavSection, access: Pick<MeContext["access"], "permissions">): boolean {
  return section.rule.kind === "signed-in" || hasAnyPermissionHint(access, section.rule.permissions);
}

export interface VisibleGroup {
  group: SectionGroup;
  sections: NavSection[];
}

/** The visible sections, grouped in display order; empty groups are dropped. */
export function visibleGroups(access: Pick<MeContext["access"], "permissions">): VisibleGroup[] {
  return GROUP_ORDER.map((group) => ({
    group,
    sections: SECTIONS.filter((section) => section.group === group && isSectionVisible(section, access)),
  })).filter((entry) => entry.sections.length > 0);
}
