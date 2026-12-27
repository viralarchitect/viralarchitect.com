# Contact form setup

The site always offers a direct email link. The form also needs a Turnstile widget and a Gmail sender. Use PowerShell 7, the 1Password CLI and a Cloudflare account with Turnstile Read and Edit access.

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
