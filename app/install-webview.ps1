# Called only by Setup, after the user consents and the package has been verified.
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:TEMP ('SunnyOS-WebView2-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($folder)
try {
    $file = Join-Path $folder 'MicrosoftEdgeWebview2Setup.exe'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $file -MaximumRedirection 5 -TimeoutSec 90
    $signature = Get-AuthenticodeSignature -LiteralPath $file
    if ($signature.Status -ne 'Valid' -or !$signature.SignerCertificate -or
        $signature.SignerCertificate.Subject -notmatch '(?:^|,\s*)O=Microsoft Corporation(?:,|$)') {
        throw 'The Microsoft runtime installer could not be authenticated. No installer ran.'
    }
    $p = Start-Process -FilePath $file -ArgumentList '/silent','/install' -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw "WebView2 installer returned $($p.ExitCode)." }
} finally { Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue }
