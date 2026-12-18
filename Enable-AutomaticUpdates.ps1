# One-time setup, run under the Windows account that already signs SunnyOS releases.
# This sends the existing signing key ONLY to a branch-restricted GitHub Actions environment.
# Do not display, copy, commit or share the key.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$repo = 'tylerL666/Sunny-OS'
$environment = 'sunnyos-beta-publisher'
$branch = 'publish/beta'
$root = Join-Path $env:LOCALAPPDATA 'SunnyOS\Publisher'
$key = Join-Path $root 'private.dpapi'
$config = Join-Path $root 'Share\publisher.json'
if (!(Test-Path -LiteralPath $key -PathType Leaf) -or !(Test-Path -LiteralPath $config -PathType Leaf)) {
    throw 'Cannot find your existing publisher key/config. Run this on the same Windows account that signed the previous update.'
}
$publisher = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
if ($publisher.repo -ine $repo) { throw 'Existing publisher is for a different repository.' }
$login = (& gh api user --jq '.login' | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $login -ine 'tylerL666') { throw 'Sign in to GitHub CLI as tylerL666 first.' }

$endpoint = "repos/$repo/environments/$environment"
$policy = '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
$policy | & gh api --method PUT $endpoint --input - | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not configure the restricted GitHub environment. No key was sent.' }
$rules = (& gh api "$endpoint/deployment-branch-policies" | Out-String | ConvertFrom-Json)
if ($LASTEXITCODE -ne 0) { throw 'Could not read environment rules. No key was sent.' }
if ($rules.total_count -eq 0) {
    & gh api --method POST "$endpoint/deployment-branch-policies" -f "name=$branch" -f 'type=branch' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict the release branch. No key was sent.' }
}
$rules = (& gh api "$endpoint/deployment-branch-policies" | Out-String | ConvertFrom-Json)
if ($LASTEXITCODE -ne 0 -or $rules.total_count -ne 1 -or $rules.branch_policies[0].name -cne $branch) {
    throw 'Unexpected environment branch rules. No key was sent.'
}
$type = $rules.branch_policies[0].PSObject.Properties['type']
if ($type -and $type.Value -ne 'branch') { throw 'Unexpected tag policy. No key was sent.' }
$envInfo = (& gh api $endpoint | Out-String | ConvertFrom-Json)
if ($LASTEXITCODE -ne 0 -or !$envInfo.deployment_branch_policy.custom_branch_policies -or $envInfo.deployment_branch_policy.protected_branches) {
    throw 'GitHub did not confirm the restricted environment. No key was sent.'
}

Add-Type -AssemblyName System.Security
$bytes = $null
$rsa = New-Object Security.Cryptography.RSACryptoServiceProvider
$rsa.PersistKeyInCsp = $false
try {
    $bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($key),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    $rsa.ImportCspBlob($bytes)
    if ($rsa.ToXmlString($false) -cne [string]$publisher.public) { throw 'Signing key does not match the trusted public publisher.' }
    [Convert]::ToBase64String($bytes) | & gh secret set SUNNYOS_SIGNING_KEY --env $environment --repo $repo
    if ($LASTEXITCODE -ne 0) { throw 'GitHub did not accept the signing secret.' }
} finally {
    if ($bytes) { [Array]::Clear($bytes,0,$bytes.Length) }
    $rsa.Dispose()
}
Write-Host 'AUTOMATIC BETA SIGNING CONFIGURED' -ForegroundColor Green
Write-Host 'Your local key remains unchanged. Only publish/beta is permitted to use the environment secret.'
Write-Host 'Tell Sunny the setup finished. Do not share your signing key.'
