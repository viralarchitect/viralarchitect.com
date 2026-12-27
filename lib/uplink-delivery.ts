import { createHash, randomUUID } from "node:crypto";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { sendUplinkMail, type UplinkMailInput } from "./uplink-mail";

type State = "sending" | "sent" | "retryable" | "unknown";

// A lost SMTP response can mean Gmail already has the message. Only a
// refusal or a failure before the message could leave is safe to repeat.
function definitelyUnsent(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const { code, responseCode, syscall, timeoutType } = error as NodeJS.ErrnoException & {
    responseCode?: number;
    timeoutType?: string;
  };
  return (
    (typeof responseCode === "number" && responseCode >= 400 && responseCode < 600) ||
    code === "EAUTH" ||
    code === "EDNS" ||
    syscall === "connect" ||
    timeoutType === "CONNECT_TIMEOUT" ||
    timeoutType === "GREETING_TIMEOUT" ||
    timeoutType === "UPGRADE_TIMEOUT"
  );
}

export async function deliverUplink(
  id: string,
  mail: UplinkMailInput,
): Promise<State | "conflict"> {
  const path = `uplink/${id}.json`;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([id, mail.callsign, mail.replyTo, mail.message]))
    .digest("hex");
  const attempt = randomUUID();

  // Every attempt has distinct contents so a stale ETag cannot match a later retry.
  async function write(state: State, ifMatch?: string) {
    const blob = await put(path, JSON.stringify({ fingerprint, attempt, state }), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: !!ifMatch,
      ifMatch,
      ttlDays: 2,
      abortSignal: AbortSignal.timeout(4000),
    });
    return blob.etag;
  }

  let claim: string;
  try {
    claim = await write("sending");
  } catch {
    // A create-only write can race another request, including on a different instance.
    const prior = await get(path, {
      access: "private",
      useCache: false,
      abortSignal: AbortSignal.timeout(4000),
    });
    if (!prior?.stream || !prior.blob.etag) throw new Error("Missing delivery record");
    const record = await new Response(prior.stream).json();
    if (record.fingerprint !== fingerprint) return "conflict";
    switch (record.state) {
      case "sent":
      case "unknown":
        return record.state;
      case "sending":
        // Our own create may have committed before its response was lost.
        if (record.attempt === attempt) {
          claim = prior.blob.etag;
          break;
        }
        // Never take over a stale send. A worker may have died after Gmail accepted it.
        return Date.now() - prior.blob.uploadedAt.getTime() < 120000 ? "sending" : "unknown";
      case "retryable":
        try {
          claim = await write("sending", prior.blob.etag);
        } catch (error) {
          if (error instanceof BlobPreconditionFailedError) return "sending";
          throw error;
        }
        break;
      default:
        throw new Error("Invalid delivery record");
    }
  }

  if (!claim) throw new Error("Missing delivery claim");
  let state: State;
  try {
    await sendUplinkMail(mail);
    state = "sent";
  } catch (error) {
    state = definitelyUnsent(error) ? "retryable" : "unknown";
    console.error("Uplink delivery failed", state);
  }

  try {
    await write(state, claim);
  } catch {
    // Keep the original claim in place even if the final write fails.
    console.error("Uplink delivery status could not be saved");
    if (state !== "sent") return "unknown";
  }
  return state;
}
