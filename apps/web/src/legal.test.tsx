import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { backend } from "./test/backend";
import { renderApp } from "./test/renderApp";

const PRIVACY_SECTIONS = [
  "1. Introduction and scope",
  "2. Account and contact information",
  "3. Business and employee information",
  "4. Attendance and work records",
  "5. Identity documents and uploaded images",
  "6. WhatsApp codes and Meta",
  "7. Google Sign-In",
  "8. How we use information",
  "9. Sharing with businesses and service providers",
  "10. Storage, security, retention and deletion",
  "11. Your rights and privacy requests",
  "12. Children's privacy",
  "13. Changes to this policy",
  "14. Contact us",
];

const article = () => screen.getByRole("main").querySelector("article")!;

describe("Privacy Policy (/privacy-policy)", () => {
  it("opens without an account and asks Work Pulse nothing", async () => {
    const { app } = renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    expect(app.router.state.location.pathname).toBe("/privacy-policy");
    expect(backend.log).toEqual([]);
    expect(document.title).toBe("Privacy Policy · 3asb");
  });

  it("stays open for a signed-in user (no redirect into the app)", async () => {
    backend.signedIn = true;
    const { app } = renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    expect(app.router.state.location.pathname).toBe("/privacy-policy");
  });

  it("has the fourteen sections, each listed in the contents", async () => {
    renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    const headings = within(article()).getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual(PRIVACY_SECTIONS);
    const contents = screen.getByRole("navigation", { name: "On this page" });
    expect(within(contents).getAllByRole("link").map((link) => link.textContent)).toEqual(PRIVACY_SECTIONS);
  });

  it("a contents link moves focus to its section without leaving the page", async () => {
    const { app } = renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    const contents = screen.getByRole("navigation", { name: "On this page" });
    await userEvent.setup().click(within(contents).getByRole("link", { name: "7. Google Sign-In" }));
    expect(document.activeElement).toBe(within(article()).getByRole("heading", { level: 2, name: "7. Google Sign-In" }));
    expect(app.router.state.location.pathname).toBe("/privacy-policy");
  });

  it("shows the draft notice and marks every missing owner fact", async () => {
    renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    expect(screen.getByRole("note").textContent).toMatch(/^Draft\./);
    const placeholders = [...document.querySelectorAll("mark[data-placeholder]")].map((mark) => mark.textContent);
    expect(placeholders).toContain("[To be provided: effective date]");
    expect(placeholders).not.toContain("[To be provided: privacy contact email]");
    expect(placeholders.every((text) => /^\[To be provided: .+\]$/.test(text ?? ""))).toBe(true);
  });

  it.each([
    ["en", "/privacy-policy", "Privacy Policy"],
    ["en", "/data-deletion", "Data deletion instructions"],
    ["ar", "/privacy-policy", "سياسة الخصوصية"],
    ["ar", "/data-deletion", "تعليمات حذف البيانات"],
  ] as const)("%s %s: the privacy contact is a clickable mailto link", async (locale, path, title) => {
    renderApp({ path, locale });
    await screen.findByRole("heading", { level: 1, name: title });
    const email = within(article()).getByRole("link", { name: "privacy@3asb.com" });
    expect(email.getAttribute("href")).toBe("mailto:privacy@3asb.com");
    expect(email.getAttribute("dir")).toBe("ltr");
  });

  it("links out safely and to the data deletion instructions inside the app", async () => {
    const { app } = renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    const google = within(article()).getByRole("link", { name: "Google Account permissions" });
    expect(google.getAttribute("href")).toBe("https://myaccount.google.com/permissions");
    expect(google.getAttribute("rel")).toBe("noopener noreferrer");
    await userEvent.setup().click(within(article()).getByRole("link", { name: "data deletion instructions" }));
    await screen.findByRole("heading", { level: 1, name: "Data deletion instructions" });
    expect(app.router.state.location.pathname).toBe("/data-deletion");
  });

  it("switches to Arabic and right-to-left at once, and back", async () => {
    renderApp({ path: "/privacy-policy" });
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    expect(document.documentElement.dir).toBe("ltr");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Change language to العربية" }));
    await screen.findByRole("heading", { level: 1, name: "سياسة الخصوصية" });
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.title).toBe("سياسة الخصوصية · عصب");
    expect(within(article()).getAllByRole("heading", { level: 2 })).toHaveLength(PRIVACY_SECTIONS.length);
    expect(screen.getByRole("navigation", { name: "محتويات الصفحة" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "غيّر اللغة إلى English" }));
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    await waitFor(() => expect(document.documentElement.dir).toBe("ltr"));
    expect(backend.log).toEqual([]);
  });

  it("opens in Arabic for an Arabic reader, with Arabic placeholders", async () => {
    renderApp({ path: "/privacy-policy", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "سياسة الخصوصية" });
    expect(document.documentElement.dir).toBe("rtl");
    const placeholders = [...document.querySelectorAll("mark[data-placeholder]")].map((mark) => mark.textContent);
    expect(placeholders.length).toBeGreaterThan(0);
    expect(placeholders.every((text) => /^\[يُستكمل: .+\]$/.test(text ?? ""))).toBe(true);
  });
});

describe("Data deletion instructions (/data-deletion)", () => {
  it("opens without an account and links back to the Privacy Policy", async () => {
    const { app } = renderApp({ path: "/data-deletion" });
    await screen.findByRole("heading", { level: 1, name: "Data deletion instructions" });
    expect(backend.log).toEqual([]);
    expect(within(article()).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
      "1. If you are an employee",
      "2. If you own or manage a business",
      "3. Ask us directly",
      "4. What is deleted and what is kept",
      "5. Google and WhatsApp",
    ]);
    const legal = screen.getByRole("navigation", { name: "Legal" });
    await userEvent.setup().click(within(legal).getByRole("link", { name: "Privacy Policy" }));
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    expect(app.router.state.location.pathname).toBe("/privacy-policy");
  });

  it("is available in Arabic", async () => {
    renderApp({ path: "/data-deletion", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تعليمات حذف البيانات" });
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("sign-in links to the legal pages", () => {
  const legalLinks = () => {
    const nav = screen.getByRole("navigation", { name: /^(Legal|الصفحات القانونية)$/ });
    return within(nav).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]);
  };

  it("shows Privacy Policy and Data deletion on sign-in, and opens them without signing in", async () => {
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(legalLinks()).toEqual([
      ["Privacy Policy", "/privacy-policy"],
      ["Data deletion", "/data-deletion"],
    ]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Privacy Policy" }));
    await screen.findByRole("heading", { level: 1, name: "Privacy Policy" });
    expect(app.router.state.location.pathname).toBe("/privacy-policy");

    app.router.history.back();
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await user.click(screen.getByRole("link", { name: "Data deletion" }));
    await screen.findByRole("heading", { level: 1, name: "Data deletion instructions" });
    expect(app.router.state.location.pathname).toBe("/data-deletion");
  });

  it("are in Arabic, right to left, on the Arabic sign-in", async () => {
    renderApp({ path: "/sign-in", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    expect(document.documentElement.dir).toBe("rtl");
    expect(legalLinks()).toEqual([
      ["سياسة الخصوصية", "/privacy-policy"],
      ["حذف البيانات", "/data-deletion"],
    ]);
  });

  it("stay on the other sign-in steps", async () => {
    renderApp({ path: "/sign-in?step=email" });
    await screen.findByRole("heading", { level: 1 });
    expect(legalLinks()).toEqual([
      ["Privacy Policy", "/privacy-policy"],
      ["Data deletion", "/data-deletion"],
    ]);
  });
});
