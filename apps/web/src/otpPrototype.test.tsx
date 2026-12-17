import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { OtpInput } from "./auth/OtpInput";
import { backend } from "./test/backend";
import { renderApp } from "./test/renderApp";

function Harness({ length }: { length?: number }) {
  const [value, setValue] = useState("");
  return (
    <>
      <OtpInput label="Code" value={value} onChange={setValue} length={length} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("OtpInput", () => {
  it("is one labelled text field for typing, paste and autofill", async () => {
    render(<Harness />);
    const input = screen.getByRole("textbox", { name: "Code" });
    expect(input.getAttribute("autocomplete")).toBe("one-time-code");
    expect(input.getAttribute("inputmode")).toBe("numeric");
    await userEvent.setup().type(input, "12a3");
    expect(screen.getByTestId("value").textContent).toBe("123");
  });

  it("keeps digits only, converts Arabic-Indic digits and stops at the length", async () => {
    render(<Harness />);
    const input = screen.getByRole("textbox", { name: "Code" });
    const user = userEvent.setup();
    await user.click(input);
    await user.paste("١٢٣ ٤٥٦٧٨");
    expect(screen.getByTestId("value").textContent).toBe("123456");
  });

  it("draws one hidden box per digit", async () => {
    const { container } = render(<Harness length={4} />);
    await userEvent.setup().type(screen.getByRole("textbox", { name: "Code" }), "98");
    const boxes = container.querySelectorAll('[aria-hidden="true"]');
    expect(boxes).toHaveLength(4);
    expect([...boxes].map((box) => box.textContent)).toEqual(["9", "8", "", ""]);
  });
});

describe("OTP prototype (development only)", () => {
  it("is labelled a prototype and never sends, checks or claims verification", async () => {
    renderApp({ path: "/app/prototype/otp" });
    await screen.findByRole("heading", { level: 1, name: "Verify your phone" });
    expect(screen.getByTestId("prototype-banner").textContent).toMatch(/UI prototype, not connected/);
    expect(screen.getByText("example")).toBeTruthy();
    const requestsBefore = backend.log.length;

    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "Verification code" }), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("Prototype only: nothing was sent or verified.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Verify your phone" })).toBeTruthy();
    expect(screen.queryByText(/verified\b(?!\.)/i)).toBeNull();
    expect(backend.log.length).toBe(requestsBefore);
  });

  it("previews the error states with the real messages", async () => {
    renderApp({ path: "/app/prototype/otp" });
    await screen.findByRole("heading", { level: 1, name: "Verify your phone" });
    const user = userEvent.setup();
    const states = screen.getByRole("radiogroup", { name: "Preview a state" });

    await user.click(within(states).getByRole("radio", { name: "Invalid code" }));
    expect(screen.getByText("That code isn't right. Check it and try again.")).toBeTruthy();

    await user.click(within(states).getByRole("radio", { name: "Too many attempts" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Too many attempts/);
    expect((screen.getByRole("textbox", { name: "Verification code" }) as HTMLInputElement).disabled).toBe(true);

    await user.click(within(states).getByRole("radio", { name: "Expired code" }));
    expect(screen.getByRole("alert").textContent).toMatch(/This code has expired/);
    expect(screen.getByRole("button", { name: "Send a new code" })).toBeTruthy();
  });
});
