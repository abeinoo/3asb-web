import { LOCALE_STORAGE_KEY, SUPPORTED_LOCALES } from "@3asb/core";
import { shellCatalogs, type ShellMessageId } from "@3asb/i18n";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createIntl } from "react-intl";
import { describe, expect, it } from "vitest";
import { backend } from "./test/backend";
import { meContext } from "./test/fixtures";
import { renderApp } from "./test/renderApp";
import faviconAr from "../../../docs/brand/identity/logo-v1/svg/favicon-ar.svg";
import faviconEn from "../../../docs/brand/identity/logo-v1/svg/favicon.svg";

describe("Arabic and English, RTL and LTR", () => {
  it("Arabic renders right-to-left with Arabic copy and the Arabic favicon", async () => {
    const icon = document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
    renderApp({ path: "/sign-in", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.title).toBe("تسجيل الدخول · عصب");
    expect(icon.getAttribute("href")).toBe(faviconAr);
    expect(faviconAr).not.toBe(faviconEn);
    icon.remove();
  });

  it("the language switch flips direction and copy at once and saves the choice on this device only", async () => {
    renderApp({ path: "/sign-in", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    const before = backend.log.length;
    const toggle = screen.getByRole("button", { name: "غيّر اللغة إلى English" });
    expect(toggle.querySelector("[lang]")?.getAttribute("lang")).toBe("en");
    await userEvent.setup().click(toggle);
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.documentElement.lang).toBe("en");
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(backend.log.slice(before)).toEqual([]); // no API call: the API has no locale endpoint (FD-16)
  });

  it("without a device choice, the account's preferred language applies after sign-in", async () => {
    backend.signedIn = true;
    backend.me = meContext({ preferredLocale: "ar" });
    renderApp({ path: "/", locale: "en", localeIsChoice: false });
    await screen.findByRole("heading", { level: 1, name: "أهلًا، Mona" });
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("a device choice wins over the account's preferred language", async () => {
    backend.signedIn = true;
    backend.me = meContext({ preferredLocale: "ar" });
    renderApp({ path: "/", locale: "en", localeIsChoice: true });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    await waitFor(() => expect(document.documentElement.dir).toBe("ltr"));
  });

  it("user data is isolated so an English name reads correctly in Arabic", async () => {
    backend.signedIn = true;
    renderApp({ path: "/", locale: "ar" });
    const heading = await screen.findByRole("heading", { level: 1, name: "أهلًا، Mona" });
    expect(heading.querySelector("bdi")?.textContent).toBe("Mona");
  });

  it("the Arabic shell reads the business date from /me in the provisional Latin digits (FD-17, T1)", async () => {
    backend.signedIn = true;
    renderApp({ path: "/", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "أهلًا، Mona" });
    const date = screen.getByText(/2026/);
    expect(date.className).toContain("figures");
    expect(date.textContent).not.toMatch(/[٠-٩]/);
  });
});

describe("message catalogs at runtime", () => {
  const samples: Record<string, string | number> = { name: "Mona", seconds: 3, count: 11, role: "Cashier", section: "X", id: "req-1", login: "+201012345678", phone: "+201012345678", destination: "+20 ••78", email: "someone@example.test", time: "4:59", query: "nile", business: "Nile Bakery", step: 1, total: 4, percent: 0.5 };

  it.each(SUPPORTED_LOCALES)("every %s shell message is valid ICU and formats without error", (locale) => {
    const errors: unknown[] = [];
    const intl = createIntl({ locale, messages: shellCatalogs[locale].messages, onError: (error) => errors.push(error) });
    for (const id of Object.keys(shellCatalogs[locale].messages) as ShellMessageId[]) {
      const text = intl.formatMessage({ id }, samples);
      expect(text, `${locale}.${id}`).not.toMatch(/[{}]/);
    }
    expect(errors).toEqual([]);
  });

  it("Arabic plurals pick the right form", () => {
    const intl = createIntl({ locale: "ar", messages: shellCatalogs.ar.messages });
    const branches = (count: number) => intl.formatMessage({ id: "home.branches" }, { count });
    expect(branches(0)).toBe("لا توجد فروع");
    expect(branches(1)).toBe("فرع واحد");
    expect(branches(2)).toBe("فرعان");
    expect(branches(3)).toBe("3 فروع");
    expect(branches(11)).toBe("11 فرعًا");
    expect(branches(100)).toBe("100 فرع");
  });
});
