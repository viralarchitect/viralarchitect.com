# Configure exactly one deployment target. See docs/uplink.md.
#Requires -Version 7.0
param(
    [ValidateSet('local','development','preview','production')]
    [string]$Target = 'local',
    [string]$PreviewHostname,
    [switch]$WidgetOnly
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$vault = 'ViralArchitect.com Agents'
$account = $env:CLOUDFLARE_ACCOUNT_ID
if (-not $account -or $account -notmatch '^[0-9a-f]{32}$') { throw 'Set CLOUDFLARE_ACCOUNT_ID first.' }

function Read-UplinkSecret([string]$Item, [string]$Field) {
    $value = op read "op://$vault/$Item/$Field"
    if ($LASTEXITCODE -ne 0 -or -not $value -or $value -isnot [string] -or -not $value.Trim()) {
        throw "Could not read $Item / $Field. No configuration was written."
    }
    return $value.Trim()
}

$widgetName = 'viralarchitect.com Uplink'
$mailItem = 'gmail-app-password'
switch ($Target) {
    'production' { $domains = @('viralarchitect.com', 'www.viralarchitect.com') }
    'preview' {
        if ([uri]::CheckHostName($PreviewHostname) -ne 'Dns' -or $PreviewHostname -notmatch '\.') {
            throw 'Supply a stable preview domain with -PreviewHostname.'
        }
        $domains = @($PreviewHostname.ToLowerInvariant())
        $mailItem += '-preview'
        $widgetName += ' preview'
    }
    default {
        $domains = @('localhost', '127.0.0.1')
        $mailItem += '-development'
        $widgetName += ' development'
    }
}

if (-not $WidgetOnly) {
    $gmailUser = Read-UplinkSecret $mailItem 'username'
    $gmailPass = Read-UplinkSecret $mailItem 'credential'
    if ($Target -ne 'local') {
        if (-not (Test-Path -LiteralPath "$root/.vercel/project.json")) { throw 'Run vercel link for the portfolio first.' }
        $project = Get-Content -LiteralPath "$root/.vercel/project.json" -Raw | ConvertFrom-Json
        if ($project.projectName -ne 'viral-architect') { throw 'Check the linked Vercel project name.' }
    }
}

$token = $env:CLOUDFLARE_API_TOKEN
if (-not $token) { $token = Read-UplinkSecret 'cloudflare-write' 'credential' }
$headers = @{ Authorization = "Bearer $token" }
$uri = "https://api.cloudflare.com/client/v4/accounts/$account/challenges/widgets"
$list = Invoke-RestMethod -Method Get -Headers $headers -Uri $uri
if (-not $list.success) { throw 'Could not list Turnstile widgets.' }
$widget = $list.result | Where-Object { $_.name -eq $widgetName } | Select-Object -First 1
if (-not $widget) {
    $body = @{ name = $widgetName; domains = $domains; mode = 'managed' } | ConvertTo-Json
    $created = Invoke-RestMethod -Method Post -Headers $headers -Uri $uri -ContentType 'application/json' -Body $body
    if (-not $created.success) { throw 'Turnstile widget creation failed.' }
    $widget = $created.result
}
if (-not $widget.sitekey) { throw 'Missing Turnstile site key.' }
foreach ($domain in $domains) {
    if ($domain -notin $widget.domains) { throw "Add $domain to the $widgetName widget before continuing." }
}
if ($WidgetOnly) {
    Write-Host "Turnstile widget ready. Site key $($widget.sitekey)"
    return
}
if (-not $widget.secret) {
    $widget = (Invoke-RestMethod -Method Get -Headers $headers -Uri "$uri/$($widget.sitekey)").result
}
if (-not $widget.sitekey -or -not $widget.secret) { throw 'Cannot read the Turnstile credentials.' }
$values = [ordered]@{
    TURNSTILE_SECRET_KEY = $widget.secret
    GMAIL_USER = $gmailUser
    GMAIL_APP_PASSWORD = $gmailPass
    NEXT_PUBLIC_TURNSTILE_SITE_KEY = $widget.sitekey
}
if ($Target -eq 'preview') { $values['TURNSTILE_PREVIEW_HOSTNAME'] = $domains[0] }
foreach ($value in $values.Values) {
    if ($value -match '[\r\n"$\\]') { throw 'Expected single-line service credentials.' }
}

if ($Target -eq 'local') {
    $path = Join-Path $root '.env.local'
    $lines = if (Test-Path -LiteralPath $path) { Get-Content -LiteralPath $path }
    $keep = @(foreach ($line in $lines) {
        if ($line -match '^\s*(?:export\s+)?(\w+)\s*=' -and ($values.Contains($Matches[1]) -or $Matches[1] -eq 'UPLINK_CONFIG')) { continue }
        $line
    })
    $new = foreach ($key in $values.Keys) { '{0}="{1}"' -f $key, $values[$key] }
    $temp = "$path.$([guid]::NewGuid()).local"
    try {
        Set-Content -LiteralPath $temp -Value ($keep + $new) -Encoding utf8NoBOM
        [IO.File]::Move($temp, $path, $true)
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
    }
    Write-Host 'Updated only the Uplink keys in .env.local.'
    return
}

Push-Location -LiteralPath $root
try {
    # One write keeps the two credential pairs together even if a deployment starts mid-update.
    $values | ConvertTo-Json -Compress | vercel env add UPLINK_CONFIG $Target --yes --force --scope columbia-cloudworks-llc
    if ($LASTEXITCODE -ne 0) { throw "Failed to update UPLINK_CONFIG in $Target." }
    Write-Host "Updated Uplink in $Target. Redeploy that environment to use the new settings."
} finally {
    Pop-Location
}
