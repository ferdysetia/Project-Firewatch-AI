use std::fs::{self, OpenOptions};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::OnceLock;
use std::time::Duration;

use laravel::auth::Authenticated;
use laravel::prelude::*;
use serde_json::json;

use super::fire_detections::{detector_base_url, probe_detector_health};
use crate::models::{User, UserPolicy};

static START_LOCK: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();

fn parse_local_detector_target(base_url: &str) -> Option<(String, u16)> {
    let trimmed = base_url.trim().trim_end_matches('/');
    let without_scheme = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("https://"))
        .unwrap_or(trimmed);
    let host_port = without_scheme.split('/').next()?;
    let (host, port) = match host_port.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().ok()?),
        None => (host_port, 8001),
    };

    if matches!(host, "127.0.0.1" | "localhost") {
        Some((host.to_string(), port))
    } else {
        None
    }
}

fn python_candidates() -> Vec<(String, Vec<&'static str>)> {
    let mut candidates = Vec::new();

    if let Ok(custom) = std::env::var("YOLO_PYTHON_BIN") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            candidates.push((trimmed.to_string(), vec!["-m", "uvicorn"]));
        }
    }

    #[cfg(windows)]
    let venv_paths = [".venv/Scripts/python.exe", "venv/Scripts/python.exe"];
    #[cfg(not(windows))]
    let venv_paths = [".venv/bin/python", "venv/bin/python"];

    for rel in venv_paths {
        if Path::new(rel).exists() {
            candidates.push((rel.to_string(), vec!["-m", "uvicorn"]));
        }
    }

    candidates.push(("python".to_string(), vec!["-m", "uvicorn"]));

    #[cfg(windows)]
    candidates.push(("py".to_string(), vec!["-3", "-m", "uvicorn"]));
    #[cfg(not(windows))]
    candidates.push(("python3".to_string(), vec!["-m", "uvicorn"]));

    candidates
}

fn open_detector_log() -> Option<(Stdio, Stdio, PathBuf)> {
    let log_dir = Path::new("storage/logs");
    fs::create_dir_all(log_dir).ok()?;
    let log_path = log_dir.join("yolo-detector.log");
    let stdout_file = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(&log_path)
        .ok()?;
    let stderr_file = stdout_file.try_clone().ok()?;
    Some((Stdio::from(stdout_file), Stdio::from(stderr_file), log_path))
}

fn read_log_tail(log_path: Option<&Path>) -> Option<String> {
    let path = log_path?;
    let content = fs::read_to_string(path).ok()?;
    let lines: Vec<&str> = content.lines().filter(|l| !l.trim().is_empty()).collect();
    if lines.is_empty() {
        return None;
    }
    let start = lines.len().saturating_sub(4);
    Some(lines[start..].join(" | "))
}

fn spawn_detector_process(host: &str, port: u16) -> Result<(Child, Option<PathBuf>), String> {
    let port_str = port.to_string();
    let mut last_error = String::from("Interpreter Python tidak ditemukan di sistem.");

    for (bin, prefix_args) in python_candidates() {
        let mut cmd = Command::new(&bin);
        cmd.args(&prefix_args)
            .args(["detector.main:app", "--host", host, "--port", &port_str])
            .env("PYTHONUNBUFFERED", "1")
            .stdin(Stdio::null());

        let log_path = if let Some((out, err, path)) = open_detector_log() {
            cmd.stdout(out).stderr(err);
            Some(path)
        } else {
            cmd.stdout(Stdio::null()).stderr(Stdio::null());
            None
        };

        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW);
        }

        match cmd.spawn() {
            Ok(child) => return Ok((child, log_path)),
            Err(err) if err.kind() == ErrorKind::NotFound => {
                last_error = format!("Perintah `{bin}` tidak ditemukan.");
            }
            Err(err) => {
                last_error = format!("Gagal menjalankan `{bin}`: {err}");
            }
        }
    }

    Err(last_error)
}

pub async fn store(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<serde_json::Value>> {
    user.authorize(UserPolicy::permit, "control_yolo_service").await?;

    let base_url = detector_base_url();

    if let Some(payload) = probe_detector_health(&base_url).await {
        return Ok(Json(json!({
            "online": true,
            "already_running": true,
            "model": payload["model"],
            "classes": payload["classes"],
            "message": "YOLO Service sudah aktif dan siap digunakan.",
        })));
    }

    let _guard = START_LOCK.get_or_init(|| tokio::sync::Mutex::new(())).lock().await;

    if let Some(payload) = probe_detector_health(&base_url).await {
        return Ok(Json(json!({
            "online": true,
            "already_running": true,
            "model": payload["model"],
            "classes": payload["classes"],
            "message": "YOLO Service sudah aktif dan siap digunakan.",
        })));
    }

    let Some((host, port)) = parse_local_detector_target(&base_url) else {
        return Ok(Json(json!({
            "online": false,
            "message": "YOLO_DETECTOR_URL mengarah ke host eksternal; nyalakan service langsung di server tujuan.",
        })));
    };

    if !Path::new("detector/main.py").exists() {
        return Ok(Json(json!({
            "online": false,
            "message": "File detector/main.py tidak ditemukan di direktori project.",
        })));
    }

    let (mut child, log_path) = match spawn_detector_process(&host, port) {
        Ok(spawned) => spawned,
        Err(err) => {
            return Ok(Json(json!({
                "online": false,
                "message": err,
            })));
        }
    };

    for _ in 0..24 {
        tokio::time::sleep(Duration::from_millis(500)).await;

        if let Some(payload) = probe_detector_health(&base_url).await {
            return Ok(Json(json!({
                "online": true,
                "started": true,
                "model": payload["model"],
                "classes": payload["classes"],
                "message": format!("YOLO Service berhasil dinyalakan di port {port}."),
            })));
        }

        match child.try_wait() {
            Ok(Some(status)) => {
                let detail = read_log_tail(log_path.as_deref())
                    .map(|tail| format!(" Detail: {tail}"))
                    .unwrap_or_default();
                return Ok(Json(json!({
                    "online": false,
                    "message": format!("YOLO Service berhenti saat startup ({status}).{detail}"),
                })));
            }
            Ok(None) => {}
            Err(_) => {}
        }
    }

    Ok(Json(json!({
        "online": false,
        "starting": true,
        "message": format!("YOLO Service sedang memuat model di port {port}, status akan otomatis diperbarui."),
    })))
}
