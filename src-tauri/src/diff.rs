use java_properties::{PropertiesIter, PropertiesWriter};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::Cursor;

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffOptions {
    #[serde(default = "default_true")]
    pub include_added: bool,
    #[serde(default)]
    pub include_changed: bool,
    #[serde(default)]
    pub include_removed: bool,
}

fn default_true() -> bool {
    true
}

impl Default for DiffOptions {
    fn default() -> Self {
        Self {
            include_added: true,
            include_changed: false,
            include_removed: false,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DiffStatus {
    Added,
    Changed,
    Removed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiffEntry {
    pub key: String,
    pub old_value: Option<String>,
    pub new_value: Option<String>,
    pub status: DiffStatus,
    pub formatted_line: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiffCounts {
    pub current_total: usize,
    pub new_total: usize,
    pub added: usize,
    pub changed: usize,
    pub removed: usize,
    pub output_total: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiffResult {
    pub output: String,
    pub entries: Vec<DiffEntry>,
    pub counts: DiffCounts,
}

pub fn parse_properties(input: &str) -> Result<BTreeMap<String, String>, String> {
    let mut map = BTreeMap::new();
    PropertiesIter::new_with_encoding(Cursor::new(input.as_bytes()), encoding_rs::UTF_8)
        .read_into(|k, v| {
            map.insert(k, v);
        })
        .map_err(|e| format!("Invalid .properties syntax: {e}"))?;
    Ok(map)
}

fn format_entry(key: &str, value: &str) -> Result<String, String> {
    let mut buf = Vec::new();
    {
        let mut writer = PropertiesWriter::new_with_encoding(&mut buf, encoding_rs::UTF_8);
        writer
            .write(key, value)
            .map_err(|e| format!("Failed to format property '{key}': {e}"))?;
        writer
            .flush()
            .map_err(|e| format!("Failed to flush property '{key}': {e}"))?;
    }
    let line = String::from_utf8(buf)
        .map_err(|e| format!("Invalid UTF-8 formatting property '{key}': {e}"))?;
    Ok(line.trim_end_matches(&['\r', '\n'][..]).to_string())
}

pub fn compute_diff(
    current_input: &str,
    new_input: &str,
    options: DiffOptions,
) -> Result<DiffResult, String> {
    let current = parse_properties(current_input)?;
    let new = parse_properties(new_input)?;

    let mut added: Vec<(&String, &String)> = Vec::new();
    let mut changed: Vec<(&String, &String, &String)> = Vec::new();
    let mut removed: Vec<(&String, &String)> = Vec::new();

    for (key, new_val) in &new {
        match current.get(key) {
            None => added.push((key, new_val)),
            Some(old_val) if old_val != new_val => changed.push((key, old_val, new_val)),
            Some(_) => {}
        }
    }

    for (key, old_val) in &current {
        if !new.contains_key(key) {
            removed.push((key, old_val));
        }
    }

    let enabled_sections = [
        options.include_added && !added.is_empty(),
        options.include_changed && !changed.is_empty(),
        options.include_removed && !removed.is_empty(),
    ]
    .into_iter()
    .filter(|&flag| flag)
    .count();

    let show_headers = enabled_sections > 1 || (options.include_removed && !removed.is_empty());

    let mut blocks: Vec<String> = Vec::new();
    let mut entries: Vec<DiffEntry> = Vec::new();

    if options.include_added && !added.is_empty() {
        let mut lines = Vec::new();
        if show_headers {
            lines.push("# Added properties".to_string());
        }
        for (k, new_val) in &added {
            let formatted = format_entry(k, new_val)?;
            lines.push(formatted.clone());
            entries.push(DiffEntry {
                key: (*k).clone(),
                old_value: None,
                new_value: Some((*new_val).clone()),
                status: DiffStatus::Added,
                formatted_line: formatted,
            });
        }
        blocks.push(lines.join("\n"));
    }

    if options.include_changed && !changed.is_empty() {
        let mut lines = Vec::new();
        if show_headers {
            lines.push("# Changed properties".to_string());
        }
        for (k, old_val, new_val) in &changed {
            let formatted = format_entry(k, new_val)?;
            lines.push(formatted.clone());
            entries.push(DiffEntry {
                key: (*k).clone(),
                old_value: Some((*old_val).clone()),
                new_value: Some((*new_val).clone()),
                status: DiffStatus::Changed,
                formatted_line: formatted,
            });
        }
        blocks.push(lines.join("\n"));
    }

    if options.include_removed && !removed.is_empty() {
        let mut lines = Vec::new();
        if show_headers {
            lines.push("# Removed properties".to_string());
        }
        for (k, old_val) in &removed {
            let formatted = format!("# {}", format_entry(k, old_val)?);
            lines.push(formatted.clone());
            entries.push(DiffEntry {
                key: (*k).clone(),
                old_value: Some((*old_val).clone()),
                new_value: None,
                status: DiffStatus::Removed,
                formatted_line: formatted,
            });
        }
        blocks.push(lines.join("\n"));
    }

    entries.sort_by(|a, b| a.key.cmp(&b.key));
    let output_total = entries.len();

    let output = if blocks.is_empty() {
        String::new()
    } else {
        format!("{}\n", blocks.join("\n\n"))
    };

    Ok(DiffResult {
        output,
        entries,
        counts: DiffCounts {
            current_total: current.len(),
            new_total: new.len(),
            added: added.len(),
            changed: changed.len(),
            removed: removed.len(),
            output_total,
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{load_from_path, save_to_path, AppState};
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn default_diff_includes_only_added_keys() {
        let current = "server.port=8080\ndb.pool.max=10\nlegacy.flag=true\n";
        let new = "server.port=8080\ndb.pool.max=20\ncache.enabled=true\nmetrics.interval=60s\n";

        let res = compute_diff(current, new, DiffOptions::default()).unwrap();

        assert_eq!(res.output, "cache.enabled=true\nmetrics.interval=60s\n");
        assert_eq!(res.counts.current_total, 3);
        assert_eq!(res.counts.new_total, 4);
        assert_eq!(res.counts.added, 2);
        assert_eq!(res.counts.changed, 1);
        assert_eq!(res.counts.removed, 1);
        assert_eq!(res.counts.output_total, 2);
        assert_eq!(res.entries.len(), 2);
        assert_eq!(res.entries[0].key, "cache.enabled");
        assert_eq!(res.entries[1].key, "metrics.interval");
    }

    #[test]
    fn includes_changed_and_removed_when_enabled() {
        let current = "a=1\nb=old\nremoved.key=gone\n";
        let new = "a=1\nb=new\nadded.key=fresh\n";

        let res = compute_diff(
            current,
            new,
            DiffOptions {
                include_added: true,
                include_changed: true,
                include_removed: true,
            },
        )
        .unwrap();

        assert_eq!(
            res.output,
            "# Added properties\nadded.key=fresh\n\n# Changed properties\nb=new\n\n# Removed properties\n# removed.key=gone\n"
        );
        assert_eq!(res.counts.output_total, 3);
        assert_eq!(res.entries.len(), 3);
    }

    #[test]
    fn parses_java_properties_syntax_and_escapes() {
        let current = r#"
# hash comment
! bang comment
colon.key : value
space.key value
multiline = hello \
    world
"#;
        let new = r#"
colon.key=value
space.key=value
multiline=hello world
unicode.key=caf\u00e9
escaped.key=http://localhost:8080/api
"#;

        let res = compute_diff(current, new, DiffOptions::default()).unwrap();

        assert_eq!(res.counts.added, 2);
        assert_eq!(res.counts.changed, 0);
        assert_eq!(res.counts.removed, 0);
        assert!(res.output.contains("escaped.key=http\\://localhost\\:8080/api"));
        assert!(res.output.contains("unicode.key=café"));
    }

    #[test]
    fn utf8_and_unicode_escapes_work_interchangeably() {
        let current = "same.city=M\\u00fcnchen\nchanged.greeting=Bonjour\nremoved.note=日本語\n";
        let new = "same.city=München\nchanged.greeting=Привет, мир!\nadded.currency=€\n";

        let res = compute_diff(
            current,
            new,
            DiffOptions {
                include_added: true,
                include_changed: true,
                include_removed: true,
            },
        )
        .unwrap();

        assert_eq!(res.counts.added, 1);
        assert_eq!(res.counts.changed, 1);
        assert_eq!(res.counts.removed, 1);
        assert_eq!(res.counts.output_total, 3);
        assert_eq!(
            res.entries,
            vec![
                DiffEntry {
                    key: "added.currency".to_string(),
                    old_value: None,
                    new_value: Some("€".to_string()),
                    status: DiffStatus::Added,
                    formatted_line: "added.currency=€".to_string(),
                },
                DiffEntry {
                    key: "changed.greeting".to_string(),
                    old_value: Some("Bonjour".to_string()),
                    new_value: Some("Привет, мир!".to_string()),
                    status: DiffStatus::Changed,
                    formatted_line: "changed.greeting=Привет,\\ мир\\!".to_string(),
                },
                DiffEntry {
                    key: "removed.note".to_string(),
                    old_value: Some("日本語".to_string()),
                    new_value: None,
                    status: DiffStatus::Removed,
                    formatted_line: "# removed.note=日本語".to_string(),
                },
            ]
        );

        let reparsed = parse_properties(&res.output).unwrap();
        assert_eq!(reparsed.get("added.currency").map(String::as_str), Some("€"));
        assert_eq!(
            reparsed.get("changed.greeting").map(String::as_str),
            Some("Привет, мир!")
        );
    }

    #[test]
    fn structured_entries_respect_toggles_and_sort_alphabetically() {
        let current = "alpha.removed=old_a\ncharlie.changed=v1\necho.same=ok\n";
        let new = "bravo.added=new_b\ncharlie.changed=v2\ndelta.added=new_d\necho.same=ok\n";

        // All enabled: entries must be sorted strictly by key across statuses
        let all = compute_diff(
            current,
            new,
            DiffOptions {
                include_added: true,
                include_changed: true,
                include_removed: true,
            },
        )
        .unwrap();
        let keys: Vec<&str> = all.entries.iter().map(|e| e.key.as_str()).collect();
        assert_eq!(
            keys,
            vec!["alpha.removed", "bravo.added", "charlie.changed", "delta.added"]
        );
        assert_eq!(all.counts.output_total, all.entries.len());

        // Verify camelCase serialization contract for frontend
        let json = serde_json::to_value(&all.entries[0]).unwrap();
        assert_eq!(json["key"], "alpha.removed");
        assert_eq!(json["oldValue"], "old_a");
        assert!(json["newValue"].is_null());
        assert_eq!(json["status"], "removed");
        assert_eq!(json["formattedLine"], "# alpha.removed=old_a");

        // Changed only
        let changed_only = compute_diff(
            current,
            new,
            DiffOptions {
                include_added: false,
                include_changed: true,
                include_removed: false,
            },
        )
        .unwrap();
        assert_eq!(changed_only.entries.len(), 1);
        assert_eq!(changed_only.counts.output_total, 1);
        assert_eq!(changed_only.entries[0].status, DiffStatus::Changed);
        assert_eq!(changed_only.entries[0].old_value.as_deref(), Some("v1"));
        assert_eq!(changed_only.entries[0].new_value.as_deref(), Some("v2"));
        assert_eq!(changed_only.entries[0].formatted_line, "charlie.changed=v2");

        // Removed only
        let removed_only = compute_diff(
            current,
            new,
            DiffOptions {
                include_added: false,
                include_changed: false,
                include_removed: true,
            },
        )
        .unwrap();
        assert_eq!(removed_only.entries.len(), 1);
        assert_eq!(removed_only.counts.output_total, 1);
        assert_eq!(removed_only.entries[0].status, DiffStatus::Removed);
        assert_eq!(removed_only.entries[0].formatted_line, "# alpha.removed=old_a");

        // All disabled
        let none = compute_diff(
            current,
            new,
            DiffOptions {
                include_added: false,
                include_changed: false,
                include_removed: false,
            },
        )
        .unwrap();
        assert!(none.entries.is_empty());
        assert_eq!(none.counts.output_total, 0);
        assert_eq!(none.output, "");
    }

    #[test]
    fn app_state_round_trips_and_defaults_missing_fields() {
        let default_state = AppState::default();
        assert_eq!(default_state.view_mode, "inspector");
        assert_eq!(default_state.theme, "system");
        assert!(default_state.include_added);
        assert!(!default_state.include_changed);
        assert!(!default_state.include_removed);

        // Legacy session JSON missing viewMode, theme, and includeAdded uses AppState::default()
        let legacy: AppState = serde_json::from_str(r#"{"currentText":"a=1"}"#).unwrap();
        assert_eq!(legacy.current_text, "a=1");
        assert!(legacy.include_added);
        assert_eq!(legacy.view_mode, "inspector");
        assert_eq!(legacy.theme, "system");

        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let temp_dir = std::env::temp_dir().join(format!("props-diff-state-test-{nanos}"));
        let state_path = temp_dir.join("session.json");

        let saved = AppState {
            current_path: "/tmp/v1.properties".to_string(),
            current_text: "a=1\n".to_string(),
            new_path: "/tmp/v2.properties".to_string(),
            new_text: "a=2\nb=3\n".to_string(),
            diff_text: "b=3\n".to_string(),
            include_added: true,
            include_changed: true,
            include_removed: false,
            view_mode: "raw".to_string(),
            theme: "dark".to_string(),
        };

        save_to_path(&state_path, &saved).unwrap();
        let raw_json = std::fs::read_to_string(&state_path).unwrap();
        assert!(raw_json.contains("\"viewMode\": \"raw\""));
        assert!(raw_json.contains("\"theme\": \"dark\""));

        let loaded = load_from_path(&state_path);
        assert_eq!(loaded, saved);

        let _ = std::fs::remove_dir_all(&temp_dir);
    }

    #[test]
    fn empty_diff_returns_empty_string() {
        let res = compute_diff("a=1\n", "a=1\n", DiffOptions::default()).unwrap();
        assert_eq!(res.output, "");
        assert!(res.entries.is_empty());
        assert_eq!(res.counts.output_total, 0);
    }

    #[test]
    fn invalid_unicode_escape_returns_error() {
        let res = compute_diff("", "bad=\\uZZZZ", DiffOptions::default());
        assert!(res.is_err());
    }
}
