# Provision only the production widget using a token supplied by the calling shell.
# op run --env-file=scripts/cloudflare.op.env -- pwsh -File scripts/create-turnstile-widget.ps1
& "$PSScriptRoot/setup-uplink.ps1" -Target production -WidgetOnly
