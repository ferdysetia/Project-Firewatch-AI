use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{DeletionScope, FireAlertDeletionLog, User, UserPolicy};
use crate::support::{parse_wib_date_end, parse_wib_date_start};

#[derive(db::FromRow)]
struct ScopeCountRow {
    deletion_scope: DeletionScope,
    total: i64,
}

#[laravel::query]
pub struct DeletionLogFilters {
    pub scope: Option<String>,
    pub search: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub sort: Option<String>,
}

fn parse_scope_filter(scope: Option<&str>) -> Option<DeletionScope> {
    match scope {
        Some("single") => Some(DeletionScope::Single),
        Some("selected") => Some(DeletionScope::Selected),
        Some("all") => Some(DeletionScope::All),
        _ => None,
    }
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<DeletionLogFilters>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "view_deletion_logs").await?;

    let active_scope = match filters.scope.as_deref() {
        Some("single") => "single".to_string(),
        Some("selected") => "selected".to_string(),
        Some("all") => "all".to_string(),
        _ => "everything".to_string(),
    };
    let active_sort = filters.sort.clone().unwrap_or_else(|| "newest".to_string());

    let mut query = FireAlertDeletionLog::query();

    if let Some(scope) = parse_scope_filter(filters.scope.as_deref()) {
        query = query.filter(FireAlertDeletionLog::deletion_scope.eq(scope));
    }

    if let Some(search) = filters.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        query = query.filter(
            FireAlertDeletionLog::deleted_by_name.contains(search)
                | FireAlertDeletionLog::deleted_by_email.contains(search)
                | FireAlertDeletionLog::camera_label.contains(search)
                | FireAlertDeletionLog::deletion_reason.contains(search)
                | FireAlertDeletionLog::snapshot_path.contains(search),
        );
    }

    if let Some(start) = parse_wib_date_start(filters.date_from.as_deref()) {
        query = query.filter(FireAlertDeletionLog::deleted_at.ge(start));
    }

    if let Some(end) = parse_wib_date_end(filters.date_to.as_deref()) {
        query = query.filter(FireAlertDeletionLog::deleted_at.le(end));
    }

    query = match active_sort.as_str() {
        "oldest" => query
            .order_by(FireAlertDeletionLog::deleted_at.asc())
            .order_by(FireAlertDeletionLog::id.asc()),
        _ => query
            .order_by(FireAlertDeletionLog::deleted_at.desc())
            .order_by(FireAlertDeletionLog::id.desc()),
    };

    let (logs, scope_rows) = tokio::try_join!(
        query.paginate(15),
        db::query!("SELECT deletion_scope, COUNT(*) AS total FROM fire_alert_deletion_logs GROUP BY deletion_scope")
            .select_as::<ScopeCountRow>(),
    )?;

    let mut all_count = 0_i64;
    let mut single_count = 0_i64;
    let mut selected_count = 0_i64;
    let mut all_scope_count = 0_i64;

    for row in scope_rows {
        all_count += row.total;
        match row.deletion_scope {
            DeletionScope::Single => single_count = row.total,
            DeletionScope::Selected => selected_count = row.total,
            DeletionScope::All => all_scope_count = row.total,
        }
    }

    let counts = json!({
        "all": all_count,
        "single": single_count,
        "selected": selected_count,
        "all_scope": all_scope_count,
    });

    let active_filters = json!({
        "scope": active_scope,
        "search": filters.search.unwrap_or_default(),
        "date_from": filters.date_from.unwrap_or_default(),
        "date_to": filters.date_to.unwrap_or_default(),
        "sort": active_sort,
    });

    Ok(inertia::render(
        "DeletionLogs/Index",
        props! { logs, active_scope, counts, filters => active_filters },
    ))
}
