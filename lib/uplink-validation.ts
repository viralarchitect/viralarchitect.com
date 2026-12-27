export const UPLINK_MAX_CALLSIGN = 120;
export const UPLINK_MAX_EMAIL = 254;
export const UPLINK_MAX_MESSAGE = 5000;
export const UPLINK_ACTION = "uplink-submit";

export type UplinkPayload = {
  callsign: string;
  freq: string;
  msg: string;
  turnstileToken: string;
};

// A reply address must be one mailbox, never a display name or address list.
const mailbox =
  /^[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function validateUplinkFields(input: unknown): { value: UplinkPayload } | { error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "Invalid contact form." };
  }
  const { callsign, freq, msg, turnstileToken, _checksum } = input as Record<string, unknown>;
  if (_checksum !== undefined && _checksum !== "") return { error: "Invalid contact form." };
  if (
    typeof callsign !== "string" ||
    !callsign.trim() ||
    typeof freq !== "string" ||
    !freq.trim() ||
    typeof msg !== "string" ||
    !msg.trim()
  ) {
    return { error: "Please fill in your name, email, and message." };
  }
  if (callsign.length > UPLINK_MAX_CALLSIGN || msg.length > UPLINK_MAX_MESSAGE) {
    return { error: "Please shorten your name or message." };
  }
  if (/[\u0000-\u001f\u007f]/u.test(callsign)) return { error: "Please check your name." };
  const address = freq.trim();
  const local = address.split("@", 1)[0];
  if (
    freq.length > UPLINK_MAX_EMAIL ||
    /[\r\n]/.test(freq) ||
    !mailbox.test(address) ||
    local.length > 64 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..")
  ) {
    return { error: "Please enter one valid email address." };
  }
  if (
    typeof turnstileToken !== "string" ||
    !turnstileToken.trim() ||
    turnstileToken.length > 2048
  ) {
    return { error: "Please complete the spam check or use the email link." };
  }
  return {
    value: {
      callsign: callsign.trim(),
      freq: address,
      msg: msg.trim(),
      turnstileToken: turnstileToken.trim(),
    },
  };
}
