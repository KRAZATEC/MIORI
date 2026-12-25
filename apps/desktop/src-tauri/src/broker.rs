use crate::core;
use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read, Write},
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::atomic::{AtomicBool, AtomicUsize, Ordering},
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};
static HALT: AtomicUsize = AtomicUsize::new(0);
static BUSY: AtomicBool = AtomicBool::new(false);
fn check(window: &tauri::Window) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Use the main window".into());
    }
    Ok(())
}
fn rpc(app: &AppHandle, data: Value) -> Result<Value, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "Storage unavailable")?;
    core::call(&app.state::<core::State>(), &dir, "operate", Some(data))
}
pub fn get(app: &AppHandle) -> Result<Value, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "Storage unavailable")?;
    core::call(&app.state::<core::State>(), &dir, "profile", None)
}
#[tauri::command]
pub async fn workspace(
    app: AppHandle,
    window: tauri::Window,
    data: Value,
) -> Result<Value, String> {
    if window.label() != "chat"
        || !matches!(data["op"].as_str(), Some("jobs" | "job_read" | "job_reply"))
    {
        check(&window)?;
    }
    if !matches!(
        data["op"].as_str(),
        Some(
            "jobs"
                | "job_reply"
                | "job_log"
                | "job_add"
                | "job_read"
                | "job_pause"
                | "job_run"
                | "job_delete"
                | "audit"
                | "memory_search"
                | "backup"
                | "restore"
                | "delete_backup"
                | "propose"
                | "preview"
                | "approve"
                | "decline"
                | "radar"
                | "cancel"
        )
    ) {
        return Err("Unknown operation".into());
    }
    tauri::async_runtime::spawn_blocking(move || rpc(&app, data))
        .await
        .map_err(|_| "Core unavailable")?
}
#[tauri::command]
pub fn silence(window: tauri::Window) -> Result<(), String> {
    check(&window)?;
    HALT.fetch_add(1, Ordering::SeqCst);
    Ok(())
}
fn run(
    action: &str,
    text: &str,
    timeout: u64,
    generation: Option<usize>,
    mouth: Option<tauri::ipc::Channel<u8>>,
) -> Result<String, String> {
    let path = std::env::current_exe()
        .map_err(|_| "Missing executable")?
        .with_file_name("miori-native.exe");
    let capture = matches!(action, "listen" | "wake" | "commands");
    let mut cmd = Command::new(path);
    cmd.arg(action);
    if capture {
        cmd.arg(std::process::id().to_string());
    }
    let mut child = cmd
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "Missing Windows helper")?;
    let mut input = child.stdin.take().unwrap();
    let bytes = text.as_bytes().to_vec();
    thread::spawn(move || {
        let _ = input.write_all(&bytes);
    });
    let reader = child.stdout.take().unwrap();
    let stream = thread::spawn(move || -> Result<String, String> {
        if let Some(channel) = mouth {
            for line in BufReader::new(reader).lines().map_while(Result::ok) {
                if capture {
                    match line.as_str() {
                        "waiting" => {
                            let _ = channel.send(252);
                        }
                        "ready" => {
                            let _ = channel.send(251);
                        }
                        "awake" => {
                            let _ = channel.send(250);
                        }
                        _ => {
                            if let Some(level) = line
                                .strip_prefix("level ")
                                .and_then(|v| v.parse::<u8>().ok())
                            {
                                let _ = channel.send(level.min(100));
                            }
                            if let Some(text) = line.strip_prefix("text ") {
                                return Ok(text.to_string());
                            }
                        }
                    }
                    continue;
                }
                if let Ok(n) = line.parse::<u8>() {
                    let _ = channel.send(n);
                }
            }
            let _ = channel.send(0);
            return Ok(String::new());
        }
        let mut output = String::new();
        reader
            .take(32768)
            .read_to_string(&mut output)
            .map_err(|_| "Read failed")?;
        Ok(output)
    });
    let start = Instant::now();
    loop {
        if start.elapsed() > Duration::from_secs(timeout)
            || generation.is_some_and(|v| HALT.load(Ordering::SeqCst) != v)
        {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Stopped or timed out".into());
        }
        if let Ok(Some(status)) = child.try_wait() {
            if !status.success() {
                return Err(match status.code(){Some(3)=>"Declined",Some(4)=>"Save a report first",Some(5)=>"Allow microphone access for desktop apps in Windows privacy settings.",Some(6)=>"No input level detected. Check the default Windows microphone and mute switch.",Some(7)=>"Speech was unclear. Try Command mode or move closer to the mic.",Some(8)=>"Wake session finished without a match.",Some(10)=>"Install an English Windows speech recognizer.",Some(13)=>"Offline English model unavailable. Select the Windows recognizer.",Some(14)=>"Unable to open this microphone at 16 kHz. Check permissions and try a different input.",Some(12)=>"GitHub request failed. Check the public repository name, connection and rate limit.",Some(11)=>"Unsupported file or public repository.",_=>"Windows could not complete this request. Check device and language availability."}.into());
            }
            return stream.join().map_err(|_| "Native stream failed")?;
        }
        thread::sleep(Duration::from_millis(80))
    }
}
#[tauri::command]
pub async fn device(
    app: AppHandle,
    window: tauri::Window,
    action: String,
    text: String,
    mouth: tauri::ipc::Channel<u8>,
) -> Result<String, String> {
    check(&window)?;
    let generation = HALT.load(Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        if action == "check_alert" {
            if get(&app)?["work"]["options"]["paused"] != false {
                return Err("Actions paused".into());
            }
            let result = run(
                "alert",
                "MIORI notification test. No action is needed.",
                12,
                None,
                None,
            )?;
            let status = if result == "shown" {
                "shown"
            } else {
                "submitted"
            };
            let _ = rpc(
                &app,
                json!({"op":"record","action":"alert","status":status}),
            );
            return Ok(status.into());
        }
        let voice = matches!(
            action.as_str(),
            "listen" | "speak" | "devices" | "commands" | "wake" | "inputs"
        );
        if !voice
            && !matches!(
                action.as_str(),
                "calculator"
                    | "folder"
                    | "report"
                    | "archive"
                    | "inventory"
                    | "calendar"
                    | "github"
                    | "briefing"
                    | "mail_draft"
            )
        {
            return Err("Unsupported action".into());
        }
        if text.len() > 60000 || action == "speak" && text.len() > 4000 {
            return Err("Selection too long".into());
        }
        let data = get(&app)?;
        let opts = &data["work"]["options"];
        if opts["paused"] == true || opts[if voice { "speech" } else { "desktop" }] != true {
            return Err("Enable this feature in Settings and resume actions".into());
        }
        if BUSY.swap(true, Ordering::SeqCst) {
            return Err("Finish the active request first".into());
        }
        let result = run(
            &action,
            &text,
            match action.as_str() {
                "listen" | "commands" => 12,
                "wake" => 75,
                _ => 90,
            },
            Some(generation),
            if voice && !matches!(action.as_str(), "inputs" | "devices") {
                Some(mouth)
            } else {
                None
            },
        );
        BUSY.store(false, Ordering::SeqCst);
        let status = match &result {
            Ok(_)
                if matches!(
                    action.as_str(),
                    "report" | "archive" | "calendar" | "briefing" | "mail_draft"
                ) =>
            {
                "saved"
            }
            Ok(_) if voice => "submitted",
            Ok(_) => "requested",
            Err(e) if e == "Declined" => "declined",
            Err(_) => "failed",
        };
        let _ = rpc(
            &app,
            json!({"op":"record","action":if voice{"voice"}else{&action},"status":status}),
        );
        result
    })
    .await
    .map_err(|_| "Service unavailable")?
}
pub fn schedule(app: AppHandle) {
    thread::spawn(move || {
        let mut cycles = 0;
        loop {
            thread::sleep(Duration::from_secs(15));
            let _ = rpc(&app, json!({"op":"job_tick"}));
            if let Ok(data) = rpc(&app, json!({"op":"claim"})) {
                if let Some(key) = data["key"].as_str() {
                    let msg = if key.starts_with("job-") {
                        "Assignment update. Check Mission Control."
                    } else if data["focus"] == true {
                        "Focus session complete."
                    } else {
                        "Reminder due. Open MIORI to review."
                    };
                    let sent = run("alert", msg, 12, None, None);
                    let _ = rpc(
                        &app,
                        json!({"op":"reported","key":key,"status":match sent.as_deref(){Ok("shown")=>"shown",Ok(_)=>"submitted",Err(_)=>"failed"}}),
                    );
                }
            }
            if cycles % 40 == 0 {
                if let Ok(p) = get(&app) {
                    let opt = &p["work"]["options"];
                    if opt["daily"] == true && opt["paused"] == false {
                        let _ = rpc(
                            &app,
                            json!({"op":"radar","key":"daily","version":p["version"]}),
                        );
                    }
                }
            }
            cycles += 1;
        }
    });
}

pub fn cancel_active() {
    HALT.fetch_add(1, Ordering::SeqCst);
}

pub fn record_studio(app: &AppHandle, ok: bool) -> Result<Value, String> {
    rpc(
        app,
        json!({"op":"record","action":"studio","status":if ok{"stopped"}else{"failed"}}),
    )
}
