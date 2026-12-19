[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$Zip,
    [Parameter(Mandatory=$true)][string]$Manifest,
    [Parameter(Mandatory=$true)][string]$Signature,
    [Parameter(Mandatory=$true)][string]$Publisher,
    [Parameter(Mandatory=$true)][string]$Output
)
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$source = Join-Path $PSScriptRoot 'Setup.cs'
$icon = Join-Path (Split-Path $PSScriptRoot -Parent) 'source\Sunny.ico'
foreach ($path in @($csc,$source,$icon,$Zip,$Manifest,$Signature,$Publisher)) {
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing installer input: $path" }
}
$arguments = @('/nologo','/target:winexe','/platform:x64','/optimize+',
    "/out:$Output","/win32icon:$icon",'/r:System.dll','/r:System.Core.dll',
    '/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll',
    '/r:System.IO.Compression.dll','/r:Microsoft.CSharp.dll',
    "/resource:$Zip,SunnyOS.zip","/resource:$Manifest,release.json",
    "/resource:$Signature,release.sig","/resource:$Publisher,publisher.json",$source)
& $csc @arguments
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $Output -PathType Leaf)) { throw 'Installer compilation failed.' }
$test = Start-Process -FilePath $Output -ArgumentList '--verify' -Wait -PassThru
if ($test.ExitCode -ne 0) { throw "Installer signature or extraction test failed ($($test.ExitCode))." }
Write-Host "Verified installer: $Output"
