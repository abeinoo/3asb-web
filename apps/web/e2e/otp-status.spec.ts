/**
 * One-time-code status against REAL Work Pulse (PR #292): the join code step polls the
 * real status endpoint, and the contact status endpoints are called with real sessions,
 * CSRF and ownership.
 *
 * Development cannot switch an OTP flow on (the fake adapter is live only in Rails' test
 * environment, by design), so a real start can never create a challenge. Only that one
 * request, POST /registration_requests, is answered here, with the body REAL Rails gives
 * for a challenge seeded into the E2E database (work-pulse/seed_otp_challenges.rb).
 * Everything after it is real: link resolve, every status read, verify, resend.
 * Delivery progress is moved in the E2E database between reads, as the delivery job and
 * Meta callbacks would move it.
 *
 * Needs, besides the README's setup: E2E_WORK_PULSE_DIR (the Work Pulse checkout serving
 * E2E_WORK_PULSE_ORIGIN) and the E2E-only ACTIVE_RECORD_ENCRYPTION_* keys that server uses.
 * Work Pulse allows 60 status reads per 15 minutes per IP: the 2-minute test (@long) is
 * run on its own, after restarting Rails (see the README).
 */
import { execFileSync } from "node:child_process";
import { expect, test, type Page, type Request } from "@playwright/test";
import {
  axeViolations,
  SCREENSHOT_DIR,
  sessionFile,
  useLocale,
  type Locale,
} from "./support";

const WORK_PULSE_DIR = process.env["E2E_WORK_PULSE_DIR"];
const ORIGIN = process.env["E2E_WORK_PULSE_ORIGIN"] ?? "http://127.0.0.1:3001";
const E2E_DB = "work_pulse_3asb_e2e";
const STATUS_PATH = "/api/v1/registration_requests/status";
const SEED_SCRIPT = decodeURIComponent(
  new URL("work-pulse/seed_otp_challenges.rb", import.meta.url).pathname,
);

test.skip(
  !WORK_PULSE_DIR,
  "Set E2E_WORK_PULSE_DIR to the Work Pulse checkout serving the E2E database (see e2e/README.md).",
);

interface Seeded {
  registration_link: string;
  registration: { public_id: string; token: string }[];
  contact: Record<
    "contact_verification" | "contact_change",
    { public_id: string; token: string }
  >;
}

/** Synthetic challenges in the E2E database, created by real Rails code (guarded to that database). */
function seed(count: number): Seeded {
  const out = execFileSync(
    "bin/rails",
    ["runner", SEED_SCRIPT, String(count)],
    {
      cwd: WORK_PULSE_DIR,
      env: {
        ...process.env,
        DB_NAME: E2E_DB,
        SOLID_QUEUE_IN_PUMA: "false",
        RAILS_ENV: "development",
      },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  return JSON.parse(out.trim().split("\n").at(-1)!) as Seeded;
}

/**
 * What the delivery job, the WhatsApp → SMS fallback and Work Pulse itself would do to a
 * challenge. Fixed statements, the E2E database only, one challenge by its UUID.
 */
const MOVES = {
  // A late WhatsApp failure: the code is invalidated; the SMS replacement is queued.
  fallbackQueued:
    "delivery_channel = 'sms', delivery_state = 'queued', code_digest = NULL, code_issued_at = NULL, code_expires_at = NULL, fallback_at = now(), fallback_reason = 'recipient'",
  // The new SMS code: its own 5 minutes.
  fallbackSent:
    "delivery_channel = 'sms', delivery_state = 'submitted', code_digest = md5(random()::text), code_issued_at = now(), code_expires_at = now() + interval '5 minutes'",
  delivered: "delivery_state = 'delivered'",
  failed:
    "delivery_state = 'failed', code_digest = NULL, code_issued_at = NULL",
  locked: "status = 'locked', attempts_count = 5",
  superseded: "status = 'cancelled', cancel_reason = 'superseded'",
  lifetimeOver: "created_at = now() - interval '31 minutes'",
  resendOpen: "last_sent_at = now() - interval '2 minutes'",
} as const;

function move(publicId: string, change: keyof typeof MOVES): void {
  if (!/^[0-9a-f-]{36}$/.test(publicId)) throw new Error("not a challenge id");
  const sql = `UPDATE verification_challenges SET ${MOVES[change]}, updated_at = now() WHERE public_id = '${publicId}'`;
  const out = execFileSync(
    "psql",
    [
      "-h",
      "127.0.0.1",
      "-U",
      "postgres",
      "-d",
      E2E_DB,
      "-v",
      "ON_ERROR_STOP=1",
      "-Atc",
      sql,
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PGTZ: "UTC" }, // Rails stores UTC in timestamp-without-time-zone columns
    },
  );
  expect(out.trim()).toBe("UPDATE 1");
}

/** Every status read the page makes, with its body, timing, overlap and cache header. */
function watchStatus(page: Page) {
  const reads: {
    at: number;
    url: string;
    body: string | null;
    cache?: string;
    status?: number;
  }[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const isStatus = (request: Request) =>
    new URL(request.url()).pathname === STATUS_PATH;
  page.on("request", (request) => {
    if (!isStatus(request)) return;
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    reads.push({
      at: Date.now(),
      url: request.url(),
      body: request.postData(),
    });
  });
  const done = (request: Request) => {
    if (isStatus(request)) inFlight -= 1;
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  page.on("response", (response) => {
    if (!isStatus(response.request())) return;
    const read = reads.findLast(
      (entry) => entry.url === response.url() && entry.status === undefined,
    );
    if (read)
      Object.assign(read, {
        cache: response.headers()["cache-control"],
        status: response.status(),
      });
  });
  return { reads, maxInFlight: () => maxInFlight };
}

const COPY = {
  en: {
    first: /^First name/,
    last: /^Last name/,
    phone: /^Mobile number/,
    whatsapp: "WhatsApp",
    send: "Send code",
    codeTitle: "Confirm it's you",
    pendingWhatsapp: "Sending your code by WhatsApp.",
    pendingSms: "Sending your code by text message.",
    waiting: "Your code is on its way.",
    fallback:
      "WhatsApp couldn't deliver the code, so we're sending it by text message instead.",
    expires: "The code expires in",
    failed: "We couldn't send the code.",
    ended: "This verification has ended. Start again.",
    locked: "Too many wrong codes. Start again to get a new one.",
    unreachable: "We can't check on your code right now.",
    wrong: "That code isn't right.",
    verify: "Verify",
    resend: "Send a new code",
    restart: "Start again",
    joinTitle: "Join a business",
  },
  ar: {
    first: /^الاسم الأول/,
    last: /^اسم العائلة/,
    phone: /^رقم الجوال/,
    whatsapp: "واتساب",
    send: "أرسل الرمز",
    codeTitle: "أكّد هويتك",
    pendingWhatsapp: "جارٍ إرسال رمزك عبر واتساب.",
    pendingSms: "جارٍ إرسال رمزك برسالة نصية.",
    waiting: "رمزك في الطريق إليك.",
    fallback:
      "تعذّر توصيل الرمز عبر واتساب، لذا نرسله إليك برسالة نصية بدلًا من ذلك.",
    expires: "تنتهي صلاحية الرمز بعد",
    failed: "تعذّر إرسال الرمز.",
    ended: "انتهى هذا التحقق. ابدأ من جديد.",
    locked: "",
    unreachable: "",
    wrong: "",
    verify: "",
    resend: "",
    restart: "",
    joinTitle: "انضم إلى نشاط تجاري",
  },
} as const;

/**
 * Invite link (real resolve) → details → code step. Only the start is answered here,
 * with the body real Rails gives for the seeded challenge.
 */
async function openCodeStep(
  page: Page,
  seeded: Seeded,
  index: number,
  locale: Locale = "en",
) {
  const challenge = seeded.registration[index]!;
  const copy = COPY[locale];
  const real = await page.request.post(`${ORIGIN}${STATUS_PATH}`, {
    data: { challenge_token: challenge.token },
  });
  expect(real.status()).toBe(200);
  const startBody = await real.text();
  let startIntercepted = 0;
  await page.route("**/api/v1/registration_requests", async (route) => {
    startIntercepted += 1;
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: startBody,
    });
  });
  await useLocale(page, locale);
  await page.goto(
    `/join?registration_token=${encodeURIComponent(seeded.registration_link)}`,
  );
  await page.getByRole("textbox", { name: copy.first }).fill("Salma");
  await page.getByRole("textbox", { name: copy.last }).fill("E2E");
  await page.getByRole("textbox", { name: copy.phone }).fill("0100 000 0000"); // answered above: never reaches Rails
  // React Aria keeps the native radio visually hidden: press its visible label.
  await page.locator("label").filter({ hasText: copy.whatsapp }).click();
  await expect(page.getByRole("radio", { name: copy.whatsapp })).toBeChecked();
  await page.getByRole("button", { name: copy.send }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: copy.codeTitle }),
  ).toBeVisible();
  return { challenge, startIntercepted: () => startIntercepted };
}

/** The countdown on screen, in seconds (Latin or Arabic-Indic digits, bidi isolates ignored). */
async function countdownSeconds(
  page: Page,
  locale: Locale = "en",
): Promise<number | null> {
  const text = await page
    .getByText(COPY[locale].expires)
    .textContent({ timeout: 1_000 })
    .catch(() => null);
  const ascii = text?.replace(/[٠-٩]/g, (digit) =>
    String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)),
  );
  const match = ascii?.match(/(\d+):(\d\d)/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const settleReads = (page: Page, ms: number) => page.waitForTimeout(ms);

test.describe("join code step against real Work Pulse status", () => {
  test.describe.configure({ mode: "serial" });
  let seeded: Seeded;
  test.beforeAll(() => {
    seeded = seed(10);
  });

  test("polls every 5 s with the token in the body only, never overlapping, never cached; the expiry is Rails'", async ({
    page,
  }) => {
    test.setTimeout(90_000); // three 5 s reads, then 12 s with none after delivered
    const status = watchStatus(page);
    const { challenge } = await openCodeStep(page, seeded, 0);
    await expect(page.getByText(COPY.en.pendingWhatsapp)).toBeVisible();
    const shown = await countdownSeconds(page);
    expect(shown).toBeGreaterThan(580); // Rails' 10-minute WhatsApp expiry, as served
    expect(shown).toBeLessThanOrEqual(600);

    await expect
      .poll(() => status.reads.length, { timeout: 20_000 })
      .toBeGreaterThanOrEqual(3);
    const gaps = status.reads
      .slice(1)
      .map((read, i) => read.at - status.reads[i]!.at);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(4_800);
      expect(gap).toBeLessThanOrEqual(7_000);
    }
    for (const read of status.reads) {
      expect(read.url).not.toContain(challenge.token);
      expect(JSON.parse(read.body ?? "{}")).toEqual({
        challenge_token: challenge.token,
      });
    }
    await expect
      .poll(() => status.reads.filter((read) => read.status === 200).length)
      .toBeGreaterThanOrEqual(3);
    expect(
      status.reads
        .filter((read) => read.status !== undefined)
        .every((read) => read.cache === "no-store"),
    ).toBe(true);
    expect(status.maxInFlight()).toBe(1);
    expect(page.url()).not.toContain(challenge.token);

    move(challenge.public_id, "delivered");
    await expect(page.getByText(COPY.en.pendingWhatsapp)).toBeHidden({
      timeout: 10_000,
    });
    const after = status.reads.length;
    await settleReads(page, 12_000);
    expect(status.reads.length).toBe(after); // stopped at delivered
  });

  test("follows a real WhatsApp → SMS fallback: waiting with no countdown, then the new 5-minute expiry", async ({
    page,
  }) => {
    const status = watchStatus(page);
    const { challenge } = await openCodeStep(page, seeded, 1);
    move(challenge.public_id, "fallbackQueued");
    await expect(page.getByText(COPY.en.waiting)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(COPY.en.fallback)).toBeVisible();
    await expect(page.getByText(COPY.en.expires)).toBeHidden(); // no code is usable: no countdown

    move(challenge.public_id, "fallbackSent");
    await expect(page.getByText(COPY.en.pendingSms)).toBeVisible({
      timeout: 10_000,
    });
    const shown = await countdownSeconds(page);
    expect(shown).toBeLessThanOrEqual(300); // replaced by Rails' shorter SMS expiry, never the old 10 minutes
    expect(shown).toBeGreaterThan(285);
    await expect(page.getByText(COPY.en.fallback)).toBeVisible(); // says which channel, without claiming delivery

    move(challenge.public_id, "delivered");
    await expect(page.getByText(COPY.en.pendingSms)).toBeHidden({
      timeout: 10_000,
    });
    const after = status.reads.length;
    await settleReads(page, 11_000);
    expect(status.reads.length).toBe(after);
  });

  test("says when no channel could deliver, and stops", async ({ page }) => {
    const status = watchStatus(page);
    const { challenge } = await openCodeStep(page, seeded, 2);
    move(challenge.public_id, "failed");
    await expect(page.getByText(COPY.en.failed)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(COPY.en.pendingWhatsapp)).toBeHidden();
    const after = status.reads.length;
    await settleReads(page, 11_000);
    expect(status.reads.length).toBe(after);
  });

  for (const [index, change, message] of [
    [3, "superseded", COPY.en.ended],
    [4, "locked", COPY.en.locked],
    [5, "lifetimeOver", COPY.en.ended],
  ] as const) {
    test(`ends the challenge when Rails answers it is over (${change}), without starting a new one`, async ({
      page,
    }) => {
      const status = watchStatus(page);
      const { challenge, startIntercepted } = await openCodeStep(
        page,
        seeded,
        index,
      );
      move(challenge.public_id, change);
      await expect(page.getByText(message)).toBeVisible({ timeout: 10_000 });
      expect(status.reads.at(-1)?.status).toBe(422);
      await expect(
        page.getByRole("button", { name: COPY.en.verify }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: COPY.en.resend }),
      ).toHaveCount(0);
      const after = status.reads.length;
      await settleReads(page, 11_000);
      expect(status.reads.length).toBe(after);
      expect(startIntercepted()).toBe(1); // never a new challenge by itself
    });
  }

  test("stops polling once a code is submitted (real verify answers otp.invalid)", async ({
    page,
  }) => {
    const status = watchStatus(page);
    await openCodeStep(page, seeded, 6);
    await page
      .getByRole("textbox", { name: /^Verification code/ })
      .fill("000000");
    await page.getByRole("button", { name: COPY.en.verify }).click();
    await expect(page.getByText(COPY.en.wrong)).toBeVisible();
    const after = status.reads.length;
    await settleReads(page, 12_000);
    expect(status.reads.length).toBe(after);
  });

  test("stops polling when the step goes away (Start again)", async ({
    page,
  }) => {
    const status = watchStatus(page);
    await openCodeStep(page, seeded, 7);
    await expect.poll(() => status.reads.length, { timeout: 10_000 }).toBe(1);
    await page.getByRole("button", { name: COPY.en.restart }).last().click();
    await expect(
      page.getByRole("heading", { level: 1, name: COPY.en.joinTitle }),
    ).toBeVisible();
    await settleReads(page, 11_000);
    expect(status.reads.length).toBe(1);
  });

  test("a network failure is retried at most three times in a row, then said", async ({
    page,
  }) => {
    const status = watchStatus(page);
    await openCodeStep(page, seeded, 8);
    await page.route(`**${STATUS_PATH}`, (route) =>
      route.abort("internetdisconnected"),
    );
    await expect(page.getByText(COPY.en.unreachable)).toBeVisible({
      timeout: 25_000,
    });
    await settleReads(page, 11_000);
    expect(status.reads).toHaveLength(3);
    expect(status.reads.every((read) => read.status === undefined)).toBe(true);
  });

  test("a resend is real: Rails refuses it (no live channel here) and the step keeps the same challenge", async ({
    page,
  }) => {
    const status = watchStatus(page);
    move(seeded.registration[9]!.public_id, "resendOpen");
    move(seeded.registration[9]!.public_id, "delivered"); // nothing to poll
    const { challenge, startIntercepted } = await openCodeStep(page, seeded, 9);
    const resent = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
        "/api/v1/registration_requests/resend",
    );
    await page.getByRole("button", { name: COPY.en.resend }).click();
    const response = await resent;
    expect(response.status()).toBe(422);
    expect(JSON.parse(response.request().postData() ?? "{}")).toEqual({
      challenge_token: challenge.token,
    });
    expect((await response.json()).error.details[0].code).toMatch(/^otp\./);
    await expect(page.getByRole("alert")).toBeVisible();
    await settleReads(page, 6_000);
    expect(status.reads).toHaveLength(0);
    expect(startIntercepted()).toBe(1);
  });
});

test.describe("Arabic, right to left, against real Work Pulse status", () => {
  test("waiting, fallback and countdown read correctly in Arabic", async ({
    page,
  }) => {
    const seeded = seed(1);
    const challenge = seeded.registration[0]!;
    await openCodeStep(page, seeded, 0, "ar");
    expect(await page.locator("html").getAttribute("dir")).toBe("rtl");
    await expect(page.getByText(COPY.ar.pendingWhatsapp)).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/otp-status-ar-1280-whatsapp-pending.png`,
      fullPage: true,
    });

    move(challenge.public_id, "fallbackQueued");
    await expect(page.getByText(COPY.ar.waiting)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(COPY.ar.fallback)).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/otp-status-ar-1280-fallback-waiting.png`,
      fullPage: true,
    });

    move(challenge.public_id, "fallbackSent");
    await expect(page.getByText(COPY.ar.pendingSms)).toBeVisible({
      timeout: 10_000,
    });
    const shown = await countdownSeconds(page, "ar");
    expect(shown).toBeLessThanOrEqual(300);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/otp-status-ar-320-sms-countdown.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    expect(await axeViolations(page)).toEqual([]);
    move(challenge.public_id, "delivered");
  });
});

test.describe("contact status endpoints: real session, CSRF and ownership", () => {
  let seeded: Seeded;
  test.beforeAll(() => {
    seeded = seed(0);
  });

  const call = (page: Page, path: string, token: string, withCsrf: boolean) =>
    page.evaluate(
      async ({ path, token, withCsrf }) => {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Accept: "application/json",
        };
        if (withCsrf) {
          const csrf = await (
            await fetch("/api/v1/auth/csrf", {
              headers: { Accept: "application/json" },
            })
          ).json();
          headers["X-CSRF-Token"] = csrf.data.csrf_token;
        }
        const response = await fetch(path, {
          method: "POST",
          headers,
          body: JSON.stringify({ challenge_token: token }),
        });
        return {
          status: response.status,
          cache: response.headers.get("cache-control"),
          body: await response.json().catch(() => null),
        };
      },
      { path, token, withCsrf },
    );

  for (const purpose of ["contact_verification", "contact_change"] as const) {
    const path = `/api/v1/me/${purpose === "contact_verification" ? "contact_verifications" : "contact_changes"}/status`;

    test(`${purpose}: signed out → 401, never cached`, async ({ page }) => {
      await page.goto("/sign-in");
      const answer = await call(
        page,
        path,
        seeded.contact[purpose].token,
        true,
      );
      expect([answer.status, answer.cache]).toEqual([401, "no-store"]);
    });

    test.describe(() => {
      test.use({ storageState: sessionFile("staff") });
      test(`${purpose}: the owner of the challenge reads it with CSRF; without the token Rails refuses`, async ({
        page,
      }) => {
        await page.goto("/");
        const refused = await call(
          page,
          path,
          seeded.contact[purpose].token,
          false,
        );
        expect([refused.status, refused.cache]).toEqual([403, "no-store"]);

        const answer = await call(
          page,
          path,
          seeded.contact[purpose].token,
          true,
        );
        expect([answer.status, answer.cache]).toEqual([200, "no-store"]);
        expect(answer.body.data).toMatchObject({
          channel: "whatsapp",
          delivery_state: "submitted",
          challenge_token: seeded.contact[purpose].token,
        });
        expect(Object.keys(answer.body.data).sort()).toEqual([
          "challenge_token",
          "channel",
          "delivery_channel",
          "delivery_state",
          "destination_hint",
          "expires_at",
          "resend_available_at",
          "resends_remaining",
        ]);
      });
    });

    test.describe(() => {
      test.use({ storageState: sessionFile("owner") });
      test(`${purpose}: another user's challenge answers otp.not_found, even to the business owner`, async ({
        page,
      }) => {
        await page.goto("/");
        const answer = await call(
          page,
          path,
          seeded.contact[purpose].token,
          true,
        );
        expect([
          answer.status,
          answer.cache,
          answer.body.error.details[0].code,
        ]).toEqual([422, "no-store", "otp.not_found"]);
      });
    });
  }
});

test.describe("activation against real Work Pulse", () => {
  test("its code step never polls status", async ({ page }) => {
    const reads: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/v1/auth/activation/status")
        reads.push(request.url());
    });
    // The start is answered here (no channel can be live in development) with a pending
    // WhatsApp challenge, which is exactly when polling would begin if it were allowed.
    await page.route("**/api/v1/auth/activation", (route) =>
      route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            challenge_token: "activation-not-real",
            channel: "whatsapp",
            delivery_channel: "whatsapp",
            delivery_state: "queued",
            destination_hint: "+20 ••• ••• ••00",
            expires_at: new Date(Date.now() + 300_000).toISOString(),
            resend_available_at: new Date(Date.now() + 60_000).toISOString(),
            resends_remaining: 3,
          },
          meta: {},
          request_id: "e2e",
        }),
      }),
    );
    await useLocale(page, "en");
    await page.goto("/activate");
    await page
      .getByRole("textbox", { name: /^Mobile number/ })
      .fill("0100 000 0000");
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Check your messages" }),
    ).toBeVisible();
    await page.waitForTimeout(12_000);
    expect(reads).toEqual([]);
  });

  test("its real status endpoint answers a token it never issued with the generic otp.not_found", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    const answer = await page.evaluate(async () => {
      const response = await fetch("/api/v1/auth/activation/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ challenge_token: "never-issued" }),
      });
      return {
        status: response.status,
        cache: response.headers.get("cache-control"),
        body: await response.json(),
      };
    });
    expect([
      answer.status,
      answer.cache,
      answer.body.error.details[0].code,
    ]).toEqual([422, "no-store", "otp.not_found"]);
  });
});

test.describe("@long polling window against real Work Pulse", () => {
  test("stops after 2 minutes while delivery is still pending", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const seeded = seed(1);
    const status = watchStatus(page);
    await openCodeStep(page, seeded, 0);
    await settleReads(page, 135_000);
    expect(status.reads.length).toBeGreaterThanOrEqual(23);
    expect(status.reads.length).toBeLessThanOrEqual(24);
    expect(status.reads.every((read) => read.status === 200)).toBe(true);
    const last = status.reads.at(-1)!.at - status.reads[0]!.at;
    expect(last).toBeLessThanOrEqual(120_000);
    expect(status.maxInFlight()).toBe(1);
  });
});
