@echo off
cd /d "%~dp0"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (echo Windows .NET Framework compiler not found. & pause & exit /b 1)
"%CSC%" /nologo /target:winexe /platform:x64 /out:Sunny-Browser.exe /win32icon:source\Sunny.ico /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll source\Sunny.cs
if errorlevel 1 (echo Build failed. Original Sunny.exe remains unchanged. & pause & exit /b 1)
echo Build complete. Close Sunny.exe and launch Sunny-Browser.exe.
pause
