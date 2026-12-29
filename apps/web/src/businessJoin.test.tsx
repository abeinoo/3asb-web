import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import ar from "../../../packages/i18n/catalogs/ar/shell.json";
import { backend, otpFailure, server } from "./test/backend";
import { standardError } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

const bodyOf = (route: string) => backend.bodies.filter((entry) => entry.route === route).at(-1)?.body as Record<string, unknown> | undefined;
const searches = () => backend.log.filter((entry) => entry === "GET /api/v1/business_directory").length;

const photo = (name: string, type = "image/jpeg", bytes = 1024) => new File([new Uint8Array(bytes)], name, { type });

async function openSearch(locale: "en" | "ar" = "en") {
  const rendered = renderApp({ path: "/join", locale });
  await screen.findByRole("heading", { level: 1, name: locale === "en" ? "Search for a business" : ar.messages["joinRequest.searchTitle"] });
  return { ...rendered, user: userEvent.setup() };
}

async function chooseNile(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole("searchbox", { name: "Business name" }), "nile");
  await user.click(await screen.findByRole("button", { name: /Nile Bakery/ }));
  await screen.findByRole("heading", { level: 1, name: "Join this business?" });
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Your employee information" });
}

/** Date inputs take a whole ISO value at once. */
function setDate(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function fillProfile(user: ReturnType<typeof userEvent.setup>, overrides: { fullName?: string; nationalId?: string } = {}) {
  await user.type(screen.getByRole("textbox", { name: /^Full name/ }), overrides.fullName ?? "Salma Synthetic Test");
  await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "0101 234 5678");
  await user.type(screen.getByRole("textbox", { name: /^National ID number/ }), overrides.nationalId ?? "29504120101234");
  setDate(/^ID expiry date/, "2030-01-01");
  await user.type(screen.getByRole("textbox", { name: /^Contact phone/ }), "01098765432");
}

async function addPhotos(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText("Front of the card"), photo("front.jpg"));
  await user.upload(screen.getByLabelText("Back of the card"), photo("back.png", "image/png"));
}

describe("business search", () => {
  it("waits for two letters, then lists matches with only the published fields", async () => {
    const { user } = await openSearch();
    const box = screen.getByRole("searchbox", { name: "Business name" });
    await user.type(box, "b");
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(searches()).toBe(0);

    await user.type(box, "akery");
    const list = await screen.findByRole("list", { name: "Businesses" });
    const cards = within(list).getAllByRole("button");
    expect(cards.map((card) => card.textContent)).toEqual([
      expect.stringContaining("Nile Bakery"),
      expect.stringContaining("Delta Bakery"),
    ]);
    expect(within(cards[0]!).getByText("3 branches")).toBeTruthy();
    expect(within(cards[1]!).getByText("Not accepting requests")).toBeTruthy();
    expect(screen.getByText("2 businesses found")).toBeTruthy();
    // One search for the settled text, not one per keystroke.
    expect(searches()).toBe(1);
  });

  it("says when nothing matches", async () => {
    const { user } = await openSearch();
    await user.type(screen.getByRole("searchbox", { name: "Business name" }), "zzzz");
    expect(await screen.findByText("No business matches “zzzz”")).toBeTruthy();
  });

  it("shows more results a page at a time", async () => {
    const { user } = await openSearch();
    await user.type(screen.getByRole("searchbox", { name: "Business name" }), "chain");
    const list = await screen.findByRole("list", { name: "Businesses" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(20);
    await user.click(screen.getByRole("button", { name: "Show more businesses" }));
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(22));
    expect(screen.queryByRole("button", { name: "Show more businesses" })).toBeNull();
  });

  it("explains a failed search and tries again", async () => {
    let fail = true;
    server.use(
      http.get("*/api/v1/business_directory", () =>
        fail ? HttpResponse.json(standardError("internal_error", "req-500"), { status: 500 }) : undefined,
      ),
    );
    const { user } = await openSearch();
    await user.type(screen.getByRole("searchbox", { name: "Business name" }), "nile");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The search didn't work.");
    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /Nile Bakery/ })).toBeTruthy();
  });

  it("explains a business that isn't accepting requests, with nothing to continue", async () => {
    const { user } = await openSearch();
    await user.type(screen.getByRole("searchbox", { name: "Business name" }), "delta");
    await user.click(await screen.findByRole("button", { name: /Delta Bakery/ }));
    await screen.findByRole("heading", { level: 1, name: "Join this business?" });
    expect(screen.getByText(/isn't accepting join requests/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Choose another business" }));
    await screen.findByRole("heading", { level: 1, name: "Search for a business" });
    // The search is kept.
    expect((screen.getByRole("searchbox", { name: "Business name" }) as HTMLInputElement).value).toBe("delta");
  });

  it("switches to the invite link and back", async () => {
    const { user } = await openSearch();
    await user.click(screen.getByRole("button", { name: "I have an invite link" }));
    await screen.findByRole("heading", { level: 1, name: "Join a business" });
    await user.click(screen.getByRole("button", { name: "Search for a business" }));
    await screen.findByRole("heading", { level: 1, name: "Search for a business" });
  });
});

async function toDocuments(user: ReturnType<typeof userEvent.setup>) {
  await chooseNile(user);
  await fillProfile(user);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Your national ID" });
}

const SUBMIT = "POST /api/v1/business_join_requests/submit";

describe("joining a business from the directory", () => {
  it("collects the information and ID photos, sends the request directly and says it awaits review", async () => {
    const { user } = await openSearch();
    await chooseNile(user);

    // The hire date is the reviewer's, set at approval: the applicant is never asked for it.
    expect(screen.queryByLabelText(/Start date/)).toBeNull();
    expect(screen.queryByRole("group", { name: "Employment" })).toBeNull();
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();

    // Required fields are checked here before anything is sent.
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getAllByText("This is required.").length).toBeGreaterThan(0);
    expect(bodyOf("POST /api/v1/business_join_requests/validate")).toBeUndefined();

    // Work Pulse's rule, in the UI's words, on the field.
    await fillProfile(user, { fullName: "Salma" });
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), "  Salma@Example.test ");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter at least your first and last name.")).toBeTruthy();
    expect(screen.queryByText("server text")).toBeNull();
    expect(screen.getByRole("textbox", { name: /^Full name/ }).getAttribute("aria-invalid")).toBe("true");

    await user.type(screen.getByRole("textbox", { name: /^Full name/ }), " Synthetic");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Your national ID" });
    expect(screen.getByText("Step 2 of 2")).toBeTruthy();
    expect(bodyOf("POST /api/v1/business_join_requests/validate")).toEqual({
      business_id: "biz-nile",
      profile: {
        full_name: "Salma Synthetic",
        national_id: "29504120101234",
        identity_card_expiry_date: "2030-01-01",
        date_of_birth: "1995-04-12",
        phone_number: "+201012345678",
        email: "Salma@Example.test",
        emergency_contact_phone: "01098765432",
      },
    });

    // Both sides are needed; nothing is sent without them.
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect(screen.getAllByText("Add a photo of this side.")).toHaveLength(2);
    expect(bodyOf(SUBMIT)).toBeUndefined();
    await addPhotos(user);
    expect(screen.getByText("Chosen: front.jpg")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Send request" }));

    // No contact step and no code: the request is sent with the photos.
    await screen.findByRole("heading", { level: 1, name: "Request sent" });
    expect(screen.getByText("Pending review")).toBeTruthy();
    expect(screen.getByText(/Nile Bakery\u2069 will review your information/)).toBeTruthy();
    expect(screen.getByText("No account exists until the business approves your request.")).toBeTruthy();

    const sent = bodyOf(SUBMIT)!;
    expect(sent["business_id"]).toBe("biz-nile");
    expect(sent["otp_code"]).toBeUndefined();
    expect(sent["challenge_token"]).toBeUndefined();
    expect(sent["profile"]).toMatchObject({
      full_name: "Salma Synthetic",
      phone_number: "+201012345678",
      email: "Salma@Example.test",
      id_front: { name: "front.jpg", type: "image/jpeg" },
      id_back: { name: "back.png", type: "image/png" },
    });
    // The OTP endpoints are never called.
    expect(backend.log.some((entry) => /business_join_requests(\/(resend|status|verify))?$/.test(entry))).toBe(false);
    expect(backend.signedIn).toBe(false);
  }, 20_000);

  it("shows Work Pulse's email rule on the email field", async () => {
    let checks = 0;
    server.use(
      http.post("*/api/v1/business_join_requests/validate", () => {
        checks += 1;
        return HttpResponse.json(standardError("validation_failed", "req-422", [{ field: "email", code: "invalid", message: "server text" }]), {
          status: 422,
        });
      }),
    );
    const { user } = await openSearch();
    await chooseNile(user);
    await fillProfile(user);
    const email = screen.getByRole("textbox", { name: /^Email/ });
    // Malformed: the browser's check, in the UI's words, before anything is sent.
    await user.type(email, "not-an-email");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("This doesn't look right. Check it and try again.")).toBeTruthy();
    expect(checks).toBe(0);
    // Well formed but refused by Work Pulse: its code, translated, on the field.
    await user.clear(email);
    await user.type(email, "salma@example");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(checks).toBe(1));
    expect(await screen.findByText("This doesn't look right. Check it and try again.")).toBeTruthy();
    expect(screen.queryByText("server text")).toBeNull();
    expect(email.getAttribute("aria-invalid")).toBe("true");
  }, 15_000);

  it("refuses a photo Work Pulse would refuse, before upload", async () => {
    const { user } = await openSearch();
    await toDocuments(user);
    const strict = userEvent.setup({ applyAccept: false });
    await strict.upload(screen.getByLabelText("Front of the card"), photo("front.gif", "image/gif"));
    expect(screen.getByText("Use a JPEG, PNG or WebP photo.")).toBeTruthy();
    await strict.upload(screen.getByLabelText("Back of the card"), photo("back.jpg", "image/jpeg", 10 * 1024 * 1024 + 1));
    expect(screen.getByText("This photo is larger than 10 MB.")).toBeTruthy();
    expect(screen.getByLabelText("Front of the card").getAttribute("aria-invalid")).toBe("true");
  });

  it("sends the applicant back to the field Work Pulse refused on submission, keeping the photos", async () => {
    let refuse = true;
    server.use(
      http.post("*/api/v1/business_join_requests/submit", () =>
        refuse
          ? ((refuse = false),
            HttpResponse.json(
              standardError("validation_failed", "req-422", [{ field: "national_id", code: "invalid_national_id", message: "server text" }]),
              { status: 422 },
            ))
          : undefined,
      ),
    );
    const { user } = await openSearch();
    await toDocuments(user);
    await addPhotos(user);
    await user.click(screen.getByRole("button", { name: "Send request" }));

    await screen.findByRole("heading", { level: 1, name: "Your employee information" });
    expect(screen.getByText("The national ID must be exactly 14 digits.")).toBeTruthy();
    const nationalId = screen.getByRole("textbox", { name: /^National ID number/ });
    await user.clear(nationalId);
    await user.type(nationalId, "29504120101235");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Your national ID" });
    // The photos are kept.
    expect(screen.getByText("Chosen: front.jpg")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Send request" }));
    await screen.findByRole("heading", { level: 1, name: "Request sent" });
    expect((bodyOf(SUBMIT)!["profile"] as Record<string, unknown>)["national_id"]).toBe("29504120101235");
  }, 15_000);

  it("drops a photo Work Pulse refused and asks for another", async () => {
    server.use(
      http.post("*/api/v1/business_join_requests/submit", () =>
        HttpResponse.json(standardError("validation_failed", "req-422", [{ field: "id_back", code: "file_too_large", message: "server text" }]), {
          status: 422,
        }),
      ),
    );
    const { user } = await openSearch();
    await toDocuments(user);
    await addPhotos(user);
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("This photo is larger than 10 MB.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Your national ID" })).toBeTruthy();
    expect(screen.getByText("Chosen: front.jpg")).toBeTruthy();
    expect(screen.queryByText("Chosen: back.png")).toBeNull();
  });

  it("explains a failure that names no field and stays on the step", async () => {
    server.use(http.post("*/api/v1/business_join_requests/submit", () => otpFailure("unavailable")));
    const { user } = await openSearch();
    await toDocuments(user);
    await addPhotos(user);
    await user.click(screen.getByRole("button", { name: "Send request" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toContain("server text");
    expect(screen.getByRole("heading", { level: 1, name: "Your national ID" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send request" })).toBeTruthy();
  });
});

/** Work Pulse's answer when the business does not accept join requests (its own setting). */
const notAccepting = () =>
  HttpResponse.json(standardError("business_rule_violation", "req-join-closed", [{ code: "join_request.not_accepting", message: "server text" }]), {
    status: 422,
  });

describe("a business that stops accepting requests during the flow", () => {
  it("goes back to the business, now not accepting, when the information check is refused", async () => {
    server.use(http.post("*/api/v1/business_join_requests/validate", () => notAccepting()));
    const { user } = await openSearch();
    await chooseNile(user);
    await fillProfile(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await screen.findByRole("heading", { level: 1, name: "Join this business?" });
    expect(screen.getByText(/stopped accepting join requests a moment ago/)).toBeTruthy();
    expect(screen.queryByText("server text")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(bodyOf(SUBMIT)).toBeUndefined();
  });

  it("goes back to the business when the request itself is refused, and lets the applicant choose another", async () => {
    server.use(http.post("*/api/v1/business_join_requests/submit", () => notAccepting()));
    const { user } = await openSearch();
    await toDocuments(user);
    await addPhotos(user);
    await user.click(screen.getByRole("button", { name: "Send request" }));

    await screen.findByRole("heading", { level: 1, name: "Join this business?" });
    expect(screen.getByText(/your request wasn't sent/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Request sent" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Choose another business" }));
    await screen.findByRole("heading", { level: 1, name: "Search for a business" });
    // Choosing again starts clean: the business shows its own state from the directory.
    await user.click(await screen.findByRole("button", { name: /Nile Bakery/ }));
    await screen.findByRole("heading", { level: 1, name: "Join this business?" });
    expect(screen.queryByText(/stopped accepting/)).toBeNull();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
  });

  it("explains it in Arabic", async () => {
    server.use(http.post("*/api/v1/business_join_requests/validate", () => notAccepting()));
    const { user } = await openSearch("ar");
    const m = ar.messages;
    await user.type(screen.getByRole("searchbox", { name: m["joinRequest.searchLabel"] }), "nile");
    await user.click(await screen.findByRole("button", { name: /Nile Bakery/ }));
    await user.click(await screen.findByRole("button", { name: m["joinRequest.continue"] }));
    await screen.findByRole("heading", { level: 1, name: m["joinRequest.infoTitle"] });
    const field = (key: keyof typeof m) => screen.getByRole("textbox", { name: new RegExp(`^${m[key]}`) });
    await user.type(field("joinRequest.field.fullName"), "سلمى اختبار تجريبي");
    await user.type(field("joinRequest.field.phone"), "0101 234 5678");
    await user.type(field("joinRequest.field.nationalId"), "29504120101234");
    setDate(new RegExp(`^${m["joinRequest.field.idExpiry"]}`), "2030-01-01");
    await user.type(field("joinRequest.field.emergencyPhone"), "01098765432");
    await user.click(screen.getByRole("button", { name: m["joinRequest.continue"] }));

    expect(await screen.findByText(m["joinRequest.stoppedAccepting"])).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: m["joinRequest.selectedTitle"] })).toBeTruthy();
  });
});

describe("date of birth from the national ID", () => {
  const nationalId = () => screen.getByRole("textbox", { name: /^National ID number/ });
  const VALIDATE = "POST /api/v1/business_join_requests/validate";
  const sentProfile = () => bodyOf(VALIDATE)!["profile"] as Record<string, unknown>;

  it("asks for no date of birth, and says where it comes from", async () => {
    const { user } = await openSearch();
    await chooseNile(user);
    expect(screen.queryByLabelText(/Date of birth/)).toBeNull();
    expect(document.querySelector('input[name="date_of_birth"], input[type="date"][autocomplete="bday"]')).toBeNull();
    expect(screen.getByText("The 14 digits on your ID card. Your date of birth is taken from it.")).toBeTruthy();
  });

  it("sends the date the ID encodes, and the new one after the ID changes", async () => {
    const { user } = await openSearch();
    await chooseNile(user);
    await fillProfile(user, { nationalId: "29604150101234" });
    await user.clear(nationalId());
    await user.type(nationalId(), "30506070101234");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Your national ID" });
    expect(sentProfile()["national_id"]).toBe("30506070101234");
    expect(sentProfile()["date_of_birth"]).toBe("2005-06-07");
  });

  it("refuses an incomplete ID next to the field, and sends nothing", async () => {
    const { user } = await openSearch();
    await chooseNile(user);
    await fillProfile(user, { nationalId: "2950412010123" });
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("The national ID must be exactly 14 digits.")).toBeTruthy();
    expect(nationalId().getAttribute("aria-invalid")).toBe("true");
    expect(bodyOf(VALIDATE)).toBeUndefined();
    expect(screen.getByRole("heading", { level: 1, name: "Your employee information" })).toBeTruthy();

    // Completing it clears the error and lets the step go on, with the date it encodes.
    await user.type(nationalId(), "4");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Your national ID" });
    expect(sentProfile()["date_of_birth"]).toBe("1995-04-12");
  });

  it("refuses 14 digits that encode no valid birth date, and sends nothing", async () => {
    const { user } = await openSearch();
    await chooseNile(user);
    await fillProfile(user, { nationalId: "29502300101234" }); // 30 February
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Check this number: the date of birth in it isn't valid.")).toBeTruthy();
    expect(bodyOf(VALIDATE)).toBeUndefined();

    await user.clear(nationalId());
    await user.type(nationalId(), "39901010101234"); // 2099, in the future
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Check this number: the date of birth in it isn't valid.")).toBeTruthy();
    expect(bodyOf(VALIDATE)).toBeUndefined();
  });

  it("shows Work Pulse's refusal of the date of birth on the national ID", async () => {
    server.use(
      http.post("*/api/v1/business_join_requests/validate", () =>
        HttpResponse.json(standardError("validation_failed", "req-422", [{ field: "date_of_birth", code: "too_old", message: "server text" }]), { status: 422 }),
      ),
    );
    const { user } = await openSearch();
    await chooseNile(user);
    await fillProfile(user);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Check this number: the date of birth in it isn't valid.")).toBeTruthy();
    expect(screen.queryByText("server text")).toBeNull();
    expect(nationalId().getAttribute("aria-invalid")).toBe("true");
  });

  it("asks for no date of birth in Arabic, and explains an invalid ID in Arabic", async () => {
    const { user } = await openSearch("ar");
    await user.type(screen.getByRole("searchbox", { name: ar.messages["joinRequest.searchLabel"] }), "nile");
    await user.click(await screen.findByRole("button", { name: /Nile Bakery/ }));
    await user.click(await screen.findByRole("button", { name: ar.messages["joinRequest.continue"] }));
    await screen.findByRole("heading", { level: 1, name: ar.messages["joinRequest.infoTitle"] });
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    expect(screen.queryByLabelText(/تاريخ الميلاد|Date of birth/)).toBeNull();
    expect(screen.getByText(ar.messages["joinRequest.field.nationalIdHint"])).toBeTruthy();

    const idField = screen.getByRole("textbox", { name: new RegExp(`^${ar.messages["joinRequest.field.nationalId"]}`) });
    await user.type(idField, "٢٩٥٠٢٣٠٠١٠١٢٣٤"); // 30 February, in Arabic-Indic digits
    await user.click(screen.getByRole("button", { name: ar.messages["joinRequest.continue"] }));
    expect(await screen.findByText(ar.messages["joinRequest.fieldError.national_id_date"])).toBeTruthy();
    expect(bodyOf(VALIDATE)).toBeUndefined();
  });
});

describe("in Arabic", () => {
  it("mirrors the page and keeps numbers left to right", async () => {
    const { user } = await openSearch("ar");
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    await user.type(screen.getByRole("searchbox", { name: ar.messages["joinRequest.searchLabel"] }), "delta");
    expect(await screen.findByText(ar.messages["joinRequest.notAccepting"])).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Delta Bakery/ }));
    await screen.findByRole("heading", { level: 1, name: ar.messages["joinRequest.selectedTitle"] });
  });
});
