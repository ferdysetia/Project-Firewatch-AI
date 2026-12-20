use laravel::http::client::{self, Attachment};
use laravel::storage;
use laravel::time::ToSpan;
use serde_json::json;

use crate::actions::fire_alerts::format_alert_notification_message;
use crate::models::{FireAlert, NotificationSetting};
use crate::support::{env_non_empty, trim_opt};

pub const DEFAULT_FONNTE_URL: &str = "https://api.fonnte.com/send";

#[derive(Clone, Debug)]
pub struct WhatsAppCredentials {
    pub provider: String,
    pub api_url: String,
    pub api_token: String,
    pub target: String,
    pub session: String,
    pub notify_on_escalation: bool,
}

pub fn normalize_provider(raw: Option<&str>) -> String {
    match raw.map(str::trim).unwrap_or("fonnte").to_ascii_lowercase().as_str() {
        "waha" => "waha".to_string(),
        "webhook" => "webhook".to_string(),
        _ => "fonnte".to_string(),
    }
}

pub fn resolve_api_url(provider: &str, custom_url: Option<String>) -> String {
    if let Some(url) = trim_opt(custom_url) {
        return url;
    }
    if provider == "fonnte" {
        DEFAULT_FONNTE_URL.to_string()
    } else {
        String::new()
    }
}

pub fn resolve_credentials_from(setting: Option<&NotificationSetting>) -> Option<WhatsAppCredentials> {
    if let Some(setting) = setting
        && !setting.whatsapp_enabled
    {
        return None;
    }

    let env_provider = env_non_empty("WHATSAPP_PROVIDER");
    let provider = normalize_provider(
        setting
            .map(|s| s.whatsapp_provider.as_str())
            .or(env_provider.as_deref()),
    );
    let api_url = resolve_api_url(
        &provider,
        setting
            .and_then(|s| trim_opt(s.whatsapp_api_url.clone()))
            .or_else(|| env_non_empty("WHATSAPP_API_URL")),
    );
    let api_token = setting
        .and_then(|s| trim_opt(s.whatsapp_api_token.clone()))
        .or_else(|| env_non_empty("WHATSAPP_API_TOKEN"))
        .unwrap_or_default();
    let target = setting
        .and_then(|s| trim_opt(s.whatsapp_target.clone()))
        .or_else(|| env_non_empty("WHATSAPP_TARGET"))
        .unwrap_or_default();
    let session = setting
        .and_then(|s| trim_opt(s.whatsapp_session.clone()))
        .or_else(|| env_non_empty("WHATSAPP_SESSION"))
        .unwrap_or_else(|| "default".to_string());

    let ready = match provider.as_str() {
        "waha" => !api_url.is_empty() && !target.is_empty(),
        "webhook" => !api_url.is_empty(),
        _ => !api_token.is_empty() && !target.is_empty(),
    };

    if !ready {
        return None;
    }

    Some(WhatsAppCredentials {
        provider,
        api_url,
        api_token,
        target,
        session,
        notify_on_escalation: setting.map(|s| s.whatsapp_notify_on_escalation).unwrap_or(true),
    })
}

pub async fn resolve_credentials() -> laravel::Result<Option<WhatsAppCredentials>> {
    let setting = NotificationSetting::query().first().await?;
    Ok(resolve_credentials_from(setting.as_ref()))
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((triple >> 6) & 0x3F) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(triple & 0x3F) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn format_waha_chat_ids(target: &str) -> Vec<String> {
    target
        .split(',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .filter_map(|part| {
            if part.contains('@') {
                return Some(part.to_string());
            }
            let digits: String = part.chars().filter(|ch| ch.is_ascii_digit()).collect();
            if digits.is_empty() {
                return None;
            }
            let normalized = if let Some(rest) = digits.strip_prefix('0') {
                format!("62{rest}")
            } else {
                digits
            };
            Some(format!("{normalized}@c.us"))
        })
        .collect()
}

fn validate_fonnte_response(status: u16, body: &str) -> Result<(), String> {
    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(body)
        && parsed.get("status").and_then(|v| v.as_bool()) == Some(false)
    {
        let reason = parsed
            .get("reason")
            .and_then(|v| v.as_str())
            .unwrap_or("Permintaan ditolak oleh Fonnte");
        return Err(format!("Fonnte menolak pengiriman: {reason}"));
    }

    if !(200..300).contains(&status) {
        return Err(format!("Fonnte mengembalikan status {status}: {body}"));
    }

    Ok(())
}

async fn send_via_fonnte(creds: &WhatsAppCredentials, message: &str, snapshot: Option<&[u8]>) -> Result<(), String> {
    let url = if creds.api_url.is_empty() {
        DEFAULT_FONNTE_URL
    } else {
        creds.api_url.as_str()
    };

    if let Some(bytes) = snapshot {
        let response = client::post(url)
            .header("Authorization", &creds.api_token)
            .attach("file", Attachment::from_data(bytes.to_vec(), "snapshot.jpg"))
            .form([
                ("target", creds.target.as_str()),
                ("message", message),
                ("filename", "snapshot.jpg"),
                ("countryCode", "62"),
            ])
            .timeout(15.seconds())
            .await;

        if let Ok(res) = response
            && validate_fonnte_response(res.status().as_u16(), &res.text()).is_ok()
        {
            return Ok(());
        }
    }

    let response = client::post(url)
        .header("Authorization", &creds.api_token)
        .form([
            ("target", creds.target.as_str()),
            ("message", message),
            ("countryCode", "62"),
        ])
        .timeout(10.seconds())
        .await
        .map_err(|err| format!("Gagal menghubungi API Fonnte: {err}"))?;

    validate_fonnte_response(response.status().as_u16(), &response.text())
}

async fn send_via_waha(creds: &WhatsAppCredentials, message: &str, snapshot: Option<&[u8]>) -> Result<(), String> {
    let base = creds.api_url.trim_end_matches('/');
    let chat_ids = format_waha_chat_ids(&creds.target);
    if chat_ids.is_empty() {
        return Err("Format nomor tujuan WAHA tidak valid.".to_string());
    }

    for chat_id in chat_ids {
        if let Some(bytes) = snapshot {
            let image_url = format!("{base}/api/sendImage");
            let mut req = client::post(&image_url)
                .json(json!({
                    "session": creds.session,
                    "chatId": chat_id,
                    "caption": message,
                    "file": {
                        "mimetype": "image/jpeg",
                        "filename": "snapshot.jpg",
                        "data": encode_base64(bytes),
                    }
                }))
                .timeout(15.seconds());
            if !creds.api_token.is_empty() {
                req = req.header("X-Api-Key", &creds.api_token);
            }

            if let Ok(res) = req.await
                && res.successful()
            {
                continue;
            }
        }

        let text_url = format!("{base}/api/sendText");
        let mut req = client::post(&text_url)
            .json(json!({
                "session": creds.session,
                "chatId": chat_id,
                "text": message,
            }))
            .timeout(10.seconds());
        if !creds.api_token.is_empty() {
            req = req.header("X-Api-Key", &creds.api_token);
        }

        let res = req
            .await
            .map_err(|err| format!("Gagal menghubungi server WAHA: {err}"))?;

        if !res.successful() {
            return Err(format!("WAHA menolak permintaan ({}): {}", res.status(), res.text()));
        }
    }

    Ok(())
}

async fn send_via_webhook(
    creds: &WhatsAppCredentials,
    message: &str,
    alert: Option<&FireAlert>,
    is_escalation: bool,
    has_snapshot: bool,
) -> Result<(), String> {
    let event = match (alert, is_escalation) {
        (Some(_), true) => "fire_alert_escalation",
        (Some(_), false) => "fire_alert",
        (None, _) => "test",
    };

    let mut req = client::post(&creds.api_url)
        .json(json!({
            "event": event,
            "target": creds.target,
            "message": message,
            "has_snapshot": has_snapshot,
            "alert": alert,
        }))
        .timeout(10.seconds());

    if !creds.api_token.is_empty() {
        req = req.header("Authorization", format!("Bearer {}", creds.api_token));
    }

    let res = req
        .await
        .map_err(|err| format!("Gagal menghubungi Webhook WhatsApp: {err}"))?;

    if !res.successful() {
        return Err(format!("Webhook menolak permintaan ({}): {}", res.status(), res.text()));
    }

    Ok(())
}

pub async fn dispatch_message(
    creds: &WhatsAppCredentials,
    message: &str,
    snapshot: Option<&[u8]>,
    alert: Option<&FireAlert>,
    is_escalation: bool,
) -> Result<(), String> {
    match creds.provider.as_str() {
        "waha" => send_via_waha(creds, message, snapshot).await,
        "webhook" => send_via_webhook(creds, message, alert, is_escalation, snapshot.is_some()).await,
        _ => send_via_fonnte(creds, message, snapshot).await,
    }
}

pub async fn send_alert_notification(alert_id: u64, is_escalation: bool) -> laravel::Result<bool> {
    let Some(creds) = resolve_credentials().await? else {
        return Ok(false);
    };

    if is_escalation && !creds.notify_on_escalation {
        return Ok(false);
    }

    let Some(alert) = FireAlert::find(alert_id).await? else {
        return Ok(false);
    };

    let message = format_alert_notification_message(&alert, is_escalation);
    let snapshot_bytes = storage::get(&alert.snapshot_path).await.ok();

    Ok(
        dispatch_message(&creds, &message, snapshot_bytes.as_deref(), Some(&alert), is_escalation)
            .await
            .is_ok(),
    )
}

pub async fn send_test_message(creds: &WhatsAppCredentials) -> Result<(), String> {
    let text = "[FireWatch AI] Tes koneksi berhasil. Notifikasi WhatsApp siap mengirim laporan deteksi kebakaran.";
    dispatch_message(creds, text, None, None, false).await
}
