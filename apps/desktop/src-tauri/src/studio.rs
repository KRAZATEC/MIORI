use crate::broker;
use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicUsize, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};
static EPOCH: AtomicUsize = AtomicUsize::new(0);
static BUSY: AtomicBool = AtomicBool::new(false);
static POSE: Mutex<(String, u8)> = Mutex::new((String::new(), 0));
pub fn stop() {
    EPOCH.fetch_add(1, Ordering::SeqCst);
}
#[tauri::command]
pub fn pose(window: tauri::Window, mode: String, mouth: u8) -> Result<(), String> {
    if window.label() != "main"
        || mouth > 100
        || !matches!(
            mode.as_str(),
            "Idle"
                | "Thinking"
                | "Listening"
                | "Speaking"
                | "Happy"
                | "Reminder"
                | "Focusing"
                | "Reading"
                | "Resting"
                | "Waving"
        )
    {
        return Err("Invalid pose".into());
    }
    *POSE.lock().unwrap() = (mode, mouth);
    Ok(())
}
#[tauri::command]
pub async fn studio(
    app: tauri::AppHandle,
    window: tauri::Window,
    connect: bool,
    events: tauri::ipc::Channel<String>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Open the main window".into());
    }
    if !connect {
        stop();
        return Ok(());
    }
    let id = EPOCH.load(Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let p = broker::get(&app)?;
        if p["work"]["options"]["paused"] != false {
            return Err("Actions paused".into());
        }
        if BUSY.swap(true, Ordering::SeqCst) {
            return Err("Already connected".into());
        }
        let result = bridge(id, events);
        BUSY.store(false, Ordering::SeqCst);
        let _ = broker::record_studio(&app, result.is_ok());
        result
    })
    .await
    .map_err(|_| "Connection interrupted")?
}
fn bridge(id: usize, events: tauri::ipc::Channel<String>) -> Result<(), String> {
    let path = std::env::current_exe()
        .map_err(|_| "Missing app")?
        .with_file_name("miori-native.exe");
    let mut child = Command::new(path)
        .creation_flags(0x08000000)
        .arg("studio")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "Missing helper")?;
    let mut input = child.stdin.take().unwrap();
    let mut reader = BufReader::new(child.stdout.take().unwrap());
    let (tx, rx) = std::sync::mpsc::channel();
    thread::spawn(move || {
        let mut line = String::new();
        if reader.read_line(&mut line).is_ok() && line.trim() == "ready" {
            let _ = tx.send(());
        }
    });
    let start = Instant::now();
    let mut ready = false;
    let mut sent = false;
    let result = loop {
        if id != EPOCH.load(Ordering::SeqCst) {
            break Ok(());
        }
        if let Ok(Some(status)) = child.try_wait() {
            break Err(match status.code() {
                Some(4) => "Load a Live2D model first.",
                Some(3) => "Studio access denied.",
                _ => "Check VTube Studio API on port 8001, plugin access and tracking inputs.",
            }
            .to_string());
        }
        if !ready && rx.try_recv().is_ok() {
            ready = true;
            if events.send("Connected".into()).is_err() {
                break Ok(());
            }
        }
        if !ready && start.elapsed() > Duration::from_secs(72) {
            break Err("Studio timed out".into());
        }
        let (mode, mouth) = POSE.lock().unwrap().clone();
        if ready || !sent {
            sent = true;
            if writeln!(
                input,
                "{} {}",
                if mode.is_empty() { "Idle" } else { &mode },
                mouth
            )
            .is_err()
            {
                break Err("Studio disconnected".into());
            }
        }
        thread::sleep(Duration::from_millis(100));
    };
    let _ = child.kill();
    let _ = child.wait();
    result
}
