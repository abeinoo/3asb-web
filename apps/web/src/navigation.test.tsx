import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { backend } from "./test/backend";
import { meContext } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

function navLinks() {
  const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
  return within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent);
}

describe("permission-driven navigation", () => {
  it("a staff member without permissions sees home and the caller-scoped sections only", async () => {
    backend.signedIn = true;
    backend.me = meContext({ role: "staff", permissions: [] });
    renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(navLinks()).toEqual(["Home", "Attendance", "Shifts", "Requests", "Advances", "Adjustments", "Payroll"]);
    expect(screen.queryByRole("link", { name: "Branches" })).toBeNull();
  });

  it("permissions from /me add their sections, grouped and labelled", async () => {
    backend.signedIn = true;
    backend.me = meContext({ permissions: ["view_employees", "manage_branches"] });
    renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(navLinks()).toEqual([
      "Home",
      "Employees",
      "Attendance",
      "Shifts",
      "Requests",
      "Advances",
      "Adjustments",
      "Payroll",
      "Branches",
    ]);
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
    expect(within(nav).getByRole("list", { name: "Organization" })).toBeTruthy();
  });

  it("marks the current page, moves focus to the page after navigation, and shows an honest placeholder", async () => {
    backend.signedIn = true;
    renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    const nav = screen.getAllByRole("navigation", { name: "Main" })[0]!;
    expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe("page");

    await userEvent.setup().click(within(nav).getByRole("link", { name: "Holidays" }));
    await screen.findByRole("heading", { level: 1, name: "Holidays" });
    expect(within(nav).getByRole("link", { name: "Holidays" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBeNull();
    expect(document.activeElement?.id).toBe("main");
    expect(document.title).toBe("Holidays · 3asb");
    expect(screen.getByRole("heading", { level: 2, name: "Holidays isn't available in 3asb yet" })).toBeTruthy();
    // A placeholder fetches nothing beyond the session.
    expect(backend.log.filter((entry) => !entry.includes("/me") && !entry.includes("/auth/"))).toEqual([]);
  });

  it.each(["/no-such-section", "/a/b/c"])("an unknown address (%s) shows not-found within the shell", async (path) => {
    backend.signedIn = true;
    renderApp({ path });
    await screen.findByRole("heading", { level: 1, name: "Page not found" });
    expect(screen.getAllByRole("navigation", { name: "Main" }).length).toBeGreaterThan(0);
  });

  it("offers no Account & security page: not in the header, not in the mobile menu, not at /account", async () => {
    backend.signedIn = true;
    const { app } = renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    const banner = screen.getByRole("banner");
    expect(within(banner).queryByRole("link", { name: /account/i })).toBeNull();
    expect(within(banner).getByRole("button", { name: "Sign out" })).toBeTruthy(); // sign-out stays
    expect(within(banner).getAllByText("Mona Test", { exact: false }).length).toBeGreaterThan(0); // the name stays

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Menu" }));
    const dialog = await screen.findByRole("dialog", { name: "Main" });
    expect(within(dialog).queryByRole("link", { name: /account/i })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Sign out" })).toBeTruthy();
    await user.keyboard("{Escape}");

    // The old address is just an unknown section now, not a page.
    await app.router.navigate({ to: "/$section", params: { section: "account" } });
    expect(screen.queryByRole("heading", { level: 1, name: /Account/ })).toBeNull();
    expect(backend.log.some((entry) => entry.includes("external_identities"))).toBe(false);
  });

  it("the mobile menu is a labelled dialog that closes when a link is followed", async () => {
    backend.signedIn = true;
    renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Menu" }));
    const dialog = await screen.findByRole("dialog", { name: "Main" });
    await user.click(within(dialog).getByRole("link", { name: "Shifts" }));
    await screen.findByRole("heading", { level: 1, name: "Shifts" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the home summary shows /me facts: business, business date (not the device date), access", async () => {
    backend.signedIn = true;
    backend.me = meContext({ role: "staff", permissions: [] });
    renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    const summary = screen.getByRole("region", { name: "Synthetic Trading Co." });
    expect(summary.textContent).toContain("Wednesday, December 16, 2026");
    expect(summary.textContent).toContain("Staff · Role: Cashier · 2 branches");
  });
});
