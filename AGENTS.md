<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

## Learned User Preferences

- When editing the hero (`Initialize`), keep the TypedText sub-headline; put social or external links in the hexline telemetry row, not in place of the sub-headline.
- New hero links should use the same hexline telemetry styling as the RELAY/STATUS rows (including HexCode readouts where appropriate).
- Preserve the console/telemetry aesthetic when changing hero or section UI.
- Interactive Hardware is decorative only — keep it collapsed by default at the bottom of the page and out of primary navigation.

## Learned Workspace Facts

- Next.js 16.5.3 (Turbopack) single-page portfolio with a retro console/telemetry theme.
- Site copy and URLs (including `SOCIAL_LINKS`) live in `content/profile.ts`; static assets live in `public/`.
- Hero section is `components/sections/Initialize.tsx`; prefer profile data over hardcoded JSX for editable copy and link targets.
- Use the 1Password vault **ViralArchitect.com Agents** for service credentials. Set `CLOUDFLARE_ACCOUNT_ID` for provisioning. Load the Cloudflare token through `scripts/cloudflare-env.ps1` or `op run --env-file=scripts/cloudflare.op.env -- <command>`. Never commit plaintext tokens.
- Vercel setup stores Uplink credentials together in server-only `UPLINK_CONFIG`. Local and older deployments use `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `GMAIL_USER` and `GMAIL_APP_PASSWORD`. Uplink also needs a separate private Vercel Blob connection for retry protection. See [Uplink setup](docs/uplink.md) for target-specific instructions.
