#![windows_subsystem = "windows"]
mod broker;
mod cloud;
mod core;
mod model;
mod pet;
mod quick;
mod studio;
fn ensure(app: &AppHandle, label: &str) -> Option<tauri::WebviewWindow> {
    if let Some(w) = app.get_webview_window(label) {
        return Some(w);
    }
    let cfg = app.config().app.windows.iter().find(|c| c.label == label)?;
    tauri::WebviewWindowBuilder::from_config(app, cfg)
        .ok()?
        .build()
        .ok()
}
use serde_json::Value;
use tauri::{menu::MenuBuilder, tray::TrayIconBuilder, AppHandle, LogicalSize, Manager};

fn show(app: &AppHandle, label: &str) {
    if let Some(w) = ensure(app, label) {
        if label == "chat" && !w.is_visible().unwrap_or(false) {
            quick::arrange(app, 58);
        }
        let _ = w.unminimize();
        let _ = w.show();
        if label != "avatar" {
            let _ = w.set_focus();
        }
    }
}

#[tauri::command]
async fn profile(
    app: AppHandle,
    window: tauri::Window,
    data: Option<Value>,
    health: bool,
) -> Result<Value, String> {
    if !matches!(window.label(), "main" | "chat") {
        return Err("Access denied".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let path = app
            .path()
            .app_local_data_dir()
            .map_err(|_| "Storage unavailable")?;
        let result = core::call(
            &app.state::<core::State>(),
            &path,
            if health { "health" } else { "profile" },
            data,
        )?;
        if window.label() == "main" && !health {
            let s = &result["settings"];
            if result["work"]["options"]["paused"] == true {
                studio::stop();
                broker::cancel_active();
            }
            let avatar = if s["visible"] == true {
                ensure(&app, "avatar")
            } else {
                app.get_webview_window("avatar")
            };
            let Some(avatar) = avatar else {
                return Ok(result);
            };
            let size = s["size"].as_u64().unwrap_or(320) as f64;
            let _ = avatar.set_size(LogicalSize::new(size * 0.62, size));
            let _ = avatar.set_always_on_top(s["pinned"].as_bool().unwrap_or(false));
            if s["visible"] == true {
                let _ = avatar.show();
            } else {
                let _ = avatar.hide();
            }
        }
        Ok(result)
    })
    .await
    .map_err(|_| "Service unavailable")?
}

#[tauri::command]
async fn open_panel(app: AppHandle, chat: bool) {
    if chat {
        if let Some(w) = app.get_webview_window("chat") {
            if w.is_visible().unwrap_or(false) {
                let _ = w.close();
                return;
            }
        }
    }
    show(&app, if chat { "chat" } else { "main" })
}

fn placement(app: &AppHandle) -> Option<std::path::PathBuf> {
    Some(app.path().app_local_data_dir().ok()?.join("placement.json"))
}
fn restore_position(app: &AppHandle) {
    let Some(window) = app.get_webview_window("avatar") else {
        return;
    };
    if let Some([x, y]) = placement(app)
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|v| serde_json::from_slice::<[i32; 2]>(&v).ok())
    {
        if window
            .available_monitors()
            .unwrap_or_default()
            .iter()
            .any(|m| {
                let p = m.position();
                let s = m.size();
                x >= p.x
                    && y >= p.y
                    && x.saturating_add(80) < p.x + s.width as i32
                    && y.saturating_add(80) < p.y + s.height as i32
            })
        {
            let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
            return;
        }
    }
    let _ = window.center();
}
fn main() {
    let mut context = tauri::generate_context!();
    if std::env::args().any(|a| a == "--test-profile") {
        context.config_mut().identifier =
            format!("local.miori.test{}", uuid::Uuid::new_v4().simple());
    }
    let app = tauri::Builder::default()
        .on_page_load(|webview, _| {
            if webview.label() == "avatar" {
                restore_position(webview.app_handle());
            }
        })
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show(app, "main")
        }))
        .manage(core::State::default())
        .invoke_handler(tauri::generate_handler![
            profile,
            open_panel,
            model::list_models,
            model::ask_model,
            pet::pet_step,
            quick::quick_height,
            quick::dismiss_quick,
            model::stop_reply,
            broker::device,
            broker::silence,
            studio::pose,
            studio::studio,
            broker::workspace
        ])
        .on_window_event(|w, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if w.label() == "chat" {
                    return;
                }
                api.prevent_close();
                let _ = w.hide();
                if w.label() == "main" {
                    studio::stop();
                    broker::cancel_active();
                }
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let _ = broker::get(&handle);
            });
            broker::schedule(app.handle().clone());
            let menu = MenuBuilder::new(app)
                .text("main", "Open MIORI")
                .text("chat", "Chat")
                .text("restore", "Center companion")
                .separator()
                .text("quit", "Quit MIORI")
                .build()?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("MIORI")
                .menu(&menu)
                .on_menu_event(|app, e| match e.id().as_ref() {
                    "quit" => app.exit(0),
                    "restore" => {
                        if let Some(w) = app.get_webview_window("avatar") {
                            let _ = w.center();
                        }
                        show(app, "main");
                    }
                    "chat" => show(app, "chat"),
                    _ => show(app, "main"),
                })
                .build(app)?;
            Ok(())
        })
        .build(context)
        .expect("MIORI initialization failed");
    app.run(|app, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            broker::cancel_active();
            studio::stop();
            if let Some(w) = app.get_webview_window("avatar") {
                if let (Ok(pos), Some(file)) = (w.outer_position(), placement(app)) {
                    let _ = std::fs::write(file, format!("[{},{}]", pos.x, pos.y));
                }
            }
            app.state::<core::State>().lock().unwrap().take();
        }
    });
}
