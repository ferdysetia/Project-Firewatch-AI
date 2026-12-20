use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::json;

use crate::actions;
use crate::models::{NotificationSetting, User, UserPolicy};
use crate::support::{env_non_empty, trim_opt};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateTelegramSettings {
    #[serde(default)]
    pub telegram_enabled: bool,
    #[validate(max_length(255))]
    pub telegram_bot_token: Option<String>,
    #[validate(max_length(100))]
    pub telegram_chat_id: Option<String>,
    #[serde(default)]
    pub notify_on_escalation: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TestTelegramSettings {
    #[validate(max_length(255))]
    pub telegram_bot_token: Option<String>,
    #[validate(max_length(100))]
    pub telegram_chat_id: Option<String>,
}

pub(crate) fn mask_token(token: Option<&str>) -> Option<String> {
    let value = token.map(str::trim).filter(|s| !s.is_empty())?;
    let chars: Vec<char> = value.chars().collect();
    if chars.len() <= 8 {
        return Some("••••••••".to_string());
    }
    let prefix: String = chars[..4].iter().collect();
    let suffix: String = chars[chars.len() - 4..].iter().collect();
    Some(format!("{prefix}••••{suffix}"))
}

pub async fn edit(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "manage_notifications").await?;

    let setting = NotificationSetting::query().first().await?;
    let env_token = env_non_empty("TELEGRAM_BOT_TOKEN");
    let env_chat_id = env_non_empty("TELEGRAM_CHAT_ID");

    let db_token = setting.as_ref().and_then(|s| s.telegram_bot_token.as_deref());
    let has_token = db_token.map(|v| !v.trim().is_empty()).unwrap_or(false) || env_token.is_some();

    let payload = json!({
        "telegram_enabled": setting.as_ref().map(|s| s.telegram_enabled).unwrap_or(false),
        "has_token": has_token,
        "token_preview": mask_token(db_token.or(env_token.as_deref())),
        "telegram_chat_id": setting
            .as_ref()
            .and_then(|s| s.telegram_chat_id.clone())
            .or(env_chat_id)
            .unwrap_or_default(),
        "notify_on_escalation": setting.as_ref().map(|s| s.notify_on_escalation).unwrap_or(true),
    });

    Ok(inertia::render("Settings/Telegram", props! { settings => payload }))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<UpdateTelegramSettings>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::permit, "manage_notifications").await?;

    let chat_id = trim_opt(form.telegram_chat_id);
    let new_token = trim_opt(form.telegram_bot_token);

    if let Some(mut existing) = NotificationSetting::query().first().await? {
        let token_to_save = new_token.or(existing.telegram_bot_token.clone());

        update!(existing {
            telegram_enabled: form.telegram_enabled,
            telegram_bot_token: token_to_save,
            telegram_chat_id: chat_id,
            notify_on_escalation: form.notify_on_escalation,
        })
        .await?;
    } else {
        create!(NotificationSetting {
            telegram_enabled: form.telegram_enabled,
            telegram_bot_token: new_token,
            telegram_chat_id: chat_id,
            notify_on_escalation: form.notify_on_escalation,
        })
        .await?;
    }

    Ok(Redirect::back().with("status", "Pengaturan Notifikasi Telegram berhasil disimpan."))
}

pub async fn test(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<TestTelegramSettings>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::permit, "manage_notifications").await?;

    let existing = NotificationSetting::query().first().await?;

    let token = trim_opt(form.telegram_bot_token)
        .or_else(|| existing.as_ref().and_then(|s| trim_opt(s.telegram_bot_token.clone())))
        .or_else(|| env_non_empty("TELEGRAM_BOT_TOKEN"));

    let chat_id = trim_opt(form.telegram_chat_id)
        .or_else(|| existing.as_ref().and_then(|s| trim_opt(s.telegram_chat_id.clone())))
        .or_else(|| env_non_empty("TELEGRAM_CHAT_ID"));

    let Some(token) = token else {
        invalid!(telegram_bot_token => "Isi Bot Token Telegram terlebih dahulu.");
    };

    let Some(chat_id) = chat_id else {
        invalid!(telegram_chat_id => "Isi Chat ID Telegram terlebih dahulu.");
    };

    if let Err(err) = actions::telegram::send_test_message(&token, &chat_id).await {
        invalid!(telegram_chat_id => err);
    }

    Ok(Redirect::back().with("status", "Pesan uji berhasil dikirim ke Telegram Anda!"))
}
