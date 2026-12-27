// Server only. Pass the public site key to the form, never this object.
type UplinkConfig = {
  NEXT_PUBLIC_TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  GMAIL_USER?: string;
  GMAIL_APP_PASSWORD?: string;
  TURNSTILE_PREVIEW_HOSTNAME?: string;
};

export function uplinkConfig(): UplinkConfig {
  const bundle = process.env.UPLINK_CONFIG;
  if (bundle === undefined) {
    // Support existing deployments and local .env.local files.
    return {
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
      TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
      GMAIL_USER: process.env.GMAIL_USER,
      GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD,
      TURNSTILE_PREVIEW_HOSTNAME: process.env.TURNSTILE_PREVIEW_HOSTNAME,
    };
  }
  try {
    const config = JSON.parse(bundle);
    if (
      config &&
      [
        "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
        "TURNSTILE_SECRET_KEY",
        "GMAIL_USER",
        "GMAIL_APP_PASSWORD",
      ].every((key) => typeof config[key] === "string" && config[key].trim())
    )
      return config;
  } catch {
    // Never print the JSON parse error, which may include part of a secret.
  }
  console.error("Incomplete or invalid Uplink configuration");
  return {};
}

export function uplinkSiteKey() {
  const config = uplinkConfig();
  const storage = process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID;
  return storage && config.TURNSTILE_SECRET_KEY && config.GMAIL_USER && config.GMAIL_APP_PASSWORD
    ? config.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    : undefined;
}
