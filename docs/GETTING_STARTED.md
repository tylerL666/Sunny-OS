# Getting started with SunnyOS

[← Back to the project](../README.md)

This guide is for the **8.3.0 Beta** Windows release. SunnyOS is a desktop companion, not a new operating system. It does not replace Windows or install game mods.

## 1. Requirements

- Windows 11 x64 recommended. Windows must have PowerShell 5.1, the 64-bit .NET Framework compiler / .NET Framework 4.8 and Microsoft Edge WebView2 Runtime.
- At least 1 GB of available disk space for the app, local build files and rollback. Browser profiles may accumulate additional local cache.
- An internet connection for online music, websites, catalog art and update checks.
- Optional: a second monitor, a supported gamepad, and OpenRGB for RGB lighting.

No separate Python installation, GitHub account or GitHub Desktop is needed for the packaged beta. If a runtime is missing, use official Microsoft downloads rather than third-party DLL download websites.

## 2. Download and run

### Recommended: Setup

1. Download [SunnyOS-Setup.exe](https://github.com/tylerL666/Sunny-OS/releases/download/v8.3.0/SunnyOS-Setup.exe) from the official release. It is not Authenticode-signed; verify the source before running it and do not disable security protections.
2. Open the installer and click **Install SunnyOS**. No administrator access is normally required. The signed package is verified and extracted into `%LOCALAPPDATA%\SunnyOS\Installed`. Setup checks for required runtimes and offers to obtain the official Microsoft-signed WebView2 Runtime when missing. Setup creates a Start menu shortcut, an optional desktop shortcut, and a per-user Windows Installed apps entry.
3. Choose **Open SunnyOS**. The public publisher is included, and Beta is the default update channel. Existing installations are not overwritten; if you already have SunnyOS, update it in the app instead.

### Alternative: Portable ZIP

1. Go to [SunnyOS 8.3.0 Beta](https://github.com/tylerL666/Sunny-OS/releases/tag/v8.3.0).
2. Under Assets, download [SunnyOS.zip](https://github.com/tylerL666/Sunny-OS/releases/download/v8.3.0/SunnyOS.zip). Do not download the generated Source code ZIP.
3. Right-click the downloaded ZIP and choose **Extract All**. Put the complete extracted folder somewhere permanent and writable, such as Documents/SunnyOS.
4. Open the folder. Double-click **Start SunnyOS.cmd**. The launcher uses PowerShell to build the native Sunny-Browser executable, then opens it. Wait for the build and keep the entire folder together.
5. If a console stays open, use it to read the build output; it is intentional for diagnostics. Close it after the app has successfully launched.
6. Use Settings to choose your monitor under **Open on** / **Move here**, theme, motion level or optional sign-in startup. F11 toggles fullscreen; Esc exits fullscreen.

The launch script uses a process-local PowerShell execution-policy override for the trusted shipped script; no permanent policy change should be needed. No administrative access should normally be needed. The release is beta software and the launcher builds an unsigned executable. Verify that you downloaded it from the project before running it; do not disable Windows Defender or other security protections to bypass a warning.

## 3. First-use checklist

| Feature | Setup |
|---|---|
| Games | Open Games and refresh if needed. Supported installed launchers are detected locally. Right-click the Cinema view for library options, grid view, favorites, sort and refresh. Search by title, shortened initialism (e.g. COD or TTW), or words in any order. Controller focus remembers the chosen game in Cinema. Double-click a game to play it; a launcher may require sign-in or updates. |
| Music | Open Resonance / YouTube Music. Sign in with your own Google account and play a song. Switch to Now Playing for the cinematic view. Lyrics require optional online lookup or imported LRC content. |
| Discord / Sunny | Open the corresponding app and sign in directly with your own account. Existing Chrome cookies are not imported. Embedded login and service features can depend on WebView2 and the provider. |
| Controller | Connect a standard-mapped controller in Windows, focus SunnyOS and press a button. Left stick/D-pad navigates. Right stick moves the virtual pointer; A/Cross clicks. X/Square opens the music control menu, Y/Triangle focuses search, B/Circle goes back or closes a menu. Text entry still uses a keyboard. |
| Appearance | Settings → Appearance & desktop for wallpaper rotation, themes, glass and motion. |
| Lighting | Optional: run OpenRGB's local SDK server, scan, choose supported zones, preview colors, and explicitly Apply. No lighting change is required to use SunnyOS. |
| Voice | Optional: Settings → Voice control. Grant microphone access only if desired. Read the mode descriptions; wake mode keeps the default microphone active while enabled. Recognition uses Windows speech recognition and requests are sent to YouTube Music. |
| Phone Link | Optional: Settings → Phone Link. Use only on your trusted private Wi-Fi; scan the QR and pair using the displayed code. Stop Link to revoke access. Never expose the local unencrypted connection to the internet. |

## 4. Connect the signed updater

Setup includes the configured public publisher, so new Setup users can skip steps 1–4 unless the publisher has been disconnected. Portable users must connect a trusted publisher manually.

1. Download **[publisher.json](https://raw.githubusercontent.com/tylerL666/Sunny-OS/main/publisher.json)** (save the raw file as `publisher.json`). It contains public verification information, not the secret signing key. Verify your first copy with Tyler through a trusted channel.
2. Open SunnyOS → Settings → Update Center.
3. Expand Publisher & local updates, then choose **Connect publisher**. Select publisher.json.
4. Confirm you recognize the repository and publisher; choose the **Beta** channel. Click **Check for updates**.
5. If a newer release is available, read the notes, save work, then choose **Update now**. Keep SunnyOS running while the installer verifies and builds the package.
6. The app should restart. Confirm the displayed version. **Roll back** is available if a backup exists.

The published publisher file's SHA-256 is `b52a00609140f016ee2825341bbbc64a3dfb8f0d436d5f63117a5e5c59741671`. Compare this with a fingerprint you get directly from Tyler; the fingerprint on the same repository alone does not establish initial trust.

A publisher file is safe for the maintainer to distribute publicly, provided it is the public configuration only. Do **not** share private.dpapi, signing credentials, GitHub tokens, or the Windows user data folder. The signed channel manifest and signature (beta.json / beta.sig) are separate from publisher.json and cannot replace it. The updater verifies the signed manifest and release checksum; initial public-key trust still matters.

If you prefer a manual update, keep the release ZIP unextracted for the updater's local installation flow and obtain its matching SHA-256 checksum from the trusted maintainer. Alternatively, close SunnyOS and extract a clean newer release into another folder. Keep your previous working folder until the new build runs correctly.

## 5. Troubleshooting

7.5.2 reduces unnecessary background polling while keeping active playback, phone link and visible telemetry responsive. 7.6.0 adds brief artwork and page transitions; choose Reduced motion under Appearance & desktop to disable motion. 7.7.0 restores your last screen by default (Settings → Appearance & desktop → Restore last screen at startup). The last settings category and lyrics visibility are remembered, and controller handoffs require a fresh press. Embedded pages remain alive when hidden to preserve sessions; Sunny reduces hidden-dashboard work instead of forcibly suspending them. 7.8.0 refines the desktop glass, navigation and dashboard typography; the phone mirroring viewer has been removed, while optional Phone Link remote controls remain. 8.0.0 blends EVA portraits into the overview, avoids duplicate foreground art, bounds artwork crossfades to two layers, and unifies navigation icons. Default glass opacity is 60% and blur 18 px; your explicitly saved settings are preserved. 8.1.0 shortens the automatic startup animation, reuses telemetry charts, pauses queued artwork work on hidden panels, retains a bounded game-art cache for up to 12 seconds on a workspace switch, and reduces redundant music polling. 8.3.0 improves artwork matching and upgrade retries; in Now Playing, open Lyrics options to adjust timing (Earlier/Later, or reset), or click a timed lyric once to seek when the player supports seeking. Adjustments and imported lyrics are session-local. In YouTube Music, the top-right ellipsis opens browser actions including back, forward, reload, Native / EVA theme and stop & close. Actual RAM/CPU savings and external catalog results depend on your setup.

Open **Settings → Updates → System health → Run check** for local diagnostics. The panel reports required app files, native host and local-service memory (excluding WebView2 child processes), estimated managed app storage, update scratch space, publisher and rollback status. Choose Copy report if sharing a diagnostic summary. No report is automatically uploaded. A file-presence check is not a full integrity scan.

| Symptom | What to try |
|---|---|
| The launcher closes or fails | Make sure Extract All completed and all files are in the same folder. Run Start SunnyOS.cmd again; read the error and Sunny-build.log. |
| Missing .NET / WebView2 | Install or repair the official Microsoft .NET Framework and Edge WebView2 Runtime, then retry. If required, repair the official x64 Visual C++ runtime. |
| Music login or playback unavailable | Test the official website in a normal browser. Some embedded features, authentication and playback restrictions depend on the provider and account. |
| Game missing | Refresh the library, check its original launcher and look in Grid view. Cinema hides games with no suitable portrait cover. Manually add a supported local shortcut or executable where appropriate. |
| Wrong or missing cover | Allow online artwork lookup if you want it and use the art settings to choose/reset an override. Catalog matches and network availability vary. |
| Controller not detected | Verify Windows detects the controller, use a standard-mapped connection, focus the SunnyOS window and release held buttons before trying again. Use a physical mouse where a third-party site does not respond. |
| Update fails | Check the correct Beta publisher connection, internet connection and free disk space. Do not interrupt an install. Follow the error and use rollback or a previous clean package if available. |

Report problems on [GitHub Issues](https://github.com/tylerL666/Sunny-OS/issues). Include the SunnyOS version, Windows version, controller/monitor model if applicable, the steps to reproduce and a sanitized screenshot or log. Do not include credentials, private keys, account cookies, personal profile folders or other sensitive information.

## 6. Uninstall or move SunnyOS

Fresh installations created with Setup 7.5.0 or later appear in Windows Settings → Apps → Installed apps → SunnyOS → Uninstall. Close SunnyOS first and confirm removal. The app folder and its update rollback will be removed, while shared user data and external game files remain untouched. Older portable or Setup 7.4.2 installations do not automatically gain an uninstall entry. To remove these, close SunnyOS and remove only the application folder and matching shortcuts. Do not remove the entire SunnyOS user data directory unless you intend to erase your personal settings. Turn off Start Sunny when I sign in if enabled. Close SunnyOS before moving or deleting its application folder. Local settings and separate site profiles live in the Windows user data directory and are not automatically erased when the program folder is removed; preserve your personal data before deleting it. SunnyOS game discovery and artwork features are not intended to modify game installations, mods or saves.
