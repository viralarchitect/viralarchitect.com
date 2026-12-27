// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BlobPreconditionFailedError, get, put, type PutCommandOptions } from "@vercel/blob";
import { uplinkSiteKey } from "@/lib/uplink-config";
import { POST } from "@/app/api/uplink/route";
import { sendUplinkMail } from "@/lib/uplink-mail";

vi.mock("@/lib/uplink-mail", () => ({ sendUplinkMail: vi.fn() }));
const records = new Map<string, { body: string; etag: string; uploadedAt: Date }>();
vi.mock("@vercel/blob", () => ({
  BlobPreconditionFailedError: class extends Error {},
  get: vi.fn(async (path: string) => {
    const record = records.get(path);
    if (!record) return null;
    return { blob: record, stream: new Response(record.body).body };
  }),
  put: vi.fn(async (path: string, body: string, options: PutCommandOptions) => {
    const existing = records.get(path);
    if (existing && !options.allowOverwrite) throw new Error("Already exists");
    if (options.ifMatch && existing?.etag !== options.ifMatch)
      throw new BlobPreconditionFailedError();
    const etag = crypto.randomUUID();
    records.set(path, { body, etag, uploadedAt: new Date() });
    return { etag };
  }),
}));
const id = crypto.randomUUID();
const payload = {
  callsign: " Sam ",
  freq: "sam@example.com",
  msg: " Hello ",
  turnstileToken: "test",
};
const verified = { success: true, action: "uplink-submit", hostname: "www.viralarchitect.com" };
const verify = vi.fn();
beforeEach(() => {
  records.clear();
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test");
  vi.stubEnv("UPLINK_CONFIG", undefined);
  vi.stubEnv("TURNSTILE_SECRET_KEY", "test");
  vi.stubEnv("VERCEL_ENV", "production");
  verify.mockImplementation(async () => Response.json(verified));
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
  key: string = id,
) {
  return POST(
    new Request("http://localhost/api/uplink", {
      method: "POST",
      headers: { "content-type": type, ...(key && { "Idempotency-Key": key }) },
      body,
    }),
  );
}
test("rejects oversized streams, malformed data and unsupported media before verification", async () => {
  expect((await post("{}", "text/plain")).status).toBe(415);
  expect((await post(" ".repeat(48 * 1024 + 1))).status).toBe(413);
  expect((await post(new Uint8Array([0xff]))).status).toBe(400);
  expect((await post("{")).status).toBe(400);
  for (const key of ["", "../file", "a".repeat(36), id + "," + id]) {
    expect((await post(undefined, undefined, key)).status).toBe(400);
  }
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
  expect(put).not.toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();
});
test.each([{ responseCode: 451 }, { timeoutType: "CONNECT_TIMEOUT" }])(
  "retries a definite failure (%o) and acknowledges only after delivery",
  async (error) => {
    vi.mocked(sendUplinkMail).mockRejectedValueOnce(error);
    expect((await post()).status).toBe(502);
    const response = await post();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ack: true });
    expect(sendUplinkMail).toHaveBeenCalledTimes(2);
    expect(sendUplinkMail).toHaveBeenCalledWith({
      callsign: "Sam",
      replyTo: "sam@example.com",
      message: "Hello",
    });
  },
);

test("a deployment uses the complete bundle or fails closed without mixing credentials", async () => {
  const config = {
    ...{ GMAIL_USER: "sender@example.com", GMAIL_APP_PASSWORD: "dummy" },
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "bundled",
    TURNSTILE_SECRET_KEY: "local-test",
  };
  vi.stubEnv("UPLINK_CONFIG", JSON.stringify(config));
  expect(uplinkSiteKey()).toBe("bundled");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  vi.stubEnv("BLOB_STORE_ID", "");
  expect(uplinkSiteKey()).toBeUndefined();
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test");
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

test("replays a lost acknowledgement only for the same verified, normalized draft", async () => {
  expect((await post()).status).toBe(200);
  verify.mockResolvedValueOnce(
    Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] }),
  );
  expect((await post()).status).toBe(403);
  const replay = await post(
    JSON.stringify({ ...payload, msg: "Hello", turnstileToken: "fresh" }),
    undefined,
    id.toUpperCase(),
  );
  expect(replay.status).toBe(200);
  expect(await replay.json()).toEqual({ ack: true });
  expect(verify.mock.calls[2][1].body.get("response")).toBe("fresh");
  for (const changes of [{ msg: "Different" }, { freq: "other@example.com" }, { callsign: "Jo" }]) {
    const response = await post(JSON.stringify({ ...payload, ...changes }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ state: "conflict" });
  }
  expect(sendUplinkMail).toHaveBeenCalledOnce();
  expect(put).toHaveBeenCalled();
  for (const [path, body, options] of vi.mocked(put).mock.calls) {
    expect(path).toBe(`uplink/${id}.json`);
    expect(options).toMatchObject({ access: "private", addRandomSuffix: false, ttlDays: 2 });
    expect(JSON.parse(String(body))).toEqual({
      fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/),
      attempt: expect.stringMatching(/^[0-9a-f-]{36}$/),
      state: expect.stringMatching(/^(sent|sending)$/),
    });
  }
  expect(get).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ useCache: false, access: "private" }),
  );
  expect((await post(undefined, undefined, crypto.randomUUID())).status).toBe(200);
  expect(sendUplinkMail).toHaveBeenCalledTimes(2);
});

test.each([false, true])(
  "only one concurrent request reaches SMTP (previous rejection: %s)",
  async (retry) => {
    if (retry) {
      vi.mocked(sendUplinkMail).mockRejectedValueOnce({ code: "EDNS" });
      expect((await post()).status).toBe(502);
      vi.mocked(sendUplinkMail).mockClear();
    }
    let finish!: () => void;
    vi.mocked(sendUplinkMail).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const requests = [post(), post()];
    const pending = await Promise.race(requests);
    expect(pending.status).toBe(202);
    expect(await pending.json()).toEqual({ state: "sending" });
    finish();
    expect((await Promise.all(requests)).map((response) => response.status).sort()).toEqual([
      200, 202,
    ]);
    expect((await post()).status).toBe(200);
    expect(sendUplinkMail).toHaveBeenCalledOnce();
  },
);

test("an uncertain SMTP handoff never becomes a second send or a false success", async () => {
  vi.mocked(sendUplinkMail).mockRejectedValueOnce({ code: "ETIMEDOUT", command: "DATA" });
  for (const response of [await post(), await post()]) {
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ state: "unknown" });
  }
  expect(sendUplinkMail).toHaveBeenCalledOnce();
});

test("a store outage prevents delivery until a claim can be recorded", async () => {
  vi.mocked(put).mockRejectedValueOnce(new Error("offline"));
  const unavailable = await post();
  expect(unavailable.status).toBe(503);
  expect(await unavailable.json()).toEqual({ state: "unavailable" });
  expect(sendUplinkMail).not.toHaveBeenCalled();
  expect((await post()).status).toBe(200);
  expect(sendUplinkMail).toHaveBeenCalledOnce();
});

test("a failed completion write leaves the claim in place even after the worker times out", async () => {
  vi.mocked(sendUplinkMail).mockImplementationOnce(async () => {
    vi.mocked(put).mockRejectedValueOnce(new Error("offline"));
  });
  expect((await post()).status).toBe(200);
  expect((await post()).status).toBe(202);
  for (const record of records.values()) record.uploadedAt = new Date(0);
  const stale = await post();
  expect(stale.status).toBe(409);
  expect(await stale.json()).toEqual({ state: "unknown" });
  expect(sendUplinkMail).toHaveBeenCalledOnce();
});

test("a worker can recover its own claim when the store loses the create response", async () => {
  const write = vi.mocked(put).getMockImplementation()!;
  vi.mocked(put).mockImplementationOnce(async (...args) => {
    await write(...args);
    throw new Error("write response interrupted");
  });
  expect((await post()).status).toBe(200);
  expect((await post()).status).toBe(200);
  expect(sendUplinkMail).toHaveBeenCalledOnce();
});
