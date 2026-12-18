# Run from a Git checkout using Windows PowerShell 5.1.
[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z0-9-]+/[A-Za-z0-9][A-Za-z0-9_.-]*$')]
    [string]$Repo = 'tylerL666/Sunny-OS',
    [ValidateSet('beta','stable')][string]$Channel = 'beta',
    [string]$Ref = 'HEAD',
    [string]$Notes = 'SunnyOS maintenance release',
    [string]$OutputDirectory = (Join-Path $env:LOCALAPPDATA 'SunnyOS\Publisher\Prepared'),
    [ValidatePattern('^[a-fA-F0-9]{64}
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

function Resolve-SunnyGit {
    $command = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $desktop = Join-Path $env:LOCALAPPDATA 'GitHubDesktop'
    if (Test-Path -LiteralPath $desktop) {
        $candidate = Get-ChildItem -LiteralPath $desktop -Directory -Filter 'app-*' |
            Sort-Object LastWriteTime -Descending |
            ForEach-Object { Join-Path $_.FullName 'resources\app\git\cmd\git.exe' } |
            Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
            Select-Object -First 1
        if ($candidate) { return $candidate }
    }
    throw 'Git is required. Install Git for Windows or GitHub Desktop.'
}
function Invoke-SunnyGit {
    param([string[]]$Arguments)
    $result = & $git -C $PSScriptRoot -c core.quotePath=false @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git command failed: $($Arguments[0])" }
    return $result
}
function Invoke-SunnyGh {
    param([string[]]$Arguments)
    $result = & $gh @Arguments
    if ($LASTEXITCODE -ne 0) { throw "GitHub CLI command failed: $($Arguments[0]) $($Arguments[1])" }
    return $result
}
function Get-SunnyRelease {
    param([string]$Tag)
    for ($page = 1; ; $page++) {
        $raw = Invoke-SunnyGh @('api', "repos/$Repo/releases?per_page=100&page=$page")
        $items = @(($raw -join "`n") | ConvertFrom-Json)
        $match = @($items | Where-Object { $_.tag_name -ceq $Tag })
        if ($match.Count -gt 1) { throw "Duplicate releases for $Tag." }
        if ($match.Count -eq 1) { return $match[0] }
        if ($items.Count -lt 100) { return $null }
    }
}
function Get-SunnyHash {
    param([string]$Path)
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Assert-SunnyAsset {
    param($Release, [string]$Name, [string]$Path)
    $asset = @($Release.assets | Where-Object { $_.name -ceq $Name })
    if ($asset.Count -ne 1 -or $asset[0].state -ne 'uploaded') {
        throw "Missing or incomplete release asset: $Name"
    }
    $localHash = Get-SunnyHash $Path
    $digestProperty = $asset[0].PSObject.Properties['digest']
    if ($digestProperty -and $digestProperty.Value) {
        if ($digestProperty.Value -ne "sha256:$localHash") { throw "Asset checksum mismatch: $Name" }
    } else {
        $verifyDir = Join-Path $work ('verify-' + [Guid]::NewGuid().ToString('N'))
        [void][IO.Directory]::CreateDirectory($verifyDir)
        Invoke-SunnyGh @('release','download',$Release.tag_name,'--repo',$Repo,'--pattern',$Name,'--dir',$verifyDir) | Out-Host
        if ((Get-SunnyHash (Join-Path $verifyDir $Name)) -ne $localHash) { throw "Asset checksum mismatch: $Name" }
    }
}
function Read-SunnyManifest {
    param([string]$ManifestPath,[string]$SignaturePath)
    $rsa = New-Object Security.Cryptography.RSACryptoServiceProvider
    $rsa.PersistKeyInCsp = $false
    try {
        $rsa.FromXmlString([string]$publisher.public)
        $bytes = [IO.File]::ReadAllBytes($ManifestPath)
        if (!$rsa.VerifyData($bytes,'SHA256',[IO.File]::ReadAllBytes($SignaturePath))) {
            throw 'Update manifest signature failed verification.'
        }
        $manifest = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
        if ($manifest.channel -cne $Channel -or $manifest.version -notmatch '^(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}$' -or $manifest.sha256 -notmatch '^[a-f0-9]{64}$') {
            throw 'Invalid signed update manifest.'
        }
        return $manifest
    } finally { $rsa.Dispose() }
}

$git = Resolve-SunnyGit
$commit = ((Invoke-SunnyGit @('rev-parse','--verify',"$Ref^{commit}")) -join '').Trim()
if ($commit -notmatch '^[a-f0-9]{40}$') { throw 'Cannot resolve commit.' }
$versionText = ((Invoke-SunnyGit @('show',"${commit}:VERSION")) -join "`n").Trim()
if ($versionText -notmatch '^(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}$') { throw 'VERSION must be three numeric components.' }
$version = [version]$versionText
$tag = 'v' + $versionText
$publishRoot = Join-Path $env:LOCALAPPDATA 'SunnyOS\Publisher'

if ($Publish) {
    $ghCommand = Get-Command gh.exe -ErrorAction SilentlyContinue
    if (!$ghCommand) { throw 'Install GitHub CLI and run gh auth login before publishing.' }
    $gh = $ghCommand.Source
    Invoke-SunnyGh @('auth','status','--hostname','github.com') | Out-Host
    if (!(Test-Path -LiteralPath (Join-Path $publishRoot 'private.dpapi') -PathType Leaf)) {
        throw 'The existing local signing key is missing. Connect a trusted publisher before publishing.'
    }
    $remote = (Invoke-SunnyGh @('api',"repos/$Repo/commits/$commit") | Out-String | ConvertFrom-Json)
    if ($remote.sha -cne $commit) { throw 'Push the selected commit to GitHub before publishing.' }
    $existing = Get-SunnyRelease $tag
    if ($existing) {
        if ($existing.draft) { throw "A draft $tag already exists. Finish or inspect it before retrying." }
        $tagCommit = (Invoke-SunnyGh @('api',"repos/$Repo/commits/$tag") | Out-String | ConvertFrom-Json)
        if ($tagCommit.sha -cne $commit) { throw "$tag points to a different commit. Increment VERSION." }
    } else {
        # If a tag exists without a release, ensure it refers to this commit.
        $remoteTags = Invoke-SunnyGit @('ls-remote','--tags',"https://github.com/$Repo.git","refs/tags/$tag","refs/tags/$tag^{}")
        if ($remoteTags) {
            $tagLines = @($remoteTags)
            $peeled = @($tagLines | Where-Object { $_ -match '\^\{\}$' })
            $tip = if ($peeled.Count) { $peeled[0] } else { $tagLines[0] }
            if (($tip -split '\s+')[0] -cne $commit) { throw "$tag already points to another commit. Increment VERSION." }
        }
    }
}

# Only include tracked files required by the installed app. Root source duplicates,
# development configuration, Git history and local state are excluded.
$tracked = @(Invoke-SunnyGit @('ls-tree','-r','--name-only',$commit))
$modes = @(Invoke-SunnyGit @('ls-tree','-r',$commit))
if (@($modes | Where-Object { $_ -match '^(120000|160000) ' }).Count) { throw 'Linked files or submodules require review before packaging.' }
$dirs = @('app','iOS','licenses','phone','runtime','source','web')
$rootFiles = @('VERSION','Launch SunnyOS.ps1','Start SunnyOS.cmd','Start SunnyOS.vbs','Publisher.ps1',
    'Build browser update.cmd','BROWSER UPDATE.txt','CHAT THEME UPDATE.txt','Gallery notes.txt',
    'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')
$paths = @($dirs + @($tracked | Where-Object { $rootFiles -ccontains $_ -or $_ -cmatch '^START [^/]+\.txt$' }))
$packageFiles = @($tracked | Where-Object {
    $head = ($_ -split '/')[0]
    ($dirs -ccontains $head -and $_ -like '*/*') -or ($paths -ccontains $_)
})
$blocked = @($packageFiles | Where-Object {
    $_ -match '(?i)(^|/)(\.git|\.sunny-updates|__pycache__|\.env(?:\..*)?|private\.dpapi|publisher\.json|secrets\.json|credentials\.json|[^/]+\.(?:pfx|p12|pem|key|pyc|log|tmp))($|/)'
})
if ($blocked.Count) { throw "Review these unexpected package paths before publishing: $($blocked -join ', ')" }
$required = @('VERSION','Launch SunnyOS.ps1','Start SunnyOS.cmd','Publisher.ps1',
    'source/Sunny.cs','source/Voice.cs','source/Mirror.cs','source/VoiceMatch.js','source/Sunny.ico',
    'app/updates.py','app/verify.ps1','app/worker.py','web/index.html','runtime/python.exe',
    'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')
foreach ($file in $required) {
    if ($packageFiles -cnotcontains $file) { throw "Missing required package file: $file" }
}
$work = Join-Path $OutputDirectory ($tag + '-' + [Guid]::NewGuid().ToString('N').Substring(0,12))
[void][IO.Directory]::CreateDirectory($work)
$zip = Join-Path $work 'SunnyOS.zip'
Invoke-SunnyGit (@('--literal-pathspecs','archive','--format=zip','-9',"--output=$zip",$commit,'--') + $paths) | Out-Host
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    if ($archive.Entries.Count -gt 8000) { throw 'Archive exceeds updater file count limit.' }
    $actual = @($archive.Entries | Where-Object { $_.Name } | ForEach-Object { $_.FullName })
    if (@(Compare-Object -ReferenceObject ($packageFiles | Sort-Object) -DifferenceObject ($actual | Sort-Object) -CaseSensitive).Count) {
        throw 'Archive inventory differs from the selected Git files.'
    }
    if (@($actual | Group-Object | Where-Object { $_.Count -gt 1 }).Count) { throw 'Archive contains paths that collide on Windows.' }
    $expanded = ($archive.Entries | Measure-Object -Property Length -Sum).Sum
    if ($expanded -gt 1024MB -or (Get-Item -LiteralPath $zip).Length -gt 512MB) { throw 'Package exceeds updater limits.' }
} finally { $archive.Dispose() }
$stage = Join-Path $work 'build'
[IO.Compression.ZipFile]::ExtractToDirectory($zip,$stage)
$hash = Get-SunnyHash $zip
if ($TestedPackageSha256) {
    if ($hash -cne $TestedPackageSha256.ToLowerInvariant()) { throw "Package differs from the tested CI archive." }
    Write-Host "Archive matches tested CI package; no application build runs in the signing job."
} else {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $stage 'Launch SunnyOS.ps1') -BuildOnly
    $buildExit = $LASTEXITCODE
    if ($buildExit -ne 0 -or !(Test-Path -LiteralPath (Join-Path $stage 'Sunny-Browser.exe') -PathType Leaf)) {
        $log = Join-Path $stage 'Sunny-build.log'
        if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log | Out-Host }
        throw "Package build failed. Staging folder: $stage"
    }
}
Write-Host "Prepared $tag from $commit"
Write-Host "ZIP: $zip"
Write-Host "SHA256: $hash"
if (!$Publish) { Write-Host 'Preparation only. No releases were changed.'; return }

$mutex = New-Object Threading.Mutex($false,'Local\SunnyOS_Release_Publisher')
$locked = $false
try {
    $locked = $mutex.WaitOne(0)
    if (!$locked) { throw 'Another SunnyOS publishing operation is running.' }
    # The publisher uses the existing DPAPI key under the current Windows account.
    & (Join-Path $stage 'Publisher.ps1') -Repo $Repo -Channel $Channel -Zip $zip -Notes $Notes
    $share = Join-Path $publishRoot 'Share'
    $publisher = Get-Content -LiteralPath (Join-Path $share 'publisher.json') -Raw | ConvertFrom-Json
    if ($publisher.repo -ine $Repo) { throw 'Publisher configuration does not match the requested repository.' }
    $manifestName = "$Channel.json"
    $signatureName = "$Channel.sig"
    $manifestPath = Join-Path $work $manifestName
    $signaturePath = Join-Path $work $signatureName
    Copy-Item -LiteralPath (Join-Path $share $manifestName) -Destination $manifestPath
    Copy-Item -LiteralPath (Join-Path $share $signatureName) -Destination $signaturePath
    $signed = Read-SunnyManifest $manifestPath $signaturePath
    if ($signed.version -cne $versionText -or $signed.sha256 -cne $hash) { throw 'Signed manifest does not match the release ZIP.' }

    # Check the existing channel before creating the version release.
    $feed = Get-SunnyRelease 'updates'
    $previousDir = $null
    $sameFeed = $false
    if ($feed) {
        if ($feed.draft) { throw 'The updates release is a draft.' }
        $immutable = $feed.PSObject.Properties['immutable']
        if ($immutable -and $immutable.Value) { throw 'The updates release is immutable; the channel cannot be replaced.' }
        $names = @($feed.assets | ForEach-Object { $_.name })
        $hasManifest = $names -ccontains $manifestName
        $hasSignature = $names -ccontains $signatureName
        if ($hasManifest -xor $hasSignature) { throw "The $Channel channel has an incomplete manifest pair. Inspect it before retrying." }
        if ($hasManifest) {
            $previousDir = Join-Path $work 'previous-feed'
            [void][IO.Directory]::CreateDirectory($previousDir)
            Invoke-SunnyGh @('release','download','updates','--repo',$Repo,'--pattern',$manifestName,'--pattern',$signatureName,'--dir',$previousDir) | Out-Host
            $previous = Read-SunnyManifest (Join-Path $previousDir $manifestName) (Join-Path $previousDir $signatureName)
            if ([version]$previous.version -gt $version) { throw 'Refusing to advertise an older version.' }
            if ([version]$previous.version -eq $version) {
                if ($previous.sha256 -cne $hash) { throw 'This version already advertises different bytes. Increment VERSION.' }
                $sameFeed = $true
            }
        }
    }

    $notesPath = Join-Path $work 'notes.txt'
    [IO.File]::WriteAllText($notesPath,$Notes,(New-Object Text.UTF8Encoding($false)))
    $existing = Get-SunnyRelease $tag
    if (!$existing) {
        $a = @('release','create',$tag,$zip,'--repo',$Repo,'--target',$commit,'--title',"Sunny-OS $versionText",'--notes-file',$notesPath)
        if ($Channel -eq 'beta') { $a += @('--prerelease','--latest=false') } else { $a += '--latest' }
        Invoke-SunnyGh $a | Out-Host
        $existing = Get-SunnyRelease $tag
    }
    if (!$existing -or $existing.draft) { throw "The $tag release was not published." }
    $tagCommit = (Invoke-SunnyGh @('api',"repos/$Repo/commits/$tag") | Out-String | ConvertFrom-Json)
    if ($tagCommit.sha -cne $commit) { throw "$tag does not match the packaged Git commit." }
    Assert-SunnyAsset $existing 'SunnyOS.zip' $zip
    if ($sameFeed) { Write-Host "The $Channel channel already advertises $tag."; return }

    # A version ZIP is verified before the channel is changed. GitHub replaces
    # the two assets separately, so clients may briefly reject mismatched files.
    try {
        if (!$feed) {
            Invoke-SunnyGh @('release','create','updates',$manifestPath,$signaturePath,'--repo',$Repo,'--target',$commit,
                '--title','Sunny-OS Update Channel','--notes','Signed update channel metadata.','--prerelease','--latest=false') | Out-Host
        } else {
            $a = @('release','upload','updates',$manifestPath,$signaturePath,'--repo',$Repo)
            if ($previousDir) { $a += '--clobber' }
            Invoke-SunnyGh $a | Out-Host
        }
        $publishedFeed = Get-SunnyRelease 'updates'
        Assert-SunnyAsset $publishedFeed $manifestName $manifestPath
        Assert-SunnyAsset $publishedFeed $signatureName $signaturePath
    } catch {
        if ($previousDir) {
            try {
                Invoke-SunnyGh @('release','upload','updates',(Join-Path $previousDir $manifestName),
                    (Join-Path $previousDir $signatureName),'--repo',$Repo,'--clobber') | Out-Host
                $restoredFeed = Get-SunnyRelease 'updates'
                Assert-SunnyAsset $restoredFeed $manifestName (Join-Path $previousDir $manifestName)
                Assert-SunnyAsset $restoredFeed $signatureName (Join-Path $previousDir $signatureName)
                Write-Warning 'Restored the previous signed channel files.'
            } catch { Write-Warning "Automatic channel recovery failed. Previous files remain in $previousDir." }
        }
        throw
    }
    if ($Channel -eq 'stable' -and $existing.prerelease) {
        Invoke-SunnyGh @('release','edit',$tag,'--repo',$Repo,'--prerelease=false','--latest') | Out-Host
    }
    Write-Host "Published and verified $tag on $Channel."
    Write-Host "Release: https://github.com/$Repo/releases/tag/$tag"
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
)]
    [string]$TestedPackageSha256,
    [switch]$Publish
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

function Resolve-SunnyGit {
    $command = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $desktop = Join-Path $env:LOCALAPPDATA 'GitHubDesktop'
    if (Test-Path -LiteralPath $desktop) {
        $candidate = Get-ChildItem -LiteralPath $desktop -Directory -Filter 'app-*' |
            Sort-Object LastWriteTime -Descending |
            ForEach-Object { Join-Path $_.FullName 'resources\app\git\cmd\git.exe' } |
            Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
            Select-Object -First 1
        if ($candidate) { return $candidate }
    }
    throw 'Git is required. Install Git for Windows or GitHub Desktop.'
}
function Invoke-SunnyGit {
    param([string[]]$Arguments)
    $result = & $git -C $PSScriptRoot -c core.quotePath=false @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git command failed: $($Arguments[0])" }
    return $result
}
function Invoke-SunnyGh {
    param([string[]]$Arguments)
    $result = & $gh @Arguments
    if ($LASTEXITCODE -ne 0) { throw "GitHub CLI command failed: $($Arguments[0]) $($Arguments[1])" }
    return $result
}
function Get-SunnyRelease {
    param([string]$Tag)
    for ($page = 1; ; $page++) {
        $raw = Invoke-SunnyGh @('api', "repos/$Repo/releases?per_page=100&page=$page")
        $items = @(($raw -join "`n") | ConvertFrom-Json)
        $match = @($items | Where-Object { $_.tag_name -ceq $Tag })
        if ($match.Count -gt 1) { throw "Duplicate releases for $Tag." }
        if ($match.Count -eq 1) { return $match[0] }
        if ($items.Count -lt 100) { return $null }
    }
}
function Get-SunnyHash {
    param([string]$Path)
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Assert-SunnyAsset {
    param($Release, [string]$Name, [string]$Path)
    $asset = @($Release.assets | Where-Object { $_.name -ceq $Name })
    if ($asset.Count -ne 1 -or $asset[0].state -ne 'uploaded') {
        throw "Missing or incomplete release asset: $Name"
    }
    $localHash = Get-SunnyHash $Path
    $digestProperty = $asset[0].PSObject.Properties['digest']
    if ($digestProperty -and $digestProperty.Value) {
        if ($digestProperty.Value -ne "sha256:$localHash") { throw "Asset checksum mismatch: $Name" }
    } else {
        $verifyDir = Join-Path $work ('verify-' + [Guid]::NewGuid().ToString('N'))
        [void][IO.Directory]::CreateDirectory($verifyDir)
        Invoke-SunnyGh @('release','download',$Release.tag_name,'--repo',$Repo,'--pattern',$Name,'--dir',$verifyDir) | Out-Host
        if ((Get-SunnyHash (Join-Path $verifyDir $Name)) -ne $localHash) { throw "Asset checksum mismatch: $Name" }
    }
}
function Read-SunnyManifest {
    param([string]$ManifestPath,[string]$SignaturePath)
    $rsa = New-Object Security.Cryptography.RSACryptoServiceProvider
    $rsa.PersistKeyInCsp = $false
    try {
        $rsa.FromXmlString([string]$publisher.public)
        $bytes = [IO.File]::ReadAllBytes($ManifestPath)
        if (!$rsa.VerifyData($bytes,'SHA256',[IO.File]::ReadAllBytes($SignaturePath))) {
            throw 'Update manifest signature failed verification.'
        }
        $manifest = [Text.Encoding]::UTF8.GetString($bytes) | ConvertFrom-Json
        if ($manifest.channel -cne $Channel -or $manifest.version -notmatch '^(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}$' -or $manifest.sha256 -notmatch '^[a-f0-9]{64}$') {
            throw 'Invalid signed update manifest.'
        }
        return $manifest
    } finally { $rsa.Dispose() }
}

$git = Resolve-SunnyGit
$commit = ((Invoke-SunnyGit @('rev-parse','--verify',"$Ref^{commit}")) -join '').Trim()
if ($commit -notmatch '^[a-f0-9]{40}$') { throw 'Cannot resolve commit.' }
$versionText = ((Invoke-SunnyGit @('show',"${commit}:VERSION")) -join "`n").Trim()
if ($versionText -notmatch '^(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}$') { throw 'VERSION must be three numeric components.' }
$version = [version]$versionText
$tag = 'v' + $versionText
$publishRoot = Join-Path $env:LOCALAPPDATA 'SunnyOS\Publisher'

if ($Publish) {
    $ghCommand = Get-Command gh.exe -ErrorAction SilentlyContinue
    if (!$ghCommand) { throw 'Install GitHub CLI and run gh auth login before publishing.' }
    $gh = $ghCommand.Source
    Invoke-SunnyGh @('auth','status','--hostname','github.com') | Out-Host
    if (!(Test-Path -LiteralPath (Join-Path $publishRoot 'private.dpapi') -PathType Leaf)) {
        throw 'The existing local signing key is missing. Connect a trusted publisher before publishing.'
    }
    $remote = (Invoke-SunnyGh @('api',"repos/$Repo/commits/$commit") | Out-String | ConvertFrom-Json)
    if ($remote.sha -cne $commit) { throw 'Push the selected commit to GitHub before publishing.' }
    $existing = Get-SunnyRelease $tag
    if ($existing) {
        if ($existing.draft) { throw "A draft $tag already exists. Finish or inspect it before retrying." }
        $tagCommit = (Invoke-SunnyGh @('api',"repos/$Repo/commits/$tag") | Out-String | ConvertFrom-Json)
        if ($tagCommit.sha -cne $commit) { throw "$tag points to a different commit. Increment VERSION." }
    } else {
        # If a tag exists without a release, ensure it refers to this commit.
        $remoteTags = Invoke-SunnyGit @('ls-remote','--tags',"https://github.com/$Repo.git","refs/tags/$tag","refs/tags/$tag^{}")
        if ($remoteTags) {
            $tagLines = @($remoteTags)
            $peeled = @($tagLines | Where-Object { $_ -match '\^\{\}$' })
            $tip = if ($peeled.Count) { $peeled[0] } else { $tagLines[0] }
            if (($tip -split '\s+')[0] -cne $commit) { throw "$tag already points to another commit. Increment VERSION." }
        }
    }
}

# Only include tracked files required by the installed app. Root source duplicates,
# development configuration, Git history and local state are excluded.
$tracked = @(Invoke-SunnyGit @('ls-tree','-r','--name-only',$commit))
$modes = @(Invoke-SunnyGit @('ls-tree','-r',$commit))
if (@($modes | Where-Object { $_ -match '^(120000|160000) ' }).Count) { throw 'Linked files or submodules require review before packaging.' }
$dirs = @('app','iOS','licenses','phone','runtime','source','web')
$rootFiles = @('VERSION','Launch SunnyOS.ps1','Start SunnyOS.cmd','Start SunnyOS.vbs','Publisher.ps1',
    'Build browser update.cmd','BROWSER UPDATE.txt','CHAT THEME UPDATE.txt','Gallery notes.txt',
    'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')
$paths = @($dirs + @($tracked | Where-Object { $rootFiles -ccontains $_ -or $_ -cmatch '^START [^/]+\.txt$' }))
$packageFiles = @($tracked | Where-Object {
    $head = ($_ -split '/')[0]
    ($dirs -ccontains $head -and $_ -like '*/*') -or ($paths -ccontains $_)
})
$blocked = @($packageFiles | Where-Object {
    $_ -match '(?i)(^|/)(\.git|\.sunny-updates|__pycache__|\.env(?:\..*)?|private\.dpapi|publisher\.json|secrets\.json|credentials\.json|[^/]+\.(?:pfx|p12|pem|key|pyc|log|tmp))($|/)'
})
if ($blocked.Count) { throw "Review these unexpected package paths before publishing: $($blocked -join ', ')" }
$required = @('VERSION','Launch SunnyOS.ps1','Start SunnyOS.cmd','Publisher.ps1',
    'source/Sunny.cs','source/Voice.cs','source/Mirror.cs','source/VoiceMatch.js','source/Sunny.ico',
    'app/updates.py','app/verify.ps1','app/worker.py','web/index.html','runtime/python.exe',
    'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')
foreach ($file in $required) {
    if ($packageFiles -cnotcontains $file) { throw "Missing required package file: $file" }
}
$work = Join-Path $OutputDirectory ($tag + '-' + [Guid]::NewGuid().ToString('N').Substring(0,12))
[void][IO.Directory]::CreateDirectory($work)
$zip = Join-Path $work 'SunnyOS.zip'
Invoke-SunnyGit (@('--literal-pathspecs','archive','--format=zip','-9',"--output=$zip",$commit,'--') + $paths) | Out-Host
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    if ($archive.Entries.Count -gt 8000) { throw 'Archive exceeds updater file count limit.' }
    $actual = @($archive.Entries | Where-Object { $_.Name } | ForEach-Object { $_.FullName })
    if (@(Compare-Object -ReferenceObject ($packageFiles | Sort-Object) -DifferenceObject ($actual | Sort-Object) -CaseSensitive).Count) {
        throw 'Archive inventory differs from the selected Git files.'
    }
    if (@($actual | Group-Object | Where-Object { $_.Count -gt 1 }).Count) { throw 'Archive contains paths that collide on Windows.' }
    $expanded = ($archive.Entries | Measure-Object -Property Length -Sum).Sum
    if ($expanded -gt 1024MB -or (Get-Item -LiteralPath $zip).Length -gt 512MB) { throw 'Package exceeds updater limits.' }
} finally { $archive.Dispose() }
$stage = Join-Path $work 'build'
[IO.Compression.ZipFile]::ExtractToDirectory($zip,$stage)
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $stage 'Launch SunnyOS.ps1') -BuildOnly
$buildExit = $LASTEXITCODE
if ($buildExit -ne 0 -or !(Test-Path -LiteralPath (Join-Path $stage 'Sunny-Browser.exe') -PathType Leaf)) {
    $log = Join-Path $stage 'Sunny-build.log'
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log | Out-Host }
    throw "Package build failed. Staging folder: $stage"
}
$hash = Get-SunnyHash $zip
Write-Host "Prepared $tag from $commit"
Write-Host "ZIP: $zip"
Write-Host "SHA256: $hash"
if (!$Publish) { Write-Host 'Preparation only. No releases were changed.'; return }

$mutex = New-Object Threading.Mutex($false,'Local\SunnyOS_Release_Publisher')
$locked = $false
try {
    $locked = $mutex.WaitOne(0)
    if (!$locked) { throw 'Another SunnyOS publishing operation is running.' }
    # The publisher uses the existing DPAPI key under the current Windows account.
    & (Join-Path $stage 'Publisher.ps1') -Repo $Repo -Channel $Channel -Zip $zip -Notes $Notes
    $share = Join-Path $publishRoot 'Share'
    $publisher = Get-Content -LiteralPath (Join-Path $share 'publisher.json') -Raw | ConvertFrom-Json
    if ($publisher.repo -ine $Repo) { throw 'Publisher configuration does not match the requested repository.' }
    $manifestName = "$Channel.json"
    $signatureName = "$Channel.sig"
    $manifestPath = Join-Path $work $manifestName
    $signaturePath = Join-Path $work $signatureName
    Copy-Item -LiteralPath (Join-Path $share $manifestName) -Destination $manifestPath
    Copy-Item -LiteralPath (Join-Path $share $signatureName) -Destination $signaturePath
    $signed = Read-SunnyManifest $manifestPath $signaturePath
    if ($signed.version -cne $versionText -or $signed.sha256 -cne $hash) { throw 'Signed manifest does not match the release ZIP.' }

    # Check the existing channel before creating the version release.
    $feed = Get-SunnyRelease 'updates'
    $previousDir = $null
    $sameFeed = $false
    if ($feed) {
        if ($feed.draft) { throw 'The updates release is a draft.' }
        $immutable = $feed.PSObject.Properties['immutable']
        if ($immutable -and $immutable.Value) { throw 'The updates release is immutable; the channel cannot be replaced.' }
        $names = @($feed.assets | ForEach-Object { $_.name })
        $hasManifest = $names -ccontains $manifestName
        $hasSignature = $names -ccontains $signatureName
        if ($hasManifest -xor $hasSignature) { throw "The $Channel channel has an incomplete manifest pair. Inspect it before retrying." }
        if ($hasManifest) {
            $previousDir = Join-Path $work 'previous-feed'
            [void][IO.Directory]::CreateDirectory($previousDir)
            Invoke-SunnyGh @('release','download','updates','--repo',$Repo,'--pattern',$manifestName,'--pattern',$signatureName,'--dir',$previousDir) | Out-Host
            $previous = Read-SunnyManifest (Join-Path $previousDir $manifestName) (Join-Path $previousDir $signatureName)
            if ([version]$previous.version -gt $version) { throw 'Refusing to advertise an older version.' }
            if ([version]$previous.version -eq $version) {
                if ($previous.sha256 -cne $hash) { throw 'This version already advertises different bytes. Increment VERSION.' }
                $sameFeed = $true
            }
        }
    }

    $notesPath = Join-Path $work 'notes.txt'
    [IO.File]::WriteAllText($notesPath,$Notes,(New-Object Text.UTF8Encoding($false)))
    $existing = Get-SunnyRelease $tag
    if (!$existing) {
        $a = @('release','create',$tag,$zip,'--repo',$Repo,'--target',$commit,'--title',"Sunny-OS $versionText",'--notes-file',$notesPath)
        if ($Channel -eq 'beta') { $a += @('--prerelease','--latest=false') } else { $a += '--latest' }
        Invoke-SunnyGh $a | Out-Host
        $existing = Get-SunnyRelease $tag
    }
    if (!$existing -or $existing.draft) { throw "The $tag release was not published." }
    $tagCommit = (Invoke-SunnyGh @('api',"repos/$Repo/commits/$tag") | Out-String | ConvertFrom-Json)
    if ($tagCommit.sha -cne $commit) { throw "$tag does not match the packaged Git commit." }
    Assert-SunnyAsset $existing 'SunnyOS.zip' $zip
    if ($sameFeed) { Write-Host "The $Channel channel already advertises $tag."; return }

    # A version ZIP is verified before the channel is changed. GitHub replaces
    # the two assets separately, so clients may briefly reject mismatched files.
    try {
        if (!$feed) {
            Invoke-SunnyGh @('release','create','updates',$manifestPath,$signaturePath,'--repo',$Repo,'--target',$commit,
                '--title','Sunny-OS Update Channel','--notes','Signed update channel metadata.','--prerelease','--latest=false') | Out-Host
        } else {
            $a = @('release','upload','updates',$manifestPath,$signaturePath,'--repo',$Repo)
            if ($previousDir) { $a += '--clobber' }
            Invoke-SunnyGh $a | Out-Host
        }
        $publishedFeed = Get-SunnyRelease 'updates'
        Assert-SunnyAsset $publishedFeed $manifestName $manifestPath
        Assert-SunnyAsset $publishedFeed $signatureName $signaturePath
    } catch {
        if ($previousDir) {
            try {
                Invoke-SunnyGh @('release','upload','updates',(Join-Path $previousDir $manifestName),
                    (Join-Path $previousDir $signatureName),'--repo',$Repo,'--clobber') | Out-Host
                $restoredFeed = Get-SunnyRelease 'updates'
                Assert-SunnyAsset $restoredFeed $manifestName (Join-Path $previousDir $manifestName)
                Assert-SunnyAsset $restoredFeed $signatureName (Join-Path $previousDir $signatureName)
                Write-Warning 'Restored the previous signed channel files.'
            } catch { Write-Warning "Automatic channel recovery failed. Previous files remain in $previousDir." }
        }
        throw
    }
    if ($Channel -eq 'stable' -and $existing.prerelease) {
        Invoke-SunnyGh @('release','edit',$tag,'--repo',$Repo,'--prerelease=false','--latest') | Out-Host
    }
    Write-Host "Published and verified $tag on $Channel."
    Write-Host "Release: https://github.com/$Repo/releases/tag/$tag"
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
