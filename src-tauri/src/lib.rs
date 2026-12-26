mod diff;
mod state;

use diff::{compute_diff, DiffOptions, DiffResult};
use state::{load_from_path, save_to_path, AppState};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

fn session_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(dir.join("session.json"))
}

#[tauri::command]
fn generate_diff(
    current: String,
    new_props: String,
    options: DiffOptions,
) -> Result<DiffResult, String> {
    compute_diff(&current, &new_props, options)
}

#[tauri::command]
fn read_properties_file(path: String) -> Result<String, String> {
    let bytes = fs::read(&path).map_err(|e| format!("Failed to read '{path}': {e}"))?;
    match String::from_utf8(bytes) {
        Ok(text) => Ok(text),
        Err(err) => {
            // Fall back to ISO-8859-1 (legacy Java 8 .properties encoding)
            Ok(err.into_bytes().into_iter().map(char::from).collect())
        }
    }
}

#[tauri::command]
fn save_properties_file(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content).map_err(|e| format!("Failed to save '{path}': {e}"))
}

#[tauri::command]
fn load_session(app: tauri::AppHandle) -> AppState {
    session_file_path(&app)
        .map(|p| load_from_path(&p))
        .unwrap_or_default()
}

#[tauri::command]
fn save_session(app: tauri::AppHandle, state: AppState) -> Result<(), String> {
    let path = session_file_path(&app)?;
    save_to_path(&path, &state)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            generate_diff,
            read_properties_file,
            save_properties_file,
            load_session,
            save_session,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
