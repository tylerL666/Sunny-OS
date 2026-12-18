param([string]$Folder)
$ErrorActionPreference='Stop'
$rsa=New-Object System.Security.Cryptography.RSACryptoServiceProvider
$rsa.PersistKeyInCsp=$false
$rsa.FromXmlString([IO.File]::ReadAllText((Join-Path $Folder 'public.xml')))
if (!$rsa.VerifyData([IO.File]::ReadAllBytes((Join-Path $Folder 'release.json')),'SHA256',[IO.File]::ReadAllBytes((Join-Path $Folder 'release.sig')))) {exit 1}
exit 0
