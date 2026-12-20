use laravel::auth::Authenticated;
use laravel::prelude::*;

use crate::actions;
use crate::http::handlers::fire_alerts::parse_status_filter;
use crate::models::{DeletionScope, FireAlert, User, UserPolicy};

#[laravel::input]
#[validate(authenticated)]
pub struct BulkDeleteFireAlerts {
    #[validate(required, one_of(["selected", "all"]))]
    pub scope: String,
    pub ids: Option<Vec<u64>>,
    pub status_filter: Option<String>,
    #[validate(max_length(500))]
    pub deletion_reason: Option<String>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<BulkDeleteFireAlerts>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::permit, "delete_alerts").await?;

    let scope = match form.scope.as_str() {
        "selected" => DeletionScope::Selected,
        "all" => DeletionScope::All,
        _ => unreachable!("validated by one_of"),
    };

    let alerts = match scope {
        DeletionScope::Selected => {
            let ids = form.ids.unwrap_or_default();
            if ids.is_empty() {
                return Ok(Redirect::back().with("status", "Pilih minimal satu gambar untuk dihapus."));
            }

            FireAlert::query()
                .with(FireAlert::user)
                .filter(FireAlert::id.is_in(ids))
                .get()
                .await?
        }
        DeletionScope::All => {
            let mut query = FireAlert::query().with(FireAlert::user);
            if let Some(status) = parse_status_filter(form.status_filter.as_deref()) {
                query = query.filter(FireAlert::status.eq(status));
            }
            query.get().await?
        }
        DeletionScope::Single => unreachable!(),
    };

    let deleted_count = actions::fire_alerts::delete_alerts(&user, alerts, scope, form.deletion_reason).await?;

    let message = if deleted_count == 0 {
        "Tidak ada data alert yang dihapus.".to_string()
    } else {
        format!("{deleted_count} alert berhasil dihapus dan tercatat permanen di Log Penghapusan.")
    };

    Ok(Redirect::back().with("status", &message))
}
