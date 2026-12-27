// @vitest-environment node
import nodemailer from "nodemailer";
import { afterEach, expect, test, vi } from "vitest";
import { sendUplinkMail } from "../lib/uplink-mail";

vi.mock("@/content/profile", () => ({ UPLINK: { deliverTo: "owner@example.test" } }));

afterEach(() => {
  vi.unstubAllEnvs();
});

test("Uplink sends to the site owner and uses the visitor address only for replies", async () => {
  vi.stubEnv("UPLINK_CONFIG", undefined);
  vi.stubEnv("GMAIL_USER", "sender@example.test");
  vi.stubEnv("GMAIL_APP_PASSWORD", "test-only");

  // Exercise Nodemailer's address parsing and message composition without connecting to SMTP.
  const transport = nodemailer.createTransport({ jsonTransport: true, skipEncoding: true });
  const send = vi.spyOn(transport, "sendMail");
  vi.spyOn(nodemailer, "createTransport").mockReturnValue(transport);

  await sendUplinkMail({
    callsign: "Ada Example",
    replyTo: "ada@example.test",
    message: "Hello from the contact form.",
  });

  expect(send).toHaveBeenCalledOnce();
  await expect(send.mock.results[0].value).resolves.toMatchObject({
    envelope: { from: "sender@example.test", to: ["owner@example.test"] },
    message: {
      replyTo: [{ address: "ada@example.test" }],
      subject: "[UPLINK] Transmission from Ada Example",
      text: expect.stringContaining("Hello from the contact form."),
    },
  });
});
