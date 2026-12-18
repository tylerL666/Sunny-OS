param([switch]$BuildOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Add-Type -AssemblyName System.Windows.Forms
$exe = Join-Path $PSScriptRoot 'Sunny-Browser.exe'
$tmp = Join-Path $PSScriptRoot 'Sunny-Browser.next.exe'
$stamp = Join-Path $PSScriptRoot '.sunny-build-hash'
$log = Join-Path $PSScriptRoot 'Sunny-build.log'
$mutex = New-Object System.Threading.Mutex($false, 'Local\SunnyOS_OneClick_Build')
$locked = $false
try {
    $locked = $mutex.WaitOne(0)
    if (-not $locked) { throw 'SunnyOS is already starting. Please wait.' }
    $running = Get-Process -Name 'Sunny-Browser' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }
    if ($running) { [void][System.Windows.Forms.MessageBox]::Show('SunnyOS is already running.','SunnyOS'); return }
    $inputs = @('source\Sunny.cs','source\Input.cs','source\Voice.cs','source\Mirror.cs','source\VoiceMatch.js','source\Sunny.ico','source\Sunny.manifest','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','Launch SunnyOS.ps1')
    $hash = (($inputs | ForEach-Object { (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash }) -join ':')
    $old = if (Test-Path -LiteralPath $stamp) { Get-Content -LiteralPath $stamp -Raw } else { '' }
    if (!(Test-Path -LiteralPath $exe) -or $old.Trim() -ne $hash) {
        $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        if (!(Test-Path -LiteralPath $csc)) { throw 'Windows .NET Framework compiler not found.' }
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
        $argsList = @('/nologo','/target:winexe','/platform:x64','/out:Sunny-Browser.next.exe','/win32icon:source\Sunny.ico','/win32manifest:source\Sunny.manifest','/r:System.dll','/r:System.Core.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll','/r:Microsoft.Web.WebView2.Core.dll','/r:Microsoft.Web.WebView2.WinForms.dll','source\Sunny.cs','source\Input.cs','source\Voice.cs','source\Mirror.cs')
        $speech = Join-Path (Split-Path $csc) 'WPF\System.Speech.dll'
        if (!(Test-Path -LiteralPath $speech)) {
            $speech = Get-ChildItem -Path "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Speech\*\System.Speech.dll" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
        }
        if ($speech) { if (Test-Path -LiteralPath $speech) { $argsList += @('/define:SPEECH', "/r:$speech") } }
        & $csc @argsList *> $log
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $tmp)) { throw 'Compilation failed. See Sunny-build.log.' }
        if (Test-Path -LiteralPath $exe) { [System.IO.File]::Replace($tmp,$exe,($exe + '.bak'),$true) } else { [System.IO.File]::Move($tmp,$exe) }
        Set-Content -LiteralPath $stamp -Value $hash -Encoding ASCII
    }
    if ($BuildOnly) { exit 0 }
    Start-Process -FilePath $exe -WorkingDirectory $PSScriptRoot
} catch {
    if ($BuildOnly) { exit 1 }
    $message = $_.Exception.Message
    [void][System.Windows.Forms.MessageBox]::Show("$message`n`nNo old executable was launched. Check Sunny-build.log in this folder.",'SunnyOS startup')
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
