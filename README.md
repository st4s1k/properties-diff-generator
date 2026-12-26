<p align="center"><img src="src-tauri/icons/128x128@2x.png" width="84" alt="Properties Diff Generator icon"></p>

<h1 align="center">Properties Diff Generator</h1>

<p align="center">
  <a href="https://github.com/st4s1k/properties-diff-generator/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/st4s1k/properties-diff-generator/ci.yml?label=CI" alt="CI"></a>
  <a href="https://github.com/st4s1k/properties-diff-generator/releases/latest"><img src="https://img.shields.io/github/v/release/st4s1k/properties-diff-generator?label=Release" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-555555" alt="Platform: macOS | Windows | Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-blue" alt="License: Apache-2.0"></a>
  <a href="https://github.com/sponsors/st4s1k"><img src="https://img.shields.io/badge/Sponsor-st4s1k-ea4aaa?logo=githubsponsors&logoColor=white" alt="Sponsor"></a>
</p>

<p align="center">
  Native cross-platform desktop app (macOS, Windows, Linux) built with Tauri 2 and Rust (<code>java-properties</code>)<br>
  to compare Java <code>.properties</code> files and generate missing, changed, or removed keys — no JVM required.
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/preview-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/preview-light.png">
  <img alt="Properties Diff Generator desktop preview" src="docs/preview-dark.png" width="100%">
</picture>

<details>
<summary>More previews (Light theme &amp; Raw .properties view)</summary>

<p><strong>Light theme (Inspector view)</strong></p>
<img alt="Properties Diff Generator light theme preview" src="docs/preview-light.png" width="100%">

<p><strong>Raw editable .properties view</strong></p>
<img alt="Properties Diff Generator raw .properties view preview" src="docs/preview-raw.png" width="100%">

</details>

## Features

- **Java `.properties` parser in Rust** — handles `=`/`:`/space delimiters, comments (`#`, `!`), multiline continuations, `\uXXXX` escapes, UTF-8, and ISO-8859-1 fallback.
- **Focused diff toggles** — outputs missing (`Added`) keys by default, with one-click `Changed` and `Removed` toggles.
- **One-click Swap (`⇄`)** — flip `CURRENT` and `NEW` to generate inverse diffs, rollback patches, or spot two-way env drift.
- **Docked 3-pane workspace** — `CURRENT`, `NEW`, and `DIFF` panes with synchronized line-number gutters and draggable splitters (double-click a splitter to reset).
- **Inspector & editable Raw output** — switch between the structured diff table (inline substring highlights, live filter, click any row to copy) and an editable `.properties` buffer.
- **Fast file workflow** — drag-and-drop files onto panes, native Open/Save dialogs, and automatic session persistence across restarts.
- **Adaptive themes** — `Auto` (follows OS), `Dark`, and `Light` modes.

## Download

**No installers** — download and run out of the box from [GitHub Releases](https://github.com/st4s1k/properties-diff-generator/releases/latest):

- **Windows:** `properties-diff-generator-windows-x64.exe` (standalone portable `.exe`)
- **macOS:** `properties-diff-generator-macos-arm64.zip` (Apple Silicon) / `properties-diff-generator-macos-x64.zip` (Intel) — unzip and run `Properties Diff Generator.app`
- **Linux:** `properties-diff-generator-linux-x64.AppImage` (`chmod +x` and run)

## Keyboard Shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Generate diff | `⌘↵` | `Ctrl+Enter` |
| Swap Current and New | `⇧⌘X` | `Ctrl+Shift+X` |
| Open Current file | `⌘O` | `Ctrl+O` |
| Open New file | `⇧⌘O` | `Ctrl+Shift+O` |
| Save diff as `.properties` | `⌘S` | `Ctrl+S` |
| Switch to Inspector view | `⌘1` | `Ctrl+1` |
| Switch to Raw view | `⌘2` | `Ctrl+2` |
| Focus Inspector filter | `⌘F` | `Ctrl+F` |
| Clear / exit filter | `Esc` | `Esc` |

## Build from Source

**Prerequisites:** Node.js 22+, Rust stable, and Tauri platform dependencies.

On Ubuntu/Debian, install the WebKitGTK and packaging libraries first:

```sh
sudo apt-get update && sudo apt-get install -y \
  libwebkit2gtk-4.1-dev \
  libappindicator3-dev \
  librsvg2-dev \
  patchelf
```

Install, run, build, and test:

```sh
npm ci
npm run tauri dev
npm run tauri build
cargo test --manifest-path src-tauri/Cargo.toml
```

## Releasing

Bump the version in [`package.json`](package.json), [`src-tauri/Cargo.toml`](src-tauri/Cargo.toml), and [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json), then push a `v*` tag (for example `v2.0.0`) to trigger [`.github/workflows/release.yml`](.github/workflows/release.yml).

## License

Licensed under the [Apache License 2.0](LICENSE).
