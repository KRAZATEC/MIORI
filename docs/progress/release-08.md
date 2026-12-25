# MIORI 0.8 · Windows personal build

Quit older versions from the tray and back up the full local profile before upgrading. Keep all runtime files together. This is an unsigned x64 evaluation build.

## Full body

Select Companion → Full body, enable Show on desktop, save, and choose a pet activity. The studio previews motion. The desktop follows the pet controls. A front-facing walk alternates steps and arm swing. Sitting uses a separate set of crossed legs. Sleep closes the eyes and brings up the blanket. In this style some other activities use the nearest full-body pose. Choose Chibi for the original prop animations.

For a standalone viewer, open MIORI-FullBody/Full.model3.json. Keep both PNGs and all motions in the same folder. The new artwork was redrawn using the supplied portrait as a visual reference. The appearance differs slightly. The export has 13 meshes, 17 controls and eight motion files including four transitions. The app renders the same meshes using WebGL with smoothed pose changes. The model is front-facing. Large turns, foot-to-ground collision physics, fully articulated fingers and an editable Cubism Editor project are unsupported. The original Rig, Portrait and Layered styles remain available.

## Quick chat

Click the desktop pet’s chat button to open a single 368 × 58 logical pixel bar beside the pet. The tray Chat item also opens it. A reply grows upward and scrolls within a small panel. Use the down chevron to fold the reply, or Escape to dismiss a menu, stop generation or close chat. The main Chat page remains available. Quick chat starts fresh and its transcript disappears on close. Tasks, notes and explicitly saved memories persist.

Choose + to attach one UTF-8 text file up to 6,400 bytes. Supported extensions are TXT, MD, CSV, JSON, LOG, TSV, SRT, VTT and ICS. Click the filename for a preview or use Save to Study to create a local note. For analysis select an AI model in +, type a question and press Enter. The prompt and serialized attachment must fit in 8,192 bytes. There is no silent upload. Inspect the native prompt before using an online model. A basic credentials filter can miss sensitive information. The attachment is for a single prompt. Audio and Office documents are unsupported.

PNG, JPEG, WebP and PDF attachments have a separate 12 MB input limit. Use + → Attach file, paste a supported image, or drop a file onto the bar. Image preview uses a JPEG copy with a white background, at most 1,440 pixels on the longest edge. The image limit is 40 megapixels before conversion. A PDF opens locally in PDF.js. Select one page with the arrows. Tap the mode button to switch between extracted text and a page image. A page without selectable text uses image mode. Only the selected page content and its filename and page number are submitted. Text excerpts stop at 6,000 UTF-8 bytes and must fit the combined prompt limit. Complex PDFs and embedded fonts may render imperfectly. Encrypted documents must be unlocked beforehand. Review the preview. Text pages can be saved as Study notes. Images and source PDFs are not saved to the profile.

For image mode select an installed vision-capable Ollama model or OpenRouter Nemotron Vision using nvidia/nemotron-3.5-super-vl:free. Choose the provider explicitly. The Windows confirmation displays the actual outgoing JPEG and text. Confirm only if the image and any visible personal data may be shared with the provider. Image contents are not scanned for secrets. No automatic paid fallback is configured. Online availability, limits and reply quality depend on the provider. PDF.js is distributed under Apache 2.0. See PDFjs-LICENSE.txt. Use Calendar for actual event import.

## Layered Chibi

Choose Companion → Layered → Show on desktop → Save changes. Select Roam or Auto. The desktop renderer uses the same artwork and motion curves as the separate Cubism export. It interpolates controls between poses. Other activities use the original Chibi artwork. For an external viewer open MIORI-Live2D-Layered/Pet.model3.json. Keep the files together. This is a distinct stylized design with editable SVG artwork, a texture atlas, 25 art meshes and 17 controls. Walk, Sit, Sleep and Idle are loops. SitDown, StandUp, Goodnight and WakeUp are transitions. No Cubism Editor project is included. The full-length Rig remains a separate single-texture model.

## Online chat

The initial mode is local. Groq uses llama-3.1-8b-instant. OpenRouter offers nvidia/nemotron-3.5-lightning:free and nvidia/nemotron-3-ultra-550b-a55b:free. Provider availability and quotas can change. Groq usage may cost money. There is no automatic fallback. Use a one-request key in the Windows confirmation dialog or set GROQ_API_KEY or OPENROUTER_API_KEY in the launch environment. Avoid placing keys in chat or source files. Environment variables can be inherited by child processes.

Inspect the entire message list in the native dialog, including optional recent history or selected memory. Cancel to keep the request local. Provider policies apply after sending. Stopping cannot recall a sent prompt. Choose Local commands before sending a dictated command for execution. Chat history can include online responses if enabled. Only simulated provider streams have been tested.

## Assignment inbox

Choose a local first-run time or leave the field empty. An Ollama assignment can ask a question and wait for a reply. Open + → Inbox from the pet or Mission Control in the main app to reply. The local model receives up to three recent result excerpts and past answers with the new reply. A reply resumes the same assignment. Branch into new assignment copies a short excerpt into a new draft. The last ten runs include user replies. Opening an inbox item marks it read. Inbox replies are stored even when ordinary chat history is disabled. Remove the assignment to delete its run history from the active database. No autonomous external action is granted by replying.

Create a project and link tasks. In Mission Control, queue a progress brief or load a local Ollama model for custom work. Choose once, hourly, daily or weekly. Each run starts on an available 15-second scheduler tick while MIORI runs. The next interval starts after completion. One assignment runs at a time, with up to 20 saved. Ollama gets the goal and at most 30 project tasks. Briefs show up to 12 open tasks. Revisit the inbox for results and draft a follow-up to an Ollama response. Run history retains up to ten results. Optional Windows alerts follow quiet hours. Choose a project note, draft or decision to include its current title and first 3,000 characters in each local Ollama run. Removing that reference pauses the assignment and clears the link. Prior results can still contain excerpts. Save a result to the project as a draft or enable Desktop actions and confirm export to an unsent plain-text EML file in Documents/MIORI. Email clients vary in how they open drafts. No recipients are set and nothing is sent. Pause discards pending output. An in-flight local model can finish computing. Run now restarts a paused or interrupted job. Deleting a project removes its jobs. In-app snapshots exclude assignments. Full offline database backups include them. There is no remote worker or autonomous app control.

## Desktop pet

Choose Chibi for the widest range of poses. Save Show on desktop, then choose Roam to walk across the current monitor near the taskbar or Auto for a loop of walks and breaks. Use Sit, Sleep, Read, Snack, Stretch or Wave for a fixed activity. Hover pauses walking. Drag to another screen and release there to change monitors. Right-click for a menu or choose Stay in Companion. Focus sessions and voice can interrupt movement. Reduced motion prevents walking. Rig supports stepping and seated or resting deformation. Chibi has the blanket, cookie and stretch poses.

## Wake recognition

Enable Windows voice in Settings and open the main Chat window. Pick a wake microphone from the selector. The first option is the default Windows input with local Vosk recognition. The last option switches to the Windows recognizer using the default device. Dictation and Command still use Windows speech on the default device.

Click Hey Miori and wait for Listening. Try “Hey Miori, list today” in one sentence. “Hey assistant” also works in the synthetic tests. A separate wake phrase allows a short second utterance. Supported commands are list today, list tasks, list projects, list reminders, focus twenty five, and remind me to take a break in ten minutes. Inspect the draft and send it yourself. Escape, Stop, switching away from Chat and hiding the main window stop listening. There is no automatic launch listener.

A wake session lasts about 55 seconds plus up to 10 seconds after activation. PCM capture uses 16 kHz mono on the selected Windows input. Voice data stays local and is not saved to disk. Check the meter and Windows recording privacy settings. An inactive meter suggests the wrong input, a muted microphone or an unsupported format. Recognition can miss a phrase or falsely trigger even with good input levels.

The live Windows grammar test detected speech but returned zero recognized utterances. Vosk was subsequently added and verified with synthetic speech. Live performance of this new engine remains unverified.

## Character

Choose Companion → Rig, preview a pose, then use Show on desktop and Save changes. The embedded WebGL character shares the exported control points. The expression preview affects the studio. The desktop follows app activity. The original Portrait and animated Chibi options remain available. Without WebGL the rig falls back to the still portrait.

The MIORI-Live2D folder contains a standalone Miori.model3.json, Miori.moc3, original PNG, parameter names, five expressions and five motions. Keep the folder together when loading it into a compatible external viewer. To drive an externally loaded character, use VTube Studio with its local API enabled on 8001 and choose Connect model. Approve the plugin there. The app sends tracking values only. Disconnect through the same control or close the main window. VTube Studio itself and the Cubism Editor are not included.

The full-length runtime rig uses a single transparent source texture divided into 140 deformable meshes with named part groups, 21 parameters and 12,330 keyforms. The face is small in the supplied full-length image. Motions are deliberately subtle to avoid exposing missing pixels. There are no separately repainted occluded layers, independently articulated fingers, large rotations, replacement costumes, an editable Cubism .cmo3 or a layered PSD. The source rig generator is in tools/rig. The licensed third-party exporter code and license are stored there. Personal use only pending a redistribution review.

## Workflows

Radar adds arXiv robotics and machine learning feeds and GitHub tag listings for Rust and Node.js. Fixed-source parser tests use local fixtures. Live availability and response formats can change.

Tasks → Board view supports drag and drop, keyboard-accessible lane selectors and one-step undo of task-only changes at the current profile version. Completing a repeating reminder advances it to the next occurrence. An intervening profile update invalidates undo.

Calendar accepts iCalendar files up to 500 KB with 1–500 single events. UTC and IANA named zones are supported. Clock gaps, ambiguous repeated hours, unsupported recurrences and collisions are skipped. Review the preview and approve before saving. Events must be 5–720 whole minutes. Export creates a reviewed UTC file up to 60 KB in Documents/MIORI. This does not synchronize a cloud calendar.

Mission Control requires Desktop actions for report files and GitHub reads. A public request asks Windows for confirmation. For a private request enter owner/repository and choose Read private repo. The separate native dialog accepts a fine-grained GitHub personal access token for that request only. Limit it to the selected repository with read access to issues. Never paste it into Chat. The helper transmits the token over HTTPS only to api.github.com. It does not save the token or return it to the renderer. Returned titles are visible in the app. Clear results or navigate away to dismiss them. Adding a task persists the title. No posting, sending, shell commands or automatic external writes are supported.

## Attribution and limits

Vosk 0.3.38 and vosk-model-small-en-us-0.15 by Alpha Cephei are provided under Apache 2.0. See Apache-2.0.txt and english/README. The voice dependency script checks the two downloaded archive hashes. The MOC3 export utility is adapted from MangoLion/stretchystudio commit 24a83a27ba43e43e9d2e3de5e33994594e6199c2, MIT, copyright 2026 Nguyen Phan. The test-only live2d-py runtime is not bundled.

Production gates still open include live acoustic acceptance, real VTube Studio and private GitHub sessions, third-party and artwork distribution clearance, clean-machine and upgrade tests, a full resource benchmark, accessibility review, signing, sustained reminder delivery and recovery testing. Roadmap work remains on persistent OAuth connectors, calendars, advanced operator permissions, research synthesis, optional cross-device features and 3D.
