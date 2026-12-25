<p align="center"><img src="docs/media/hero.svg" alt="MIORI — A little company for your desktop" width="100%"></p>

<p align="center">
  <a href="#try-the-pet"><strong>Meet the pet</strong></a> ·
  <a href="#quick-chat"><strong>Open quick chat</strong></a> ·
  <a href="#run-on-windows"><strong>Run on Windows</strong></a> ·
  <a href="#data-and-permissions"><strong>Privacy</strong></a> ·
  <a href="https://github.com/KRAZATEC/MIORI/actions/workflows/windows.yml"><strong>Windows checks ↗</strong></a>
</p>

# MIORI 0.8

MIORI lives beside your Windows taskbar. Double-click the pet to capture a task, start a focus session or ask a question about a PDF. **Local commands work without an account or a language model.**

> [!NOTE]
> This is a Windows x64 development preview. The animated Chibi character ships as source. The personal portrait, texture atlases, exported models, voice model and Windows installer are separate from this checkout.

## Download for Windows

Get **MIORI-0.8.0-Windows-x64-Setup.exe** from the [MIORI 0.8.0 release](https://github.com/KRAZATEC/MIORI/releases/tag/v0.8.0). The installer needs Windows 10 or 11 x64, WebView2 and .NET Framework 4.8.

1. Quit any running MIORI instance from the tray. Back up your profile if upgrading.
2. Run Setup and confirm installation. The installer is unsigned, so Windows may show a SmartScreen warning. The release includes SHA-256 checksums.
3. Open `%LOCALAPPDATA%\Programs\MIORI\MIORI.exe` after installation. Run the same Setup again to uninstall. Your local profile stays on the computer.

The release includes Chibi, local commands and the English Vosk wake model. Ollama and online AI providers are optional and need separate setup.

## Try the pet

Choose **Companion → Chibi → Show on desktop → Save changes**. Open a pose below to see the actual renderer.

<details open>
<summary><strong>☀ Sit</strong> · Keep MIORI beside your work</summary>

<p align="center"><img src="docs/media/Miori-Sit.png" width="440" alt="Sitting Chibi in a lavender jacket"></p>

Drag the pet to another monitor. Right-click for activities. If she disappears, recenter her from the tray.

</details>

<details>
<summary><strong>☾ Sleep</strong> · Take a quiet break</summary>

<p align="center"><img src="docs/media/Miori-Sleep.png" width="440" alt="Sleeping Chibi under a lavender blanket"></p>

Choose **Sleep** for the blanket pose. Choose **Stay** to end the activity. Sleeping is a pose. It leaves the reminder scheduler running.

</details>

<details>
<summary><strong>✧ Roam</strong> · Make the desktop feel alive</summary>

Enable motion and choose **Roam** for walks near the taskbar or **Auto** for walks with breaks. Hover to pause a walk. Try **Read**, **Snack**, **Stretch** or **Wave** for a fixed activity. Reduced motion prevents roaming.

[Explore the animation states](apps/desktop/src/Chibi.tsx) · [See the pet controls](apps/desktop/src/Pet.tsx)

</details>

## Quick chat

<p align="center"><a href="#commands"><img src="docs/media/Miori-quick.png" alt="MIORI compact chat bar. Jump to commands." width="368"></a></p>

The bar opens at 368 × 58 logical pixels. Press **Enter** to send. Fold the reply with the chevron. **Esc** dismisses a menu, stops generation or closes the bar.

<details>
<summary><strong>＋ Open the attachment menu</strong></summary>

<p align="center"><img src="docs/media/Miori-menu.png" alt="Attachment and model options in the browser preview" width="368"></p>

| Drop one file | What you can send |
| --- | --- |
| PDF up to 12 MB | Pick one page. Switch between a text excerpt and an image before sending. |
| PNG, JPEG or WebP up to 12 MB | Preview the resized JPEG. Choose a vision model. |
| UTF-8 text up to 6,400 bytes | Ask about the excerpt or save it as a Study note. |

The combined text limit is 8,192 bytes. Scans use image mode. Review the page, filename and any personal details before approving a cloud request.

[Read the attachment limits](docs/progress/release-08.md#quick-chat)

</details>

### Commands

Choose **Local commands**. Expand a goal and send each line separately.

<details>
<summary><strong>Plan my next 25 minutes</strong></summary>

```text
add task Outline a chapter
list today
focus 25
```

When you finish, send `complete Outline a chapter`. Use the exact title to select the task.

</details>

<details>
<summary><strong>Remember a break</strong></summary>

```text
remind me to stretch in 10 minutes
list reminders
```

Windows notifications are optional. Keep MIORI running for scheduled checks. Quiet hours defer alerts from 22:00 to 07:00.

</details>

<details>
<summary><strong>Save a preference</strong></summary>

```text
remember Tea after lunch
recall tea
```

Open **Memory** to edit or forget the entry. Closing quick chat clears the conversation but keeps explicitly saved items.

</details>

<details>
<summary><strong>Schedule a recurring project brief</strong></summary>

1. Create a project and link a task.
2. In **Mission Control**, queue a progress brief and choose a schedule.
3. Open the inbox for results. A local Ollama assignment can ask a follow-up question.
4. Save a draft or review an unsent EML export. MIORI does not send email.

[See scheduling and history limits](docs/progress/release-08.md#assignment-inbox)

</details>

## Run on Windows

For the desktop app, install PowerShell 7, Git, Node.js 22.20+, uv, Rust stable with the MSVC toolchain, Visual Studio C++ desktop tools, Windows SDK, Edge, WebView2 and .NET Framework 4.8 with System.Speech. Use an account with repository access.

```powershell
git clone https://github.com/KRAZATEC/MIORI.git
cd MIORI
uv sync --directory services/core --frozen --python 3.13
pwsh -File tools/native.ps1
cd apps/desktop
npm ci
npm run build
cargo run --locked --manifest-path src-tauri/Cargo.toml -- --test-profile
```

This starts an isolated profile. Quit via the tray before switching to `npm run desktop` for normal use. Back up any existing profile before upgrading.

<details>
<summary><strong>Only want to explore the interface?</strong></summary>

From the repository root, run the following with Node installed.

```powershell
cd apps/desktop
npm ci
npm run dev
```

Open the local URL printed by Vite. Browser preview uses separate storage and lacks native desktop integrations. Append `/#chat` to the origin to try the compact bar.

</details>

## Data and permissions

| Mode | Destination | Suitable for |
| --- | --- | --- |
| Local commands | On-device logic | Tasks, reminders, timers and saved facts |
| Ollama | Local service on port 11434 | Chat and assignments. Images require a vision model. |
| Groq | Groq after native review | Online text chat |
| OpenRouter | OpenRouter after native review | Nemotron text or vision, depending on model availability |

Online requests may incur charges or hit quotas. Use the native one-request key dialog. Keep credentials out of chat and Git. Model replies cannot execute desktop actions.

<details>
<summary><strong>Trace a request through the app</strong></summary>

```mermaid
flowchart TD
  UI[Pet or workspace] --> Shell[Tauri command handlers]
  Shell --> Core[Python service]
  Core --> DB[(Local SQLite profile)]
  Shell --> Local[Local Ollama]
  Shell --> Review{Native online review}
  Review -->|Approve| Cloud[Groq or OpenRouter]
  Review -->|Cancel| Stop[No upload]
```

The local database is unencrypted. Assignment history persists independently of chat history. Quit before making an offline backup.

[Backup and recovery](docs/guide.md#privacy-and-recovery) · [Native broker](apps/desktop/src-tauri/src/broker.rs) · [Python service](services/core)

</details>

<details>
<summary><strong>What needs extra setup?</strong></summary>

- Voice is opt-in. The timed Vosk wake session needs separate acoustic dependencies. Synthetic speech passed in the personal build. Live microphone acceptance remains open.
- VTube Studio needs a compatible loaded model and local plugin approval. Calendar exchange uses files. GitHub issue access is read-only.
- Personal build scripts expect additional artwork and runtime files. The [personal build guide](docs/guide.md) and [0.8 release notes](docs/progress/release-08.md) describe that environment.
- Signing, clean-machine upgrades, long-running reliability and live provider acceptance remain open. See the [validation record](docs/progress/validation-08.md).

</details>

## Verify a checkout

After dependency setup, run these from the repository root. Tests use temporary profiles and fixtures.

```powershell
cd services/core
uv run --frozen ruff check .
uv run --frozen pytest -q . ../../tools/test_backup.py
uv run --frozen python contracts.py --check
cd ../../apps/desktop
npm test
npm run build
node quick.mjs
node smoke.mjs
node workflow.mjs
node character.mjs
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

[Windows workflow](.github/workflows/windows.yml) · [Contracts](packages/contracts/v1.json) · [Rig tooling and attribution](tools/rig/README.md) · [Back to MIORI ↑](#miori-08)
