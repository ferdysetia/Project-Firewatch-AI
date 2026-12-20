use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::actions;
use crate::models::{AlertStatus, Camera, FireAlert, User, UserPolicy};

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "view_monitor").await?;

    let _ = actions::fire_alerts::escalate_overdue_alerts().await;

    let pending_fut = FireAlert::query()
        .filter(FireAlert::status.eq(AlertStatus::Pending))
        .with(FireAlert::user)
        .order_by(FireAlert::escalation_level.desc())
        .order_by(FireAlert::detected_at.desc())
        .order_by(FireAlert::id.desc())
        .limit(10)
        .get();

    let cameras_fut = Camera::query()
        .filter(Camera::is_active.eq(true))
        .order_by(Camera::id.asc())
        .get();

    let (pending_alerts, cameras) = tokio::try_join!(pending_fut, cameras_fut)?;

    Ok(inertia::render("Monitor", props! { pending_alerts, cameras }))
}
