/* Vercel preview deployments inject the vercel.live toolbar;
   allow it there only — production keeps the tight policy. */
const isPreview = process.env.VERCEL_ENV === "preview";
const isDev = process.env.NODE_ENV === "development";
const live = (sources: string) => (isPreview ? ` ${sources}` : "");

const turnstile = "https://challenges.cloudflare.com";

export function contentPolicy(nonce?: string) {
  const inline = nonce ? " 'nonce-" + nonce + "'" : "";
  return [
    "default-src 'self'",
    `script-src 'self'${inline}${isDev ? " 'unsafe-eval'" : ""} ${turnstile}${live("https://vercel.live")}`,
    `style-src 'self' 'unsafe-inline'${live("https://vercel.live")}`,
    `img-src 'self' data:${live("blob: https://vercel.live https://vercel.com")}`,
    `font-src 'self'${live("https://vercel.live https://assets.vercel.com")}`,
    `connect-src 'self' ${turnstile}${live("https://vercel.live wss://*.pusher.com")}`,
    `frame-src 'self' ${turnstile}${live("https://vercel.live")}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}
