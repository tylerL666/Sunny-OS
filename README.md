<p align="center">
  <img src="Sunny-wordmark.png" alt="SunnyOS — Personal System Interface" width="340">
</p>

<h1 align="center">SunnyOS</h1>

<p align="center"><strong>Your games, your music, your desktop. One place.</strong></p>
<p align="center">A cinematic, EVA-inspired Windows companion built for a second monitor, a controller, and everyday PC use.</p>

<p align="center">
  <a href="https://github.com/tylerL666/Sunny-OS/releases/tag/v7.4.1"><img alt="Beta 7.4.1" src="https://img.shields.io/badge/Beta-7.4.1-8edaff?style=flat-square"></a>
  <img alt="Windows x64" src="https://img.shields.io/badge/Platform-Windows%20x64-334155?style=flat-square">
  <img alt="Release checks" src="https://img.shields.io/badge/Checks-77%20passing-238636?style=flat-square">
</p>

<p align="center">
  <a href="https://github.com/tylerL666/Sunny-OS/releases/download/v7.4.1/SunnyOS.zip"><strong>Download SunnyOS 7.4.1 Beta</strong></a> ·
  <a href="docs/GETTING_STARTED.md">Installation guide</a> ·
  <a href="docs/DEVELOPMENT.md">Development history</a> ·
  <a href="https://github.com/tylerL666/Sunny-OS/issues">Report an issue</a>
</p>

---

SunnyOS is a Windows desktop application, not a replacement operating system. It brings a visual game library, a music center, live PC information, web apps and personal controls together in a single, customizable interface. The goal is a polished, responsive experience with as little unnecessary clutter as possible.

## Get started

| | |
|---|---|
| **Recommended system** | Windows 11, 64-bit (x64). Other configurations are not guaranteed. |
| **Download** | [SunnyOS.zip — 7.4.1 Beta](https://github.com/tylerL666/Sunny-OS/releases/download/v7.4.1/SunnyOS.zip) (about 74 MB) |
| **Dependencies** | Windows PowerShell 5.1, .NET Framework 4.8 / x64 compiler, Microsoft Edge WebView2 Runtime. |
| **Disk space** | Allow at least 1 GB free for extraction, builds and update rollback. |
| **Optional** | Second monitor, standard-mapped Xbox or PlayStation controller, OpenRGB for supported lighting devices. |

1. Download **SunnyOS.zip** from the release, not GitHub's automatically generated source ZIP.
2. Right-click the ZIP and choose **Extract All**. Keep every file together in a permanent, writable folder (for example, Documents/SunnyOS).
3. Open the extracted folder and double-click **Start SunnyOS.cmd**.
4. The launcher compiles the native Windows application locally and opens SunnyOS. A first run can take a little longer.
5. Sign in to YouTube Music, Discord and Sunny/ChatGPT using your own accounts when needed. Explore Settings to choose a display, theme and preferences.

No separate Python installation, GitHub account, GitHub Desktop, or developer tools are normally required for the release ZIP. If Windows shows a security prompt, verify the publisher/source and proceed only if you trust the code. This is a beta and its executable is not Authenticode-signed.

**Need help?** [Read the complete setup and troubleshooting guide.](docs/GETTING_STARTED.md)

## Explore SunnyOS

| Area | What it does |
|---|---|
| **Games** | Detects supported Steam, Epic, Battle.net and local games; cinematic or grid library, favorites, search, sorting, cover lookup, large game artwork and launcher-aware play. |
| **Resonance** | Embedded YouTube Music, Windows media sessions, cinematic Now Playing, HD cover lookup, next-track artwork preloading, playback controls and optional synced lyrics. |
| **MAGI** | CPU, RAM, available NVIDIA GPU information, local drive usage, reminders and a personal overview. |
| **COMMS / Sunny / Nexus** | Embedded official Discord and ChatGPT sessions, and an integrated web-browsing surface with separate profiles. |
| **Frost** | Optional OpenRGB lighting integration, zone selection and explicit apply controls. |
| **Appearance** | EVA-inspired palettes, wallpaper gallery and rotation, glass surfaces, fullscreen, customizable display selection and reduced-motion options. |
| **Controller** | D-pad/stick navigation, right-stick virtual pointer, game launching, YouTube Music playback menu, search handoff and app switching. |
| **Voice & Phone Link** | Optional Windows speech controls and a local-network phone remote beta. Both require explicit setup. |
| **Update Center** | Signed beta release verification, version checks, local ZIP installs and rollback support. |

### Designed around the artwork

Cinema mode keeps the backdrop in focus and puts the game library in a slim, transparent lower shelf. Portrait covers keep their native proportions. Missing or unsuitable covers are hidden from Cinema but remain available in Grid view. Large landscape artwork uses adaptive framing, and nearby games are preloaded in bounded batches to reduce visible delays.

The project uses existing catalog assets and locally available art where possible; results depend on the catalog, game, network and permissions. HD artwork is preferred, not guaranteed.

### Made for a controller

| Xbox | PlayStation | Action |
|---|---|---|
| Left stick / D-pad | Left stick / D-pad | Move focus |
| Right stick | Right stick | Virtual pointer |
| A | Cross | Confirm / click |
| B | Circle | Back / close |
| X | Square | Context options / music controls |
| Y | Triangle | Search |
| LB / RB | L1 / R1 | Switch apps |
| LT / RT | L2 / R2 | Previous / next track |
| Menu | Options | Play / pause |
| View | Create | Overview |

YouTube Music's playback menu provides shortcuts for queue, seek, volume, mute, shuffle, repeat and likes when the relevant controls are available. Standard gamepad mapping is required. Some embedded website controls still need a physical mouse, and text entry uses the keyboard. This does not remap controllers inside PC games.

## Updates

This project is currently distributed on the **Beta** channel.

- [Browse releases](https://github.com/tylerL666/Sunny-OS/releases) to manually download a newer complete ZIP.
- For in-app updates, download the project's **[public publisher.json](https://raw.githubusercontent.com/tylerL666/Sunny-OS/main/publisher.json)** (save as `publisher.json`). Verify the first copy with Tyler through a trusted channel. In SunnyOS, open **Settings → Update Center → Publisher & local updates → Connect publisher**, choose that file, select **Beta**, then **Check for updates**.
- Once connected, use **Update now** when a signed release is available. Existing local profiles and settings are kept; the updater preserves a rollback copy of the application.
- Only the public publisher configuration may be distributed. **Never share the private signing key, GitHub tokens, or installed personal profiles.** Verify the publisher configuration with the maintainer before trusting it.

The release ZIP is already usable without connecting a publisher. Do not use the update channel's manifest or signature as the publisher configuration.

## Development status

**7.4.1 — Controller Edition**: the signed beta package has been published, all 77 automated checks passed, and the Windows build and publish workflow completed successfully. Live testing is ongoing on the original development PC; wider hardware and third-party website compatibility remain beta work.

Development milestones include the original dashboard, media and artwork integrations, EVA appearance, voice and phone link, signed release automation, cinematic gaming, controller support and the 7.4 interface polish. See the [development history](docs/DEVELOPMENT.md) for details.

- **Current beta source:** [publish/beta](https://github.com/tylerL666/Sunny-OS/tree/publish/beta).
- **Exact released source:** [v7.4.1](https://github.com/tylerL666/Sunny-OS/tree/v7.4.1).
- **Default branch:** the original 6.8.8 source snapshot is retained here alongside this project overview; download the release for the current app.

## Privacy, limitations & credits

SunnyOS stores personal preferences and browser profiles locally under the Windows user profile. Connected sites use their own accounts and terms; artwork and lyrics searches can send song or game metadata to the configured public providers. Optional voice control uses Windows speech recognition; Phone Link must be used only on a trusted private network.

SunnyOS is an independent project, not affiliated with or endorsed by Evangelion rightsholders, Google/YouTube, Discord, OpenAI, Valve, Epic, Blizzard, Microsoft or other third-party brands. Third-party assets, services and logos retain their respective owners' rights. Review the [license and notices](licenses/) and applicable provider terms before redistributing content.

**Built by Tyler, with Sunny.** Always improving, one update at a time.
