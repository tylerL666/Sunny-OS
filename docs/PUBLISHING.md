# Publishing SunnyOS

Use the Windows checkout of this repository. Keep the installed application and the Git checkout in separate folders.

Prerequisites:

- Windows PowerShell 5.1 and the dependencies used by the normal launcher (Windows .NET Framework compiler and WebView2 libraries in the repository).
- Git for Windows or GitHub Desktop.
- GitHub CLI (`gh`) for publishing only. Install it from https://cli.github.com/ and run `gh auth login` once with an account that has release write access.
- The existing publisher signing key in the current Windows user's local SunnyOS Publisher directory. Never upload `private.dpapi` or copy it to another machine.
- Permission to redistribute all included content. Do not publish a package containing private data or unapproved third-party material.

Select and fetch a development commit containing the desired version in GitHub Desktop, check it out, then open PowerShell in that repository folder. Commit and push the source and increment VERSION for each new public release.

Prepare and compile a release package without signing or publishing:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\Publish-SunnyOS.ps1"
```

Once you have reviewed the source and release notes, publish a Beta update:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\Publish-SunnyOS.ps1" -Channel beta -Notes "Describe this update" -Publish
```

Use `-Channel stable` only after testing a release. The script packages a selected Git commit (HEAD by default; use `-Ref` to select another commit), builds a staging copy with the real launcher, signs with the existing local publisher key, uploads the ZIP to the version tag, and verifies its hash before uploading the signed channel metadata. A same-version ZIP with different bytes is refused. The current installed app is not modified. Output and recovery files are under `%LOCALAPPDATA%\SunnyOS\Publisher\Prepared`.

For an existing channel, the previous signed manifest and signature are retained in the preparation folder and verified before replacing them. GitHub replaces separate assets individually, so an update check during publication can temporarily fail signature verification. Retry the check when publication completes. If replacement fails, the publisher attempts to restore the old files; if recovery fails, inspect the saved previous-feed directory and restore the matching pair manually. The other channel is never overwritten.

CI prepares and compiles a package and signs/verifies it with a temporary test key. CI does not publish anything and never receives the real signing key. A real release still needs to be run from the owner's Windows account. Test installation and rollback on a spare copy before promoting a version to Stable.
