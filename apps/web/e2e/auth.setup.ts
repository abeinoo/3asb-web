import { expect, test as setup } from "@playwright/test";
import { SESSION_ACCOUNTS, sessionFile, signIn, SYNTHETIC_BUSINESS, useLocale } from "./support";

for (const account of SESSION_ACCOUNTS) {
  setup(`sign in ${account} once`, async ({ page }) => {
    await useLocale(page, "en");
    await signIn(page, "en", account);
    // A guard, not a test: stop at once unless this Rails serves the synthetic E2E business.
    const me = await page.evaluate(async () => (await fetch("/api/v1/me", { headers: { Accept: "application/json" } })).json());
    expect((me as { data?: { business?: { name?: string } } }).data?.business?.name).toBe(SYNTHETIC_BUSINESS);
    await page.context().storageState({ path: sessionFile(account) });
  });
}
