# SunnyOS development history

[← Back to the project](../README.md) · [Current beta source](https://github.com/tylerL666/Sunny-OS/tree/publish/beta) · [Releases](https://github.com/tylerL666/Sunny-OS/releases)

This is a milestone-level history, not an exhaustive commit-by-commit changelog. Releases are experimental beta builds unless labeled otherwise.

| Milestone | Development |
|---|---|
| 2.x–4.x | Personal Windows dashboard, Ruby desk buddy, PC/drive information, media controls, custom artwork, integrated browser surfaces, MAGI/EVA themes, command palette and fullscreen. |
| 5.x | Glass appearance refinements, cinematic media, improved typography, unified web surfaces and wallpaper controls. |
| 6.0–6.4 | Animated startup, scene gallery, reactive music visuals, adjustable lighting and visible-art clarity improvements. |
| 6.5–6.8 | Experimental Windows voice control, local phone remote, legacy optional mirroring integration, signed Update Center and rollback. |
| 6.8.9–7.0 | Improved music requests and artwork matching, GitHub publishing workflow, automatic beta updates, memory-bounded HD cover improvements. |
| 7.1–7.2 | Unified design and settings, media layout improvements, synchronized lyrics and integrated cinematic presentation. |
| 7.3 | Expanded game discovery and catalog artwork; Battle.net and local games, playtime sorting where available, cinematic game shelf and adaptive hero art, bounded 25-title artwork preloading, controller navigation, portrait-only Cinema mode. |
| 7.4.0 | Adaptive artwork framing, softened landscape boundaries, improved game keyboard navigation, persistent music view, refined dock, lyrics scrolling, controller consistency and updater feedback. |
| 7.4.1 | Controller-focused update: right-stick virtual mouse, YouTube Music focus handoff, playback menu, search, and held-button repeat safeguards. |

## How it is built

- Windows desktop host: C# / WinForms and WebView2, with isolated site profiles.
- App interface: HTML, CSS and JavaScript.
- Local worker: Python shipped with the Windows release, with local media/artwork/game integrations and optional OpenRGB.
- Release pipeline: GitHub Actions, Windows package build, signed update manifests, release checksum verification and rollback.
- Artwork: prefers original provider assets with actual dimensions. Automatic artwork caches are bounded; browser and Windows caches may still use local storage.
- Controller: standard Gamepad API mappings, focus navigation and a virtual pointer; embedded pages receive a restricted host navigation channel.

## Testing status

The **7.4.1** source passed **56 JavaScript tests and 21 Python tests (77 total)**. Its Windows compile and signed beta publication completed successfully. This does not guarantee every real controller, monitor, game library or third-party website flow works. Testing on additional PCs and accounts is encouraged.

## Development direction

- Broader controller and embedded-site compatibility; smoother navigation and pointer controls.
- Reliable artwork selection and rendering, especially across differently sized screens.
- Continued focus on a minimal interface, low overhead and predictable updates.
- Fresh-install and compatibility testing on additional Windows computers.

The primary branch retains the original 6.8.8 source snapshot; active work and release builds use the [publish/beta branch](https://github.com/tylerL666/Sunny-OS/tree/publish/beta). Developers interested in the release workflow can read the [publishing guide](https://github.com/tylerL666/Sunny-OS/blob/publish/beta/docs/PUBLISHING.md). Keep the Git checkout separate from an installed application folder.
