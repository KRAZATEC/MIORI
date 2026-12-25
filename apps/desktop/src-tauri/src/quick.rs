use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition};
fn anchor(min: i32, span: i32, length: i32, start: i32, size: i32, horizontal: bool) -> i32 {
    let max = (min + span - length).max(min);
    let proposed = if horizontal {
        if start + size + length <= min + span {
            start + size
        } else {
            start - length
        }
    } else {
        start + size - length
    };
    proposed.clamp(min, max)
}
pub fn arrange(app: &AppHandle, h: u32) {
    let Some(w) = app.get_webview_window("chat") else {
        return;
    };
    let height = h.clamp(58, 280);
    let _ = w.set_size(LogicalSize::new(368, height));
    if let Some(pet) = app
        .get_webview_window("avatar")
        .filter(|p| p.is_visible().unwrap_or(false))
    {
        if let (Ok(pos), Ok(size), Ok(Some(m))) = (
            pet.outer_position(),
            pet.outer_size(),
            pet.current_monitor(),
        ) {
            let a = m.work_area();
            let scale = m.scale_factor();
            let x = anchor(
                a.position.x,
                a.size.width as i32,
                (368. * scale).ceil() as i32,
                pos.x,
                size.width as i32,
                true,
            );
            let y = anchor(
                a.position.y,
                a.size.height as i32,
                (height as f64 * scale).ceil() as i32,
                pos.y,
                size.height as i32,
                false,
            );
            let _ = w.set_position(PhysicalPosition::new(x, y));
            return;
        }
    }
    let _ = w.center();
}
#[tauri::command]
pub fn quick_height(app: AppHandle, window: tauri::Window, height: u32) {
    if window.label() == "chat" {
        arrange(&app, height)
    }
}
#[tauri::command]
pub async fn dismiss_quick(window: tauri::Window) {
    if window.label() == "chat" {
        let _ = window.close();
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stays_in_work_area() {
        assert_eq!(anchor(0, 1920, 368, 1700, 200, true), 1332);
        assert_eq!(anchor(-1920, 1920, 368, -1820, 180, true), -1640);
        assert_eq!(anchor(0, 1000, 222, 700, 300, false), 778);
        assert_eq!(anchor(0, 1000, 254, 12, 200, false), 0);
        assert_eq!(anchor(0, 300, 368, 12, 200, true), 0);
    }
}
