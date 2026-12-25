use super::model::GENERATION;
use std::{
    io::{BufRead, BufReader, Write},
    process::{Command, Stdio},
    sync::atomic::Ordering,
    time::{Duration, Instant},
};
pub fn ask(
    data: serde_json::Value,
    generation: usize,
    channel: tauri::ipc::Channel<String>,
) -> Result<(), String> {
    let mut command = Command::new(
        std::env::current_exe()
            .map_err(|_| "Missing path")?
            .with_file_name("miori-native.exe"),
    );
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let mut child = command
        .args(["cloud", &std::process::id().to_string()])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "Cloud helper unavailable")?;
    let start = Instant::now();
    let stream = child.stdout.take().unwrap();
    let reader = std::thread::spawn(move || {
        for line in BufReader::new(stream).lines() {
            let token: String = serde_json::from_str(&line.ok()?).ok()?;
            if generation != GENERATION.load(Ordering::SeqCst) {
                return None;
            }
            channel.send(token).ok()?;
        }
        Some(())
    });
    let sent = child
        .stdin
        .take()
        .unwrap()
        .write_all(data.to_string().as_bytes())
        .is_ok();
    loop {
        if !sent
            || generation != GENERATION.load(Ordering::SeqCst)
            || start.elapsed().as_secs() > 210
        {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Stopped or timed out".into());
        }
        if let Some(exit) = child.try_wait().map_err(|_| "Cloud helper error")? {
            let valid = matches!(reader.join(), Ok(Some(())));
            return match exit.code() {
                Some(0) if valid => Ok(()),
                Some(10) => Err("Online request cancelled".into()),
                Some(11) => Err("Check your API key and model access".into()),
                Some(12) => Err("Provider quota or rate limit reached".into()),
                Some(13) => Err("Provider rejected this request. Check model availability.".into()),
                Some(14) => Err("Incomplete online response".into()),
                _ => Err("Online service unavailable".into()),
            };
        }
        std::thread::sleep(Duration::from_millis(60));
    }
}
