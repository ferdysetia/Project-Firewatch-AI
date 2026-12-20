use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct NotificationSetting {
    pub id: u64,
    #[default]
    pub telegram_enabled: bool,
    #[serde(skip)]
    pub telegram_bot_token: Option<String>,
    pub telegram_chat_id: Option<String>,
    #[default]
    pub notify_on_escalation: bool,
    #[default]
    pub whatsapp_enabled: bool,
    #[default]
    pub whatsapp_provider: String,
    pub whatsapp_api_url: Option<String>,
    #[serde(skip)]
    pub whatsapp_api_token: Option<String>,
    pub whatsapp_target: Option<String>,
    pub whatsapp_session: Option<String>,
    #[default]
    pub whatsapp_notify_on_escalation: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
