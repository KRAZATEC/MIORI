# MIORI architecture

```mermaid
flowchart LR
 UI[Local React windows] -->|Tauri IPC| Rust[Windows shell and tray]
 Rust -->|private stdin bootstrap| Core[Python service]
 Rust -->|authenticated loopback| Core
 Core -->|transaction| SQLite[(Profile and outbox)]
```

1. Rust embeds the compiled Vite application. Only the avatar needs native drag permission. Profile commands check window labels. No renderer shell, filesystem, network provider or arbitrary URL broker is exposed. Single-instance launch restores the main window.
2. The Python service binds port zero on IPv4 loopback. Its parent passes fresh random credentials and the app directory over inherited stdin. The service returns a port after startup. The client disables proxies, limits request time, and never sends the token to JavaScript. The service checks Host, rejects Origin, disables documentation and redacts input validation failures. EOF signals exit. Processes running as this user remain trusted. This is not a sandbox.
3. Python owns WAL SQLite and foreign keys. This preview uses one validated, versioned profile snapshot for settings and small lists. A guarded update and a content-free event commit together. Stale writes return conflict. This reduces migration complexity now but requires full-snapshot updates. Normalize tasks, reminder occurrences and job leases before adding concurrent workers. Back up before upgrades. No automatic downgrade.
4. The bundled portrait is a flat personal reference. Missing artwork falls back to the butterfly mark. No facial animation or production license assumed. Optional movement respects system preferences.
5. No cloud, passive monitoring, credentials, external actions or generic tool executor. Commands are bounded local edits. Future model output must pass separate authorization and effect verification. Never give a model direct broker access.
6. Portable PyInstaller directory with a sibling Windows executable keeps the private bootstrap independent of shell plugins. Development binaries are unsigned. Production needs signed packages, rights clearance, integrity verification and separate installer testing.
