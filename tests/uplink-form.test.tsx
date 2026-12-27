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
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
  const { container } = render(<Uplink />);
  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector("a[href^='mailto:']")).toBeTruthy();
});

test("locks a single submission, retains a failed draft and resets only on success", async () => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "test");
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
  render(<Uplink />);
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
  await screen.findByText(/could not be sent/);
  expect(draft.readOnly).toBe(false);
  expect(draft.value).toBe("Hello");
  expect(send.disabled).toBe(true);
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(send);
  await screen.findByText(/Message sent/);
  expect(draft.value).toBe("");
});
