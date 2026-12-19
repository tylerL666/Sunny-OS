# Per-user Setup uninstall only. Never remove the shared SunnyOS profile.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$root = Join-Path $env:LOCALAPPDATA 'SunnyOS\Installed'
$marker = Join-Path $root '.sunny-setup'
$reg = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SunnyOS'
try {
    if ([IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') -ine [IO.Path]::GetFullPath($root).TrimEnd('\') -or
        !(Test-Path -LiteralPath $marker -PathType Leaf) -or (Get-Content -LiteralPath $marker -Raw).Trim() -cne 'SunnyOS-Setup-v1') {
        throw 'This is not a SunnyOS Setup installation. No files were removed.'
    }
    if (Get-Process -Name 'Sunny-Browser' -ErrorAction SilentlyContinue) { throw 'Close SunnyOS before uninstalling.' }
    $pending = New-Object 'System.Collections.Generic.Stack[string]'
    $pending.Push($root)
    foreach ($parent in @($root,(Split-Path $root -Parent))) {
        if ((Get-Item -LiteralPath $parent -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked install folders are not supported.' }
    }
    while ($pending.Count) {
        $next = $pending.Pop()
        foreach ($item in Get-ChildItem -LiteralPath $next -Force) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked files or folders found. No files were removed.' }
            if ($item.PSIsContainer) { $pending.Push($item.FullName) }
        }
    }
    $message = "Remove SunnyOS and its application files (including rollback) from $root ? Personal browser profiles, game installations, mods and saves outside that folder will be kept."
    if ([Windows.Forms.MessageBox]::Show($message,'Uninstall SunnyOS','YesNo','Question','Button2') -ne 'Yes') { return }
    $shell = New-Object -ComObject WScript.Shell
    foreach ($path in @(
        (Join-Path ([Environment]::GetFolderPath('Programs')) 'SunnyOS.lnk'),
        (Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'SunnyOS.lnk'),
        (Join-Path ([Environment]::GetFolderPath('Startup')) 'Sunny OS - Rei Edition.lnk')
    )) {
        if (Test-Path -LiteralPath $path -PathType Leaf) {
            $link = $shell.CreateShortcut($path)
            if ($link.WorkingDirectory -ieq $root) { Remove-Item -LiteralPath $path -Force }
        }
    }
    Set-Location -LiteralPath $env:TEMP
    Remove-Item -LiteralPath $root -Recurse -Force
    if (Test-Path -LiteralPath $reg) { Remove-Item -LiteralPath $reg -Force }
    [void][Windows.Forms.MessageBox]::Show('SunnyOS was removed. Personal settings and game files were kept.','SunnyOS')
} catch {
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'SunnyOS uninstall')
    exit 1
}
