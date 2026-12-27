# Interactive setup. No credentials are read from the console.
param(
    [ValidateSet('local','development','preview','production')]
    [string]$Target = 'local',
    [string]$PreviewHostname
)
$ErrorActionPreference = 'Stop'
$mailItem = switch ($Target) {
    'production' { 'gmail-app-password' }
    'preview' { 'gmail-app-password-preview' }
    default { 'gmail-app-password-development' }
}
Write-Host @"
Use the ViralArchitect.com Agents vault.
1. Set CLOUDFLARE_ACCOUNT_ID in the shell. Save the widget management token in
   cloudflare-write, field credential (Account Turnstile Read and Edit).
2. In $mailItem save the Gmail address in username and the app password in
   credential. Use a separate mailbox for non-production environments.
3. For Vercel, link the correct project before continuing.
"@
if ((Read-Host "Run setup for $Target now? (y/n)") -eq 'y') {
    & "$PSScriptRoot/setup-uplink.ps1" -Target $Target -PreviewHostname $PreviewHostname
}
