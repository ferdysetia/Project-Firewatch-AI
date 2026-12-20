use laravel::http::client::{self, Attachment};
use laravel::storage;
use laravel::time::ToSpan;

use crate::models::{FireAlert, NotificationSetting};
use crate::support::{env_non_empty, trim_opt};

pub struct TelegramCredentials {
    pub bot_token: String,
    pub chat_id: String,
    pub notify_on_escalation: bool,
}

pub fn resolve_credentials_from(setting: Option<&NotificationSetting>) -> Option<TelegramCredentials> {
    if let Some(setting) = setting {
        if !setting.telegram_enabled {
            return None;
        }

        let token = trim_opt(setting.telegram_bot_token.clone()).or_else(|| env_non_empty("TELEGRAM_BOT_TOKEN"));
        let chat_id = trim_opt(setting.telegram_chat_id.clone()).or_else(|| env_non_empty("TELEGRAM_CHAT_ID"));

        return match (token, chat_id) {
            (Some(bot_token), Some(chat_id)) => Some(TelegramCredentials {
                bot_token,
                chat_id,
                notify_on_escalation: setting.notify_on_escalation,
            }),
            _ => None,
        };
    }

    match (env_non_empty("TELEGRAM_BOT_TOKEN"), env_non_empty("TELEGRAM_CHAT_ID")) {
        (Some(bot_token), Some(chat_id)) => Some(TelegramCredentials {
            bot_token,
            chat_id,
            notify_on_escalation: true,
        }),
        _ => None,
    }
}

pub async fn resolve_credentials() -> laravel::Result<Option<TelegramCredentials>> {
    let setting = NotificationSetting::query().first().await?;
    Ok(resolve_credentials_from(setting.as_ref()))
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

    let caption = crate::actions::fire_alerts::format_alert_notification_message(&alert, is_escalation);

    if let Ok(bytes) = storage::get(&alert.snapshot_path).await {
        let photo_url = format!("https://api.telegram.org/bot{}/sendPhoto", creds.bot_token);
        let response = client::post(&photo_url)
            .attach("photo", Attachment::from_data(bytes.to_vec(), "snapshot.jpg"))
            .form([("chat_id", creds.chat_id.as_str()), ("caption", caption.as_str())])
            .timeout(10.seconds())
            .await?;

        return Ok(response.successful());
    }

    let msg_url = format!("https://api.telegram.org/bot{}/sendMessage", creds.bot_token);
    let response = client::post(&msg_url)
        .form([("chat_id", creds.chat_id.as_str()), ("text", caption.as_str())])
        .timeout(10.seconds())
        .await?;

    Ok(response.successful())
}

pub async fn send_test_message(bot_token: &str, chat_id: &str) -> Result<(), String> {
    let msg_url = format!("https://api.telegram.org/bot{bot_token}/sendMessage");
    let text = "[FireWatch AI] Tes koneksi berhasil. Bot Telegram siap mengirim laporan deteksi kebakaran.";

    let response = client::post(&msg_url)
        .form([("chat_id", chat_id), ("text", text)])
        .timeout(10.seconds())
        .await
        .map_err(|err| format!("Gagal menghubungi API Telegram: {err}"))?;

    if !response.successful() {
        let body = response.text();
        return Err(format!("Telegram menolak permintaan ({}): {body}", response.status()));
    }

    Ok(())
}
