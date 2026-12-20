use laravel::schedule::{self, Schedule};

use crate::actions;

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.call(escalate_overdue_alerts).every_minute();
}

async fn escalate_overdue_alerts() -> laravel::Result<()> {
    actions::fire_alerts::escalate_overdue_alerts().await?;

    Ok(())
}
