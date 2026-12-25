use tauri::Manager;
fn advance(x: i32, min: i32, max: i32, step: i32, dir: i32) -> (i32, i32) {
    let next = (x + dir.signum() * step).clamp(min, max.max(min));
    (
        next,
        if next <= min {
            1
        } else if next >= max {
            -1
        } else {
            dir.signum()
        },
    )
}
#[tauri::command]
pub fn pet_step(window: tauri::Window, direction: i32) -> Result<i32, String> {
    if window.label() != "avatar" || !window.is_visible().unwrap_or(false) {
        return Err("Hidden".into());
    }
    if window.app_handle().get_webview_window("chat").is_some() {
        return Err("Chat open".into());
    }
    let m = window
        .current_monitor()
        .ok()
        .flatten()
        .ok_or("No monitor")?;
    let area = m.work_area();
    let p = window.outer_position().map_err(|_| "No position")?;
    let size = window.outer_size().map_err(|_| "No size")?;
    let step = (3. * m.scale_factor()).round() as i32;
    let (x, dir) = advance(
        p.x,
        area.position.x,
        area.position.x + area.size.width as i32 - size.width as i32,
        step,
        direction,
    );
    let floor =
        (area.position.y + area.size.height as i32 - size.height as i32).max(area.position.y);
    let y = (p.y + step * 3).clamp(area.position.y, floor);
    window
        .set_position(tauri::PhysicalPosition::new(x, y))
        .map_err(|_| "Cannot move")?;
    Ok(dir)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounces_on_negative_origin() {
        assert_eq!(advance(-1919, -1920, -220, 4, -1), (-1920, 1));
        assert_eq!(advance(-223, -1920, -220, 4, 1), (-220, -1));
        assert_eq!(advance(40, 0, -10, 4, 1), (0, 1));
    }
}
