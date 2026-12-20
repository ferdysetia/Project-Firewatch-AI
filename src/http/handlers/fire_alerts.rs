use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::UploadedFile;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::storage;
use laravel::time::Dates;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::actions;
use crate::jobs::EscalatePendingAlert;
use crate::models::{AlertStatus, BoundingBox, DeletionScope, DetectedFrame, FireAlert, User, UserPolicy};
use crate::support::{parse_wib_date_end, parse_wib_date_start};

#[derive(db::FromRow)]
struct StatusCountRow {
    status: AlertStatus,
    total: i64,
}

#[laravel::query]
pub struct AlertFilters {
    pub status: Option<String>,
    pub search: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub sort: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct StoreFireAlert {
    #[validate(required, image, max_kilobytes(10240))]
    pub snapshot: UploadedFile,
    #[validate(max_length(100))]
    pub camera_label: Option<String>,
    #[validate(required, one_of(["fire", "smoke"]))]
    pub detected_label: String,
    #[validate(required)]
    pub confidence: f64,
    pub bbox_x: Option<f64>,
    pub bbox_y: Option<f64>,
    pub bbox_width: Option<f64>,
    pub bbox_height: Option<f64>,
    pub detected_frames: Option<String>,
}

pub(crate) fn parse_status_filter(status: Option<&str>) -> Option<AlertStatus> {
    match status {
        Some("pending") => Some(AlertStatus::Pending),
        Some("confirmed_fire") => Some(AlertStatus::ConfirmedFire),
        Some("false_alarm") => Some(AlertStatus::FalseAlarm),
        Some("resolved") => Some(AlertStatus::Resolved),
        _ => None,
    }
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<AlertFilters>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "view_alerts").await?;

    let _ = actions::fire_alerts::escalate_overdue_alerts().await;
    let active_status = filters.status.clone().unwrap_or_else(|| "all".to_string());
    let active_sort = filters.sort.clone().unwrap_or_else(|| "newest".to_string());

    let mut query = FireAlert::query().with((FireAlert::user, FireAlert::reviewer));

    if let Some(status) = parse_status_filter(filters.status.as_deref()) {
        query = query.filter(FireAlert::status.eq(status));
    }

    if let Some(search) = filters.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        query = query.filter(
            FireAlert::camera_label.contains(search)
                | FireAlert::detected_label.contains(search)
                | FireAlert::resolution_notes.contains(search),
        );
    }

    if let Some(start) = parse_wib_date_start(filters.date_from.as_deref()) {
        query = query.filter(FireAlert::detected_at.ge(start));
    }

    if let Some(end) = parse_wib_date_end(filters.date_to.as_deref()) {
        query = query.filter(FireAlert::detected_at.le(end));
    }

    query = match active_sort.as_str() {
        "oldest" => query
            .order_by(FireAlert::detected_at.asc())
            .order_by(FireAlert::id.asc()),
        "highest_confidence" => query
            .order_by(FireAlert::confidence.desc())
            .order_by(FireAlert::id.desc()),
        "lowest_confidence" => query
            .order_by(FireAlert::confidence.asc())
            .order_by(FireAlert::id.desc()),
        _ => query
            .order_by(FireAlert::detected_at.desc())
            .order_by(FireAlert::id.desc()),
    };

    let (alerts, status_rows) = tokio::try_join!(
        query.paginate(12),
        db::query!("SELECT status, COUNT(*) AS total FROM fire_alerts GROUP BY status").select_as::<StatusCountRow>(),
    )?;

    let mut all_count = 0_i64;
    let mut pending_count = 0_i64;
    let mut confirmed_fire_count = 0_i64;
    let mut false_alarm_count = 0_i64;
    let mut resolved_count = 0_i64;

    for row in status_rows {
        all_count += row.total;
        match row.status {
            AlertStatus::Pending => pending_count = row.total,
            AlertStatus::ConfirmedFire => confirmed_fire_count = row.total,
            AlertStatus::FalseAlarm => false_alarm_count = row.total,
            AlertStatus::Resolved => resolved_count = row.total,
        }
    }

    let counts = json!({
        "all": all_count,
        "pending": pending_count,
        "confirmed_fire": confirmed_fire_count,
        "false_alarm": false_alarm_count,
        "resolved": resolved_count,
    });

    let active_filters = json!({
        "status": active_status,
        "search": filters.search.unwrap_or_default(),
        "date_from": filters.date_from.unwrap_or_default(),
        "date_to": filters.date_to.unwrap_or_default(),
        "sort": active_sort,
    });

    Ok(inertia::render(
        "FireAlerts/Index",
        props! { alerts, active_status, counts, filters => active_filters },
    ))
}

pub async fn show(Authenticated(user): Authenticated<User>, alert: FireAlert) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "view_alerts").await?;

    let alert = FireAlert::query()
        .with((FireAlert::user, FireAlert::reviewer))
        .find_or_fail(alert.id)
        .await?;

    let snapshot_integrity =
        actions::integrity::verify_storage_file(&alert.snapshot_path, alert.snapshot_sha256.as_deref()).await;

    let integrity = json!({
        "snapshot": snapshot_integrity,
    });

    Ok(inertia::render("FireAlerts/Show", props! { alert, integrity }))
}

fn slugify_camera_name(label: &str) -> String {
    let mut slug = String::new();
    let mut prev_dash = false;

    for ch in label.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }

        if slug.len() >= 40 {
            break;
        }
    }

    let trimmed = slug.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "kamera".to_string()
    } else {
        trimmed
    }
}

async fn unique_media_filename(dir: &str, base: &str, ext: &str) -> laravel::Result<String> {
    let primary = format!("{base}.{ext}");
    if !storage::exists(&format!("{dir}/{primary}")).await? {
        return Ok(primary);
    }

    for suffix in 2..=99_u32 {
        let candidate = format!("{base}-{suffix}.{ext}");
        if !storage::exists(&format!("{dir}/{candidate}")).await? {
            return Ok(candidate);
        }
    }

    Ok(format!("{base}-{}.{ext}", laravel::now().millisecond()))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<StoreFireAlert>,
) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();

    let camera_label = form
        .camera_label
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "Webcam Laptop".to_string());
    let detected_at = laravel::now();
    let stamp = detected_at
        .in_tz("Asia/Jakarta")
        .unwrap_or_else(|_| detected_at.clone())
        .format("%Y-%m-%d_%H-%M-%S");
    let camera_slug = slugify_camera_name(&camera_label);
    let base_name = format!("{stamp}_{}_{camera_slug}", form.detected_label);

    let snapshot_ext = form.snapshot.extension().unwrap_or("jpg");
    let snapshot_filename = unique_media_filename("fire-alerts", &base_name, snapshot_ext).await?;
    let snapshot_path = form.snapshot.store_as("fire-alerts", &snapshot_filename).await?;
    let snapshot_sha256 = actions::integrity::hash_storage_file(&snapshot_path).await;

    let confidence = form.confidence.clamp(0.0, 100.0);
    let bounding_box = match (form.bbox_x, form.bbox_y, form.bbox_width, form.bbox_height) {
        (Some(x), Some(y), Some(width), Some(height)) => Some(BoundingBox { x, y, width, height }),
        _ => None,
    };

    let detected_frames = match form
        .detected_frames
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        Some(raw) => match serde_json::from_str::<Vec<DetectedFrame>>(raw) {
            Ok(frames) => Some(db::Json(frames)),
            Err(_) => invalid!(detected_frames => "Format data frame terdeteksi tidak valid."),
        },
        None => None,
    };

    let alert = create!(FireAlert {
        user: &user,
        camera_label,
        detected_label: form.detected_label,
        status: AlertStatus::Pending,
        confidence,
        snapshot_path,
        snapshot_sha256,
        bounding_box,
        detected_frames,
        detected_at,
    })
    .await?;

    EscalatePendingAlert { alert_id: alert.id }
        .dispatch()
        .delay(actions::fire_alerts::ESCALATION_DELAY_MINUTES.minutes())
        .await?;

    actions::fire_alerts::dispatch_notifications(alert.id, false).await?;

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({ "alert": alert })).into_response());
    }

    Ok(redirect!(show, &alert).into_response())
}

#[laravel::input]
#[validate(authenticated)]
pub struct DestroyFireAlert {
    #[validate(max_length(500))]
    pub deletion_reason: Option<String>,
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    alert: FireAlert,
    Valid(form): Valid<DestroyFireAlert>,
) -> laravel::Result<Redirect> {
    user.authorize(UserPolicy::permit, "delete_alerts").await?;

    let alert = FireAlert::query().with(FireAlert::user).find_or_fail(alert.id).await?;

    actions::fire_alerts::delete_alerts(&user, vec![alert], DeletionScope::Single, form.deletion_reason).await?;

    Ok(Redirect::to("/fire-alerts").with(
        "status",
        "Alert dan foto berhasil dihapus serta dicatat di Log Penghapusan.",
    ))
}
