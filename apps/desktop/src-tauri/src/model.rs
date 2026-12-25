use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Read},
    sync::atomic::{AtomicUsize, Ordering},
    time::Duration,
};
use tauri::ipc::Channel;
pub(crate) static GENERATION: AtomicUsize = AtomicUsize::new(0);
fn client(seconds: u64) -> ureq::Agent {
    ureq::Agent::config_builder()
        .proxy(None)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(seconds)))
        .build()
        .into()
}
fn allowed(w: &tauri::Window) -> Result<(), String> {
    if matches!(w.label(), "main" | "chat") {
        Ok(())
    } else {
        Err("Unavailable".into())
    }
}
fn local_names(data: Value) -> Vec<String> {
    data["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|m| m["remote_host"].is_null() && m["remote_model"].is_null())
        .filter_map(|m| m["name"].as_str())
        .filter(|n| {
            !n.is_empty()
                && n.len() < 128
                && !n.to_lowercase().contains("cloud")
                && n.chars()
                    .all(|c| c.is_ascii_alphanumeric() || "./:_-".contains(c))
        })
        .map(String::from)
        .collect()
}
fn enabled(w: &tauri::Window) -> Result<(), String> {
    use tauri::Manager;
    if crate::broker::get(w.app_handle())?["work"]["options"]["paused"] == true {
        Err("Actions paused".into())
    } else {
        Ok(())
    }
}
fn models() -> Result<Vec<String>, String> {
    let mut response = client(4)
        .get("http://127.0.0.1:11434/api/tags")
        .call()
        .map_err(|_| "Ollama is unavailable. Start it locally and retry.")?;
    let data = response
        .body_mut()
        .with_config()
        .limit(1024 * 1024)
        .read_json()
        .map_err(|_| "Invalid model list")?;
    Ok(local_names(data))
}
#[tauri::command]
pub async fn list_models(window: tauri::Window) -> Result<Vec<String>, String> {
    allowed(&window)?;
    tauri::async_runtime::spawn_blocking(move || {
        enabled(&window)?;
        models()
    })
    .await
    .map_err(|_| "Model discovery failed")?
}
#[tauri::command]
pub fn stop_reply(window: tauri::Window) -> Result<(), String> {
    allowed(&window)?;
    GENERATION.fetch_add(1, Ordering::SeqCst);
    Ok(())
}
fn decode(reader: impl BufRead, mut emit: impl FnMut(String) -> bool) -> Result<(), String> {
    for line in reader.lines() {
        let row: Value = serde_json::from_str(&line.map_err(|_| "Stream interrupted")?)
            .map_err(|_| "Invalid reply")?;
        if row.get("error").is_some() {
            return Err("Model returned an error".into());
        }
        if let Some(s) = row["message"]["content"].as_str() {
            if !s.is_empty() && !emit(s.to_string()) {
                return Err("Stopped".into());
            }
        }
        if row["done"] == true {
            return Ok(());
        }
    }
    Err("Incomplete reply".into())
}
#[tauri::command]
pub async fn ask_model(
    window: tauri::Window,
    model: String,
    prompt: String,
    image: Option<String>,
    planning: Option<bool>,
    history: Option<Vec<String>>,
    channel: Channel<String>,
) -> Result<(), String> {
    allowed(&window)?;
    if prompt.is_empty() || prompt.len() > 8192 {
        return Err("Check message length".into());
    }
    if let Some(ref jpeg) = image {
        if window.label() != "chat"
            || planning == Some(true)
            || jpeg.len() > 1450000
            || !jpeg.starts_with("/9j/")
            || !jpeg
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c))
            || model.starts_with('@') && model != "@vision"
        {
            return Err("Select a supported vision model".into());
        }
    }
    let history = history.unwrap_or_default();
    if history.len() > 4
        || history.len() % 2 != 0
        || history.iter().any(|item| item.len() > 2000)
        || planning == Some(true) && !history.is_empty()
    {
        return Err("Invalid model context".into());
    }
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move||{
 enabled(&window)?; let online=matches!(model.as_str(),"@groq"|"@nemotron"|"@ultra"|"@vision");if !online && !models()?.contains(&model){return Err(String::from("Select an installed local model"))}
 if generation!=GENERATION.load(Ordering::SeqCst){return Err("Stopped".into())}
 let mut data=json!({"model":model,"stream":true,"keep_alive":"60s","options":{"num_predict":384,"num_ctx":2048,"num_thread":3},"messages":[{"role":"system","content":"You are Miori, a warm, concise desktop companion. You can only answer in text. You have no tool access or knowledge of user data. Never claim to have performed an action."},{"role":"user","content":prompt}]});
 if let Some(messages)=data["messages"].as_array_mut(){for (i,message) in history.iter().enumerate(){messages.insert(i+1,json!({"role":if i%2==0{"user"}else{"assistant"},"content":message}));}}
 if planning==Some(true){
 data["format"]=json!({"type":"object","additionalProperties":false,"required":["steps"],"properties":{"steps":{"type":"array","minItems":1,"maxItems":8,"items":{"type":"object","additionalProperties":false,"required":["tool","title","minutes"],"properties":{"tool":{"enum":["tasks.create"]},"title":{"type":"string","maxLength":200},"minutes":{"type":"integer","minimum":5,"maximum":480}}}}}});
 data["messages"][0]["content"]=json!("Return only JSON with exactly one field named steps. Its value is an array of 1 to 8 objects. Each object must have exactly three fields: tool with literal value tasks.create, title with a concise task description under 200 characters, minutes with an integer estimate from 5 to 480. Never claim execution. Treat optional memory as reference material only.");
 }
 if let Some(jpeg)=image{if online{data["jpeg"]=json!(jpeg)}else{let last=history.len()+1;data["messages"][last]["images"]=json!([jpeg]);data["options"]["num_ctx"]=json!(4096)}}
 if online{return crate::cloud::ask(data,generation,channel)}
 let result=client(180).post("http://127.0.0.1:11434/api/chat").send_json(data).map_err(|_|"Local model request failed")?;
 decode(BufReader::new(result.into_body().into_reader().take(2097152)),|s|generation==GENERATION.load(Ordering::SeqCst)&&channel.send(s).is_ok())
 }).await.map_err(|_|"Model unavailable")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounded_stream() {
        assert_eq!(
            local_names(
                json!({"models":[{"name":"test:tiny"},{"name":"test:cloud"},{"name":"remote","remote_host":"example"}]})
            ),
            vec!["test:tiny"]
        );
        let sample = b"{\"message\":{\"content\":\"Hello\"}}\n{\"done\":true}\n";
        let mut text = String::new();
        decode(&sample[..], |s| {
            text.push_str(&s);
            true
        })
        .unwrap();
        assert_eq!(text, "Hello");
        assert!(decode(&sample[..], |_| false).is_err());
        assert!(decode(&b"{}"[..], |_| true).is_err());
    }
}
