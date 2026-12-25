use serde_json::{json, Value};
use std::os::windows::process::CommandExt;
use std::{
    io::{BufRead, BufReader, Write},
    path::Path,
    process::{Child, Command, Stdio},
    sync::{mpsc, Mutex},
    thread,
    time::Duration,
};
use uuid::Uuid;

pub type State = Mutex<Option<Core>>;
pub struct Core {
    child: Child,
    token: String,
    port: u16,
}

impl Drop for Core {
    fn drop(&mut self) {
        drop(self.child.stdin.take());
        for _ in 0..30 {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                return;
            }
            thread::sleep(Duration::from_millis(50));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn command() -> Result<Command, String> {
    let exe = std::env::current_exe().map_err(|_| "App path unavailable")?;
    let packaged = exe.with_file_name("miori-core.exe");
    if packaged.is_file() {
        return Ok(Command::new(packaged));
    }
    if !cfg!(debug_assertions) {
        return Err("Missing miori-core.exe".into());
    }
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../services/core");
    let mut cmd = Command::new(dir.join(".venv/Scripts/python.exe"));
    cmd.arg("-E").arg("-s").arg(dir.join("main.py"));
    Ok(cmd)
}

impl Core {
    fn start(path: &Path) -> Result<Self, String> {
        std::fs::create_dir_all(path).map_err(|_| "Storage unavailable")?;
        let child = command()?
            .creation_flags(0x08000000)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| "Could not launch local service")?;
        let mut core = Self {
            child,
            port: 0,
            token: format!("{}{}", Uuid::new_v4(), Uuid::new_v4()),
        };
        writeln!(
            core.child.stdin.as_mut().unwrap(),
            "{}",
            json!({"dir":path,"token":core.token})
        )
        .map_err(|_| "Startup failed")?;
        let stdout = core.child.stdout.take().unwrap();
        let (tx, rx) = mpsc::channel();
        thread::spawn(move || {
            let mut line = String::new();
            let _ = BufReader::new(stdout).read_line(&mut line);
            let _ = tx.send(line);
        });
        core.port = rx
            .recv_timeout(Duration::from_secs(65))
            .map_err(|_| "Service timed out")?
            .trim()
            .parse()
            .map_err(|_| "Local service failed to start")?;
        Ok(core)
    }
    fn request(&self, route: &str, data: Option<Value>) -> Result<Value, String> {
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .proxy(None)
            .max_redirects(0)
            .timeout_global(Some(Duration::from_secs(5)))
            .build()
            .into();
        let url = format!("http://127.0.0.1:{}/v1/{}", self.port, route);
        let auth = format!("Bearer {}", self.token);
        let response = match data {
            Some(body) => agent
                .put(&url)
                .header("Authorization", &auth)
                .send_json(body),
            None => agent.get(&url).header("Authorization", &auth).call(),
        };
        let mut response = response.map_err(|e| match e {
            ureq::Error::StatusCode(409) => "Another window made a change. Reload and try again.",
            ureq::Error::StatusCode(422) => "Request rejected. Check for conflicts, expired approval, dependencies or sensitive content.",
            _ => "Local service disconnected",
        })?;
        response
            .body_mut()
            .read_json()
            .map_err(|_| "Invalid local response".into())
    }
}

pub fn call(state: &State, path: &Path, route: &str, data: Option<Value>) -> Result<Value, String> {
    let mut lock = state.lock().map_err(|_| "Service unavailable")?;
    if lock
        .as_mut()
        .is_some_and(|c| !matches!(c.child.try_wait(), Ok(None)))
    {
        *lock = None
    }
    if lock.is_none() {
        *lock = Some(Core::start(path)?)
    }
    let result = lock.as_ref().unwrap().request(route, data);
    if matches!(&result,Err(s) if s=="Local service disconnected") {
        *lock = None
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restart() {
        let dir = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let state = State::default();
        assert_eq!(call(&state, &dir, "health", None).unwrap()["ok"], true);
        let mut profile = call(&state, &dir, "profile", None).unwrap();
        profile["settings"]["name"] = json!("Fixture");
        call(&state, &dir, "profile", Some(profile)).unwrap();
        state.lock().unwrap().take().unwrap().child.kill().unwrap();
        assert_eq!(
            call(&state, &dir, "profile", None).unwrap()["settings"]["name"],
            "Fixture"
        );
        drop(state);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
