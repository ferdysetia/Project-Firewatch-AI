use laravel::auth::Authenticated;
use laravel::db::Json;
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::ValidRequest;
use serde_json::json;

use crate::models::{AlertStatus, FireAlert, FireAlertPolicy, User, UserPolicy, default_sop_checklist};
use crate::support::trim_opt;

#[laravel::input]
#[validate(authorize(FireAlertPolicy::review, route))]
pub struct ReviewFireAlert {
    #[validate(required, one_of(["confirmed_fire", "false_alarm", "resolved"]))]
    pub status: String,
    #[validate(max_length(1000))]
    pub resolution_notes: Option<String>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    mut alert: FireAlert,
    input: ValidRequest<ReviewFireAlert>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::permit, "review_alerts").await?;

    let (form, request) = input.into_parts();

    let status = match form.status.as_str() {
        "confirmed_fire" => AlertStatus::ConfirmedFire,
        "false_alarm" => AlertStatus::FalseAlarm,
        "resolved" => AlertStatus::Resolved,
        _ => unreachable!("validated by one_of"),
    };

    let resolution_notes = trim_opt(form.resolution_notes);

    let sop_checklist = if status == AlertStatus::ConfirmedFire && alert.sop_checklist.is_none() {
        Some(Json(default_sop_checklist()))
    } else {
        alert.sop_checklist.clone()
    };

    update!(alert {
        status,
        sop_checklist,
        reviewed_by: Some(user.id),
        reviewed_at: Some(laravel::now()),
        resolution_notes,
    })
    .await?;

    let message = match status {
        AlertStatus::ConfirmedFire => "Alert dikonfirmasi sebagai api beneran. Checklist SOP darurat diaktifkan.",
        AlertStatus::FalseAlarm => "Alert ditandai sebagai bukan api (false alarm).",
        AlertStatus::Resolved => "Insiden ditandai selesai ditangani.",
        AlertStatus::Pending => "Status alert diperbarui.",
    };

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({
            "alert": alert,
            "message": message,
        }))
        .into_response());
    }

    Ok(Redirect::back().with("status", message).into_response())
}
