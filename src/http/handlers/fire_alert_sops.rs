use laravel::auth::Authenticated;
use laravel::db::Json;
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::models::{FireAlert, FireAlertPolicy, User, UserPolicy, default_sop_checklist};

#[laravel::input]
#[validate(authorize(FireAlertPolicy::review, route))]
pub struct ToggleSopStep {
    #[validate(required)]
    pub step_id: String,
    pub completed: bool,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    mut alert: FireAlert,
    input: ValidRequest<ToggleSopStep>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::permit, "manage_sop").await?;

    let (form, request) = input.into_parts();

    let mut steps = alert
        .sop_checklist
        .as_ref()
        .map(|list| list.0.clone())
        .unwrap_or_else(default_sop_checklist);

    let Some(step) = steps.iter_mut().find(|item| item.id == form.step_id) else {
        invalid!(step_id => "Langkah SOP darurat tidak ditemukan.");
    };

    step.completed = form.completed;
    if form.completed {
        step.completed_at = Some(laravel::now().to_string());
        step.completed_by = Some(user.name.clone());
    } else {
        step.completed_at = None;
        step.completed_by = None;
    }

    update!(alert {
        sop_checklist: Some(Json(steps)),
    })
    .await?;

    let message = "Checklist SOP darurat diperbarui.";

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({
            "alert": alert,
            "message": message,
        }))
        .into_response());
    }

    Ok(Redirect::back().with("status", message).into_response())
}
