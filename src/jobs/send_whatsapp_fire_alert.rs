use laravel::queue::{Queueable, job};

use crate::actions;

#[derive(Queueable)]
pub struct SendWhatsAppFireAlert {
    pub alert_id: u64,
    pub is_escalation: bool,
}

#[job]
impl SendWhatsAppFireAlert {
    pub async fn handle(self) -> laravel::Result<()> {
        let _ = actions::whatsapp::send_alert_notification(self.alert_id, self.is_escalation).await?;

        Ok(())
    }
}
