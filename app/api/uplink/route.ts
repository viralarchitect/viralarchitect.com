import { NextResponse } from "next/server";
import { validateUplinkFields } from "@/lib/uplink-validation";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { deliverUplink } from "@/lib/uplink-delivery";

function jsonError(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

// Covers the field limits even if every character is JSON-escaped.
const MAX_BYTES = 48 * 1024;
const submissionId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function POST(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonError(415, "Expected a JSON request.");
  }
  const tooLarge = () => jsonError(413, "Message too large.");
  if (Number(req.headers.get("content-length")) > MAX_BYTES) return tooLarge();
  if (!req.body) return jsonError(400, "Empty request.");

  let body: unknown;
  try {
    const reader = req.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0;
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    body = JSON.parse(text + decoder.decode());
  } catch {
    return jsonError(400, "Invalid JSON.");
  }

  const result = validateUplinkFields(body);
  if ("error" in result) return jsonError(400, result.error);
  const id = req.headers.get("Idempotency-Key")?.toLowerCase();
  if (!id || !submissionId.test(id)) return jsonError(400, "Invalid submission ID.");
  const { callsign, freq, msg, turnstileToken } = result.value;
  const verification = await verifyTurnstileToken(turnstileToken);
  if (verification === "unavailable") {
    console.error("Uplink verification service unavailable");
    return jsonError(503, "Verification unavailable. Please email me directly.");
  }
  if (verification !== "verified") return jsonError(403, "Please repeat the spam check.");

  try {
    const state = await deliverUplink(id, { callsign, replyTo: freq, message: msg });
    switch (state) {
      case "sent":
        return NextResponse.json({ ack: true });
      case "sending":
        return NextResponse.json({ state }, { status: 202 });
      case "unknown":
      case "conflict":
        return NextResponse.json({ state }, { status: 409 });
      case "retryable":
        return NextResponse.json({ state }, { status: 502 });
    }
  } catch {
    console.error("Uplink delivery records unavailable");
    return NextResponse.json({ state: "unavailable" }, { status: 503 });
  }
}
