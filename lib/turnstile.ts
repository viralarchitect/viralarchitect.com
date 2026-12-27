import { uplinkConfig } from "./uplink-config";
import { UPLINK_ACTION } from "./uplink-validation";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstileToken(
  token: string,
): Promise<"verified" | "rejected" | "unavailable"> {
  const config = uplinkConfig();
  const secret = config.TURNSTILE_SECRET_KEY;
  if (!secret) return "unavailable";

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return "unavailable";

    const data = await response.json();
    if (data?.success !== true) {
      const errors: unknown = data?.["error-codes"];
      return Array.isArray(errors) &&
        errors.some(
          (code) =>
            code === "invalid-input-response" ||
            code === "timeout-or-duplicate" ||
            code === "missing-input-response",
        )
        ? "rejected"
        : "unavailable";
    }
    const hosts =
      process.env.VERCEL_ENV === "production"
        ? ["viralarchitect.com", "www.viralarchitect.com"]
        : process.env.VERCEL_ENV === "preview"
          ? [
              process.env.VERCEL_URL,
              process.env.VERCEL_BRANCH_URL,
              config.TURNSTILE_PREVIEW_HOSTNAME,
            ]
          : ["localhost", "127.0.0.1"];
    if (data.action !== UPLINK_ACTION || !data.hostname || !hosts.includes(data.hostname)) {
      return "rejected";
    }
    return "verified";
  } catch {
    return "unavailable";
  }
}
