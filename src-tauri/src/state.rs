use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppState {
    pub current_path: String,
    pub current_text: String,
    pub new_path: String,
    pub new_text: String,
    pub diff_text: String,
    pub include_added: bool,
    pub include_changed: bool,
    pub include_removed: bool,
    pub view_mode: String,
    pub theme: String,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            current_path: String::new(),
            current_text: String::new(),
            new_path: String::new(),
            new_text: String::new(),
            diff_text: String::new(),
            include_added: true,
            include_changed: false,
            include_removed: false,
            view_mode: "inspector".to_string(),
            theme: "system".to_string(),
        }
    }
}

pub fn load_from_path(path: &PathBuf) -> AppState {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

pub fn save_to_path(path: &PathBuf, state: &AppState) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create state directory: {e}"))?;
    }
    let json = serde_json::to_string_pretty(state)
        .map_err(|e| format!("Failed to serialize state: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Failed to write state file: {e}"))
}
