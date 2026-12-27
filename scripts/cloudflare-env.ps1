# Dot-source to load a provisioning token into the current PowerShell session.
$ErrorActionPreference = 'Stop'
if (-not $env:CLOUDFLARE_ACCOUNT_ID) { throw 'Set CLOUDFLARE_ACCOUNT_ID first.' }
$token = op read 'op://ViralArchitect.com Agents/cloudflare-write/credential'
if ($LASTEXITCODE -ne 0 -or -not $token) { throw 'Could not read the Cloudflare token.' }
$env:CLOUDFLARE_API_TOKEN = $token.Trim()
Remove-Variable -Name token
Write-Host 'Loaded the Cloudflare API token from 1Password.'
