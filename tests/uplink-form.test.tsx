import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Uplink } from "@/components/sections/Uplink";

vi.mock("@/components/TurnstileWidget", () => ({
  TurnstileWidget: ({ onChange }: { onChange: (token: string) => void }) => (
    <button type="button" onClick={() => onChange("test")}>
      Verify
    </button>
  ),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("offers direct contact alone if no public key is available", () => {
  const { container } = render(<Uplink />);
  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector("a[href^='mailto:']")).toBeTruthy();
});

test("locks a single submission, retains a failed draft and resets only on success", async () => {
  let finish!: (value: Response) => void;
  const request = vi
    .fn()
    .mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce(Response.json({ ack: true }));
  vi.stubGlobal("fetch", request);
  render(<Uplink siteKey="test" />);
  const draft = screen.getByLabelText<HTMLTextAreaElement>("Message");
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
  fireEvent.change(draft, { target: { value: "Hello" } });
  const send = screen.getByRole<HTMLButtonElement>("button", { name: /Send message/ });
  expect(send.disabled).toBe(true);
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(send);
  fireEvent.submit(draft.form!);
  expect(draft.readOnly).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
  finish(Response.json({}, { status: 502 }));
  await screen.findByText(/duplicate/);
  expect(draft.readOnly).toBe(false);
  expect(draft.value).toBe("Hello");
  fireEvent.input(draft, { target: { value: "Edited" } });
  fireEvent.input(draft, { target: { value: "Hello" } });
  fireEvent.submit(draft.form!);
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Allow resend"));
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(screen.getByRole("button", { name: /Send message/ }));
  await screen.findByText(/Message sent/);
  expect(draft.value).toBe("");
});

test("a fresh widget token cannot dismiss a server outage", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({}, { status: 503 })));
  render(<Uplink siteKey="test" />);
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Hello" } });
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(screen.getByRole("button", { name: /Send message/ }));
  await screen.findByText(/verification service is unavailable/);
  expect(screen.queryByText("Verify")).toBeNull();
  expect(screen.queryByText(/Send message/)).toBeNull();
  fireEvent.click(screen.getByText("Try again"));
  expect(screen.getByText("Verify")).toBeTruthy();
  expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("Hello");
});
