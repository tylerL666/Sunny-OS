param([Parameter(Mandatory=$true)][string]$Repo,
      [ValidateSet('stable','beta')][string]$Channel='stable',
      [string]$Zip,[string]$Notes='Maintenance release')
$ErrorActionPreference='Stop'
if($Repo -notmatch '^[A-Za-z0-9-]+/[A-Za-z0-9][A-Za-z0-9_.-]*$'){throw 'Use owner/repository'}
$dir=Join-Path $env:LOCALAPPDATA 'SunnyOS\Publisher'
$out=Join-Path $dir 'Share'
[void][IO.Directory]::CreateDirectory($out)
Add-Type -AssemblyName System.Security
$key=Join-Path $dir 'private.dpapi'
$rsa=New-Object System.Security.Cryptography.RSACryptoServiceProvider -ArgumentList 3072
$rsa.PersistKeyInCsp=$false
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
if(Test-Path -LiteralPath $key){
    $rsa.ImportCspBlob([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($key),$null,$scope))
}else{
    [IO.File]::WriteAllBytes($key,[Security.Cryptography.ProtectedData]::Protect($rsa.ExportCspBlob($true),$null,$scope))
}
$utf=New-Object Text.UTF8Encoding($false)
$feed=@{repo=$Repo;public=$rsa.ToXmlString($false)}|ConvertTo-Json -Compress
[IO.File]::WriteAllText((Join-Path $out 'publisher.json'),$feed,$utf)
if($Zip){
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $path=(Resolve-Path -LiteralPath $Zip).Path
    $archive=[IO.Compression.ZipFile]::OpenRead($path)
    try{
        $reader=New-Object IO.StreamReader($archive.GetEntry('VERSION').Open())
        try{$version=$reader.ReadToEnd().Trim()}finally{$reader.Dispose()}
    }finally{$archive.Dispose()}
    if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid VERSION'}
    $hash=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
    $manifest=@{version=$version;channel=$Channel;notes=$Notes;sha256=$hash}|ConvertTo-Json -Compress
    $bytes=$utf.GetBytes($manifest)
    if($bytes.Length -gt 32768){throw 'Shorten release notes'}
    $signature=$rsa.SignData($bytes,'SHA256')
    [IO.File]::WriteAllBytes((Join-Path $out "$Channel.json"),$bytes)
    [IO.File]::WriteAllBytes((Join-Path $out "$Channel.sig"),$signature)
    Write-Host "Upload the unchanged ZIP as SunnyOS.zip on tag v$version and $Channel.json plus $Channel.sig on tag updates."
}
Write-Host "Public files saved to $out"
