# MIORI 0.8 · Windows personal preview

## Start here

First quit the older build from its purple star tray icon. Closing its main window only hides it. With MIORI shut down, copy %LOCALAPPDATA%\local.miori.desktop to a safe location before upgrading. Opening a version 1 profile in 0.8 upgrades the SQLite profile to schema 2 and records a local recovery snapshot. The old app cannot read schema 2. Use your original backup to roll back.

Run MIORI.exe from the MIORI-0.8 folder, keeping both helper executables and _internal beside it. Alternatively extract the complete MIORI-0.8-Windows-x64.zip. The unsigned per-user setup installs to %LOCALAPPDATA%\Programs\MIORI-0.8. Run the same setup again to uninstall matching program files. Modified files, user reports and the profile stay in place. Windows x64, WebView2 and .NET Framework 4.8 with System.Speech are required. There is no updater, auto-start or model download.

## New in 0.8

Choose Companion → Full body → Show on desktop → Save changes, then try Roam, Sit, Sleep or Auto. The original portrait was used as a reference to draw new articulated artwork. Find the separate Cubism export under MIORI-FullBody. Personal use only.

In pet chat choose + → Attach file for PNG, JPEG, WebP or PDF up to 12 MB. Pick a PDF page and choose text or image mode. For images, choose Nemotron Vision or a compatible local Ollama model. The online review shows the outgoing image. Documents stay local until submission. Use + → Inbox for assignment questions and results.


To open the small chat bar, click the speech bubble on the desktop pet. Type and press Enter. Use + for files, model selection, task capture, a 25-minute focus session or a memory. Close with × or Escape. Quick chat keeps conversation text in memory only. Saving a note or issuing a local command can still change your profile.

Choose Layered in Character Studio for the new articulated Chibi. Its 25 SVG layers, atlas, Cubism runtime files and motions are included in MIORI-Live2D-Layered. The separate full-length portrait rig still uses one texture.


Choose Companion → Show on desktop → Save changes, then Roam or Auto. Right-click the pet to change activities. In Chat select local commands, an installed Ollama model, Groq or OpenRouter. Review the destination and outgoing text before each online send. Enter keys in the native prompt only. Mission Control now has a local assignment inbox. See Release-notes.md in the package or docs/progress/release-08.md for setup and limitations.

## Walkthrough

1. **Today and Tasks**. Add a task with a duration, optional prerequisite, project and reminder. Today includes overdue and undated tasks. Completing a repeating reminder advances it to the next future date on the local clock. Board view supports drag and drop and undo for task edits. Snooze shifts the recurrence anchor. Repeating items stay in the inbox until handled.
2. **Focus and Calendar**. Start or pause a timer and optionally link a task. Plan a day or week around existing blocks. The planner starts at 9 am, ranks urgency then priority, respects estimated durations and dependencies and leaves conflicts unplaced. Edit the proposed times before reviewing. Approval expires after two minutes. Changes elsewhere invalidate it.
3. **Chat**. Try "add task Read", "list today", "complete Read", "remind me to stretch in 10 minutes", "snooze stretch", "list reminders", "list projects", "focus 25", "remember Tea after lunch" or "recall tea". Exact titles resolve completion and snooze. Local commands are separate from model answers. In the main chat, choose Plan tasks to preview up to eight new tasks. In local mode enter one title per line. In model mode describe the work and optionally select one memory. Only the displayed excerpt and your request are sent. Review the proposed titles and durations, then approve once or decline. An invalid model proposal makes no changes.
4. **Optional model**. Choose Find Ollama models in Chat. This queries a trusted local server at 127.0.0.1 port 11434. The prompt and a system message go to the selected model. If you enable recent context, up to four earlier messages are included. Your local model choice persists on this device. Replies stream as plain text and cannot execute actions. Stop discards chunks. A request can remain active until the next chunk or timeout. No model is included.
5. **Memory**. Add, edit, search, pin or forget facts. Expired facts are excluded from normal recall. Search is local. Memory does not automatically enter AI prompts. Removing a fact does not erase copies in saved chat, exports or previous backups. Avoid secrets.
6. **Study and Projects**. Create notes, cards, decisions, milestones, habits and local drafts. Good schedules a card after one day then doubles its interval to a year. Again schedules ten minutes. Lens accepts pasted text or a selected .txt or .md file. Review and save a note explicitly. No screen capture or sending.
7. **Radar**. Save a public feed and optional keywords, then Check now. NASA, arXiv AI, robotics, machine learning and CPython, Rust and Node.js repository tags are fetched over HTTPS. Only fixed public URLs are requested. Keywords stay local. The Python feed includes prerelease tags. The optional daily check runs while the app is open. Cancel discards pending results. The network request can finish in the background. Saved headlines retain source links.
8. **Mission Control**. Inspect profile mutations and alert attempts. Pause actions to block new requests. Manual editing remains available. Desktop actions require enabling the setting and accepting an individual Windows prompt. Reports are new plain text files under Documents/MIORI. Windows Calculator and the report directory are the only launch targets. No shell, arbitrary paths, external messaging or unrestricted automation.
9. **Settings**. Voice, saved chat, desktop actions and Windows alerts are off initially. With voice enabled in the main chat, Dictate uses the default Windows recognizer for at most 12 seconds. Review text before sending. Read reply uses your selected Windows voice when available. Test notification checks Windows display confirmation. Switch off to remove voice controls. The default wake engine is local Vosk. Timed wake sessions, Command mode and an input meter are available. Voice remains off until enabled and activated. A compatible installed speech language and OS microphone permission are required.
10. **Companion**. In Character Studio choose Full body, Layered, Rig, Chibi or Portrait. Select an outfit, preview expressions and pause motion. The animated chibi responds to speech, alerts and focus sessions. Drag to reposition or double-click to chat. Use the tray to recenter. The supplied portrait stays static.

## Privacy and recovery

The local SQLite profile is unencrypted. Assignments and up to ten recent results each are stored in the same database outside profile snapshots. Removing a project deletes its assignments. Optional saved chat retains up to 50 turns. The service keeps the most recent 500 activity records without message bodies. Local snapshots include profile contents. Restore takes a new safety copy, pauses actions and disables voice, desktop access and daily fetch. Resume under Mission Control. Snapshots reside in the same database, so also keep a separate backup.

After quitting, the repository utility supports `uv run --directory services/core python ../../tools/profile_backup.py backup D:\Backups`. Keep each .db and .json pair together. Replace backup with restore and specify your own trusted .db file to restore. Review the exact destination and type RESTORE. This requires an existing closed profile. Never restore untrusted databases. The integrity hash does not establish authorship.

Windows reminder submission is optional and best effort. Quiet hours defer alerts from 22:00 to 07:00. The resident process checks every 15 seconds. Sleep, shutdown or quitting stops checks. Missed items remain in the inbox. Windows can suppress a submitted alert. After a crash a 90-second lease can lead to a repeat submission. If disconnected, retry from the dashboard. If a stale change fails, reload the current profile and review your edit.

## Development

Use PowerShell 7, Windows MSVC C++ desktop tools, Windows SDK, Rust stable, Node 22.20+, uv, Python 3.13, Edge and WebView2. From the source root run `pwsh -File tools/build.ps1`. This syncs dependencies, freezes the service, compiles the native helper and Tauri shell and packages the preview. Keep the originally supplied portrait at apps/desktop/public/miori.png for personal use only. The build checks its checksum. Missing art uses the butterfly fallback.

From services/core run `uv run --frozen ruff check .`, `uv run --frozen pytest -q` and `uv run --frozen python contracts.py --check`. From apps/desktop run `npm test`, `npm run build`, `node quick.mjs`, `node smoke.mjs`, `node workflow.mjs`, `node character.mjs` and `cargo test --locked --manifest-path src-tauri/Cargo.toml`. Use npm run desktop for development. npm run dev uses a separate browser-only profile, without private IPC. Launch with --test-profile for an isolated desktop smoke profile. See docs/progress for test evidence and remaining production gates.


