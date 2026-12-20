use laravel::queue::{Queueable, job};

use crate::actions;

#[derive(Queueable)]
pub struct EscalatePendingAlert {
    pub alert_id: u64,
}

#[job]
impl EscalatePendingAlert {
    pub async fn handle(self) -> laravel::Result<()> {
        actions::fire_alerts::escalate_if_overdue(self.alert_id).await?;

        Ok(())
    }
}
