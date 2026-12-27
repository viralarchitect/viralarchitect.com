import type { UplinkPayload } from "./uplink-validation";

// Keep only a digest and random ID in this tab, including across reloads.
// The Turnstile token changes on every attempt and isn't part of the draft.
export async function identifyDraft(
  { callsign, freq, msg }: UplinkPayload,
  pending: Map<string, string>,
) {
  const bytes = new TextEncoder().encode(JSON.stringify([callsign, freq, msg]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const key =
    "uplink:" +
    Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  let id = pending.get(key);
  try {
    id ??= sessionStorage.getItem(key) ?? undefined;
  } catch {
    // Some browsers disable tab storage. The in-memory map still covers this page.
  }
  id ??= crypto.randomUUID();
  pending.set(key, id);
  try {
    sessionStorage.setItem(key, id);
  } catch {
    // Storage may also be read-only or full.
  }

  return {
    id,
    acknowledge() {
      pending.delete(key);
      try {
        sessionStorage.removeItem(key);
      } catch {
        // No persistent entry when tab storage is disabled.
      }
    },
  };
}
