// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { uplinkSiteKey } from "@/lib/uplink-config";
import { POST } from "@/app/api/uplink/route";
import { sendUplinkMail } from "@/lib/uplink-mail";

vi.mock("@/lib/uplink-mail", () => ({ sendUplinkMail: vi.fn() }));
const payload = {
  callsign: " Sam ",
  freq: "sam@example.com",
  msg: " Hello ",
  turnstileToken: "test",
};
const verified = { success: true, action: "uplink-submit", hostname: "www.viralarchitect.com" };
const verify = vi.fn();
beforeEach(() => {
  vi.stubEnv("UPLINK_CONFIG", undefined);
  vi.stubEnv("TURNSTILE_SECRET_KEY", "test");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubGlobal("fetch", verify);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function post(
  body: string | Uint8Array<ArrayBuffer> = JSON.stringify(payload),
  type = "application/json; charset=utf-8",
) {
  return POST(
    new Request("http://localhost/api/uplink", {
      method: "POST",
      headers: { "content-type": type },
      body,
    }),
  );
}
test("rejects oversized streams, malformed data and unsupported media before verification", async () => {
  expect((await post("{}", "text/plain")).status).toBe(415);
  expect((await post(" ".repeat(48 * 1024 + 1))).status).toBe(413);
  expect((await post(new Uint8Array([0xff]))).status).toBe(400);
  expect((await post("{")).status).toBe(400);
  expect(verify).not.toHaveBeenCalled();
});
test("requires typed fields, one reply address, a token and an empty honeypot", async () => {
  for (const body of [
    null,
    [],
    {},
    ...[
      { callsign: 42 },
      { callsign: "a\nb" },
      { callsign: "a".repeat(121) },
      { freq: "a@example.com,b@example.com" },
      { freq: "a..b@example.com" },
      { msg: " " },
      { msg: "x".repeat(5001) },
      { _checksum: "filled" },
      { turnstileToken: "" },
      { turnstileToken: "x".repeat(2049) },
    ].map((changes) => ({ ...payload, ...changes })),
  ]) {
    expect((await post(JSON.stringify(body))).status).toBe(400);
  }
  expect(verify).not.toHaveBeenCalled();
  expect(sendUplinkMail).not.toHaveBeenCalled();
});
test("separates invalid challenges from outages and configuration failures", async () => {
  for (const item of [
    { ...verified, action: "other" },
    { ...verified, hostname: "localhost" },
    { success: false, "error-codes": ["timeout-or-duplicate"] },
  ]) {
    verify.mockResolvedValueOnce(Response.json(item));
    expect((await post()).status).toBe(403);
  }
  verify.mockRejectedValueOnce(new Error("offline"));
  expect((await post()).status).toBe(503);
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  expect((await post()).status).toBe(503);
  expect(sendUplinkMail).not.toHaveBeenCalled();
});
test("acknowledges normalized mail only after successful delivery", async () => {
  verify.mockImplementation(async () => Response.json(verified));
  vi.mocked(sendUplinkMail).mockRejectedValueOnce(new Error("offline"));
  expect((await post()).status).toBe(502);
  const response = await post();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ack: true });
  expect(sendUplinkMail).toHaveBeenCalledWith({
    callsign: "Sam",
    replyTo: "sam@example.com",
    message: "Hello",
  });
});

test("a deployment uses the complete bundle or fails closed without mixing credentials", async () => {
  const config = {
    ...{ GMAIL_USER: "sender@example.com", GMAIL_APP_PASSWORD: "dummy" },
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "bundled",
    TURNSTILE_SECRET_KEY: "local-test",
  };
  vi.stubEnv("UPLINK_CONFIG", JSON.stringify(config));
  expect(uplinkSiteKey()).toBe("bundled");
  verify.mockResolvedValueOnce(Response.json(verified));
  expect((await post()).status).toBe(200);
  expect(verify.mock.calls[0][1].body.get("secret")).toBe("local-test");
  vi.stubEnv("UPLINK_CONFIG", "{}");
  expect(uplinkSiteKey()).toBeUndefined();
  expect((await post()).status).toBe(503);
  expect(verify).toHaveBeenCalledTimes(1);
});

test("preview accepts only its configured stable hostname", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("TURNSTILE_PREVIEW_HOSTNAME", "preview.example.com");
  vi.stubEnv("VERCEL_URL", "deployment.example.com");
  for (const hostname of ["deployment.example.com", "www.viralarchitect.com", "localhost"]) {
    verify.mockResolvedValueOnce(Response.json({ ...verified, hostname }));
    expect((await post()).status).toBe(403);
  }
  verify.mockResolvedValueOnce(Response.json({ ...verified, hostname: "preview.example.com" }));
  expect((await post()).status).toBe(200);
});
