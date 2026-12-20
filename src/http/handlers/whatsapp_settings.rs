use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::json;

use crate::actions::whatsapp::{self, WhatsAppCredentials};
use crate::http::handlers::telegram_settings::mask_token;
use crate::models::{NotificationSetting, User, UserPolicy};
use crate::support::{env_non_empty, trim_opt};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateWhatsAppSettings {
    #[serde(default)]
    pub whatsapp_enabled: bool,
    #[validate(max_length(30))]
    pub whatsapp_provider: Option<String>,
    #[validate(max_length(255))]
    pub whatsapp_api_url: Option<String>,
    #[validate(max_length(255))]
    pub whatsapp_api_token: Option<String>,
    #[validate(max_length(255))]
    pub whatsapp_target: Option<String>,
    #[validate(max_length(100))]
    pub whatsapp_session: Option<String>,
    #[serde(default)]
    pub whatsapp_notify_on_escalation: bool,
}

#[laravel::input]
#[validate(authenticated)]
pub struct TestWhatsAppSettings {
    #[validate(max_length(30))]
    pub whatsapp_provider: Option<String>,
    #[validate(max_length(255))]
    pub whatsapp_api_url: Option<String>,
    #[validate(max_length(255))]
    pub whatsapp_api_token: Option<String>,
    #[validate(max_length(255))]
    pub whatsapp_target: Option<String>,
    #[validate(max_length(100))]
    pub whatsapp_session: Option<String>,
}

pub async fn edit(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "manage_notifications").await?;

    let setting = NotificationSetting::query().first().await?;

    let provider = whatsapp::normalize_provider(
        setting
            .as_ref()
            .map(|s| s.whatsapp_provider.as_str())
            .or(env_non_empty("WHATSAPP_PROVIDER").as_deref()),
    );
    let env_token = env_non_empty("WHATSAPP_API_TOKEN");
    let db_token = setting.as_ref().and_then(|s| s.whatsapp_api_token.as_deref());
    let has_token = db_token.map(|v| !v.trim().is_empty()).unwrap_or(false) || env_token.is_some();

    let payload = json!({
        "whatsapp_enabled": setting.as_ref().map(|s| s.whatsapp_enabled).unwrap_or(false),
        "whatsapp_provider": provider,
        "whatsapp_api_url": setting
            .as_ref()
            .and_then(|s| s.whatsapp_api_url.clone())
            .or_else(|| env_non_empty("WHATSAPP_API_URL"))
            .unwrap_or_default(),
        "has_token": has_token,
        "token_preview": mask_token(db_token.or(env_token.as_deref())),
        "whatsapp_target": setting
            .as_ref()
            .and_then(|s| s.whatsapp_target.clone())
            .or_else(|| env_non_empty("WHATSAPP_TARGET"))
            .unwrap_or_default(),
        "whatsapp_session": setting
            .as_ref()
            .and_then(|s| s.whatsapp_session.clone())
            .or_else(|| env_non_empty("WHATSAPP_SESSION"))
            .unwrap_or_else(|| "default".to_string()),
        "whatsapp_notify_on_escalation": setting
            .as_ref()
            .map(|s| s.whatsapp_notify_on_escalation)
            .unwrap_or(true),
    });

    Ok(inertia::render("Settings/WhatsApp", props! { settings => payload }))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<UpdateWhatsAppSettings>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::permit, "manage_notifications").await?;

    let provider = whatsapp::normalize_provider(form.whatsapp_provider.as_deref());
    let api_url = trim_opt(form.whatsapp_api_url);
    let new_token = trim_opt(form.whatsapp_api_token);
    let target = trim_opt(form.whatsapp_target);
    let session = trim_opt(form.whatsapp_session);

    if form.whatsapp_enabled {
        let existing_token = if new_token.is_none() {
            NotificationSetting::query()
                .first()
                .await?
                .and_then(|s| trim_opt(s.whatsapp_api_token))
                .or_else(|| env_non_empty("WHATSAPP_API_TOKEN"))
        } else {
            new_token.clone()
        };

        if provider == "fonnte" && existing_token.is_none() {
            invalid!(whatsapp_api_token => "Token API Fonnte wajib diisi saat notifikasi WhatsApp diaktifkan.");
        }
        if matches!(provider.as_str(), "fonnte" | "waha") && target.is_none() {
            invalid!(whatsapp_target => "Nomor WhatsApp / Group ID tujuan wajib diisi.");
        }
        if matches!(provider.as_str(), "waha" | "webhook") && api_url.is_none() {
            invalid!(whatsapp_api_url => "URL server WhatsApp / Webhook wajib diisi untuk provider ini.");
        }
    }

    if let Some(mut existing) = NotificationSetting::query().first().await? {
        let token_to_save = new_token.or(existing.whatsapp_api_token.clone());

        update!(existing {
            whatsapp_enabled: form.whatsapp_enabled,
            whatsapp_provider: provider,
            whatsapp_api_url: api_url,
            whatsapp_api_token: token_to_save,
            whatsapp_target: target,
            whatsapp_session: session,
            whatsapp_notify_on_escalation: form.whatsapp_notify_on_escalation,
        })
        .await?;
    } else {
        create!(NotificationSetting {
            whatsapp_enabled: form.whatsapp_enabled,
            whatsapp_provider: provider,
            whatsapp_api_url: api_url,
            whatsapp_api_token: new_token,
            whatsapp_target: target,
            whatsapp_session: session,
            whatsapp_notify_on_escalation: form.whatsapp_notify_on_escalation,
        })
        .await?;
    }

    Ok(Redirect::back().with("status", "Pengaturan Notifikasi WhatsApp berhasil disimpan."))
}

pub async fn test(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<TestWhatsAppSettings>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::permit, "manage_notifications").await?;

    let existing = NotificationSetting::query().first().await?;

    let env_provider = env_non_empty("WHATSAPP_PROVIDER");
    let provider = whatsapp::normalize_provider(
        form.whatsapp_provider
            .as_deref()
            .filter(|v| !v.trim().is_empty())
            .or_else(|| existing.as_ref().map(|s| s.whatsapp_provider.as_str()))
            .or(env_provider.as_deref()),
    );

    let custom_url = trim_opt(form.whatsapp_api_url)
        .or_else(|| existing.as_ref().and_then(|s| trim_opt(s.whatsapp_api_url.clone())))
        .or_else(|| env_non_empty("WHATSAPP_API_URL"));
    let api_url = whatsapp::resolve_api_url(&provider, custom_url);

    let api_token = trim_opt(form.whatsapp_api_token)
        .or_else(|| existing.as_ref().and_then(|s| trim_opt(s.whatsapp_api_token.clone())))
        .or_else(|| env_non_empty("WHATSAPP_API_TOKEN"))
        .unwrap_or_default();

    let target = trim_opt(form.whatsapp_target)
        .or_else(|| existing.as_ref().and_then(|s| trim_opt(s.whatsapp_target.clone())))
        .or_else(|| env_non_empty("WHATSAPP_TARGET"))
        .unwrap_or_default();

    let session = trim_opt(form.whatsapp_session)
        .or_else(|| existing.as_ref().and_then(|s| trim_opt(s.whatsapp_session.clone())))
        .or_else(|| env_non_empty("WHATSAPP_SESSION"))
        .unwrap_or_else(|| "default".to_string());

    if provider == "fonnte" && api_token.is_empty() {
        invalid!(whatsapp_api_token => "Isi Token API Fonnte terlebih dahulu.");
    }
    if matches!(provider.as_str(), "fonnte" | "waha") && target.is_empty() {
        invalid!(whatsapp_target => "Isi Nomor WhatsApp / Group ID tujuan terlebih dahulu.");
    }
    if matches!(provider.as_str(), "waha" | "webhook") && api_url.is_empty() {
        invalid!(whatsapp_api_url => "Isi URL Server WAHA / Webhook terlebih dahulu.");
    }

    let creds = WhatsAppCredentials {
        provider,
        api_url,
        api_token,
        target,
        session,
        notify_on_escalation: true,
    };

    if let Err(err) = whatsapp::send_test_message(&creds).await {
        invalid!(whatsapp_target => err);
    }

    Ok(Redirect::back().with("status", "Pesan uji berhasil dikirim ke WhatsApp tujuan!"))
}
