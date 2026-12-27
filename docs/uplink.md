# Contact form setup

The site always offers a direct email link. The form also needs a Turnstile widget, a Gmail sender and a private Vercel Blob store for delivery records. Use PowerShell 7, the 1Password CLI and a Cloudflare account with Turnstile Read and Edit access.

Set `CLOUDFLARE_ACCOUNT_ID` in your shell. In the **ViralArchitect.com Agents** vault, store the Cloudflare API token in the `credential` field of `cloudflare-write`. Give each Gmail item a `username` field for the mailbox address and a `credential` field for its app password. Use a separate mailbox outside production.

| Target             | Gmail item                     | Turnstile hosts                                   |
| ------------------ | ------------------------------ | ------------------------------------------------- |
| local, development | gmail-app-password-development | localhost and 127.0.0.1                           |
| preview            | gmail-app-password-preview     | One stable preview hostname                       |
| production         | gmail-app-password             | `viralarchitect.com` and `www.viralarchitect.com` |

Run `pwsh -File scripts/setup-uplink.ps1` to update Uplink keys in the local environment. The script removes any prior single-line `UPLINK_CONFIG` from `.env.local` to avoid overriding the local keys. Unset any inherited `UPLINK_CONFIG` before local development. For Vercel, first link this checkout to the viral-architect project. Each Vercel invocation writes a single server-only `UPLINK_CONFIG` JSON value in the selected environment. It takes precedence over the original individual variables so a deployment always reads matching credentials. Remove legacy variables only after verifying the new deployment.

```powershell
pwsh -File scripts/setup-uplink.ps1 -Target preview -PreviewHostname your-preview.example.com
pwsh -File scripts/setup-uplink.ps1 -Target production
```

Open the preview through the configured hostname. Redeploy after changing keys. Only the public site key is passed to the browser. The setup script leaves existing Cloudflare domain lists intact. Review older widgets and remove obsolete hostnames in the dashboard. If environments previously shared credentials, replace those credentials when migrating.

## Retry protection

Connect a **private** Vercel Blob store to the appropriate environment before deploying the form. Keep the connection server-only, separate from `UPLINK_CONFIG`. Use the injected `BLOB_READ_WRITE_TOKEN` or `BLOB_STORE_ID` with Vercel OIDC. For local testing put the development store's token in the ignored `.env.local`. Never connect development or preview to production storage. The setup script manages mail and Turnstile credentials only. Without a store connection the page shows the direct email link alone.

- Each submission needs a UUID v4 `Idempotency-Key` header and a fresh Turnstile token. The browser keeps the ID with a hash of the trimmed fields in tab storage until acknowledgement. Re-entering the same draft in that tab after a reload reuses the ID. With tab storage disabled this works only while the page remains open. Changing the fields or starting a new submission after confirmation creates a separate send.
- The server creates a private record before contacting Gmail. It stores random IDs, a fingerprint and delivery state only. Each write sets a two-day expiry, rounded up to midnight UTC. Retry the unchanged draft in the same tab within 48 hours. New tabs, cleared browser storage or expired records can result in a separate delivery.
- A confirmed send returns the same acknowledgement on retry. A pending send returns HTTP 202. Only a definite rejection or a failure before handoff permits a new SMTP attempt under the same ID. If Gmail may have accepted the mail, the server blocks a second send and reports the uncertainty. Reusing an ID with different fields also returns HTTP 409.
- If storage is unavailable, the server refuses to send without a record. A failed final update leaves the original claim in place. After two minutes an unresolved claim reports an unknown outcome. SMTP cannot atomically commit an email and a delivery record together.

Run `npm test` to exercise retries using simulated storage, Turnstile and mail delivery. No production credentials are needed.
