import { webcrypto } from "node:crypto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Uplink } from "@/components/sections/Uplink";

let tokens = 0;
vi.mock("@/components/TurnstileWidget", () => ({
  TurnstileWidget: ({ onChange }: { onChange: (token: string) => void }) => (
    <button type="button" onClick={() => onChange("test-" + ++tokens)}>
      Verify
    </button>
  ),
}));
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
});
afterEach(() => {
  sessionStorage.clear();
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
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  finish(Response.json({ state: "retryable" }, { status: 502 }));
  await screen.findByText(/wasn’t sent/);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Retry message" }).disabled).toBe(
    true,
  );
  expect(draft.readOnly).toBe(false);
  expect(draft.value).toBe("Hello");
  fireEvent.input(draft, { target: { value: "Edited" } });
  fireEvent.input(draft, { target: { value: "Hello" } });
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(screen.getByRole("button", { name: /Send message/ }));
  await screen.findByText(/Message sent/);
  expect(draft.value).toBe("");
  const [original, retry] = request.mock.calls.map(([, options]) => options);
  expect(retry.headers["Idempotency-Key"]).toBe(original.headers["Idempotency-Key"]);
  expect(JSON.parse(retry.body).turnstileToken).not.toBe(JSON.parse(original.body).turnstileToken);
  expect(sessionStorage.length).toBe(0);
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

function submit(message = "Hello") {
  fireEvent.input(screen.getByLabelText("Name"), { target: { value: "Sam" } });
  fireEvent.input(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
  fireEvent.input(screen.getByLabelText("Message"), { target: { value: message } });
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(screen.getByRole("button", { name: /Send message/ }));
}

test("a lost response survives a remount, with separate IDs for edits and acknowledged drafts", async () => {
  const request = vi
    .fn()
    .mockRejectedValueOnce(new Error("connection lost"))
    .mockResolvedValueOnce(Response.json({ state: "sending" }, { status: 202 }))
    .mockImplementation(async () => Response.json({ ack: true }));
  vi.stubGlobal("fetch", request);
  const first = render(<Uplink siteKey="test" />);
  submit();
  await screen.findByText(/lost the confirmation/);
  const key = (index: number) => request.mock.calls[index][1].headers["Idempotency-Key"];
  expect(key(0)).toMatch(/^[a-f0-9-]{36}$/);
  expect(sessionStorage.length).toBe(1);
  expect(sessionStorage.key(0)).toMatch(/^uplink:[a-f0-9]{64}$/);
  expect(sessionStorage.getItem(sessionStorage.key(0)!)).toBe(key(0));
  first.unmount();
  render(<Uplink siteKey="test" />);
  submit(" Hello ");
  await screen.findByText(/still sending/);
  expect(key(1)).toBe(key(0));
  expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe(" Hello ");
  submit("Other");
  await screen.findByText(/Message sent/);
  expect(key(2)).not.toBe(key(0));
  submit();
  await screen.findByText(/Message sent/);
  expect(key(3)).toBe(key(0));
  submit();
  await screen.findByText(/Message sent/);
  expect(key(4)).not.toBe(key(0));
});

test("blocked tab storage still allows a safe retry and an honest uncertain status", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("private mode");
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ state: "unavailable" }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ state: "unknown" }, { status: 409 }));
  vi.stubGlobal("fetch", request);
  render(<Uplink siteKey="test" />);
  submit();
  await screen.findByText(/couldn’t check delivery/);
  fireEvent.click(screen.getByText("Verify"));
  fireEvent.click(screen.getByRole("button", { name: "Retry message" }));
  await screen.findByText(/blocked a repeat send/);
  expect(request.mock.calls[1][1].headers["Idempotency-Key"]).toBe(
    request.mock.calls[0][1].headers["Idempotency-Key"],
  );
  expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("Hello");
});
