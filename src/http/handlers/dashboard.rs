use std::collections::HashMap;

use laravel::auth::Authenticated;
use laravel::db::{self, col};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::{Dates, Timestamp, ToSpan};
use serde_json::json;

use crate::actions;
use crate::http::handlers::fire_detections::{detector_base_url, probe_detector_health};
use crate::models::{AlertStatus, Camera, FireAlert, NotificationSetting, User, UserPolicy};
use crate::support::{parse_wib_date_end, parse_wib_date_start};

#[derive(db::FromRow)]
struct DashboardAlertRow {
    status: AlertStatus,
    escalation_level: i32,
    detected_label: String,
    confidence: f64,
    detected_at: Timestamp,
    reviewed_at: Option<Timestamp>,
}

#[derive(db::FromRow)]
struct QueueCountsRow {
    pending_jobs: i64,
    stale_jobs: i64,
}

#[laravel::query]
pub struct DashboardFilters {
    pub period: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
}

#[derive(Default)]
struct DayBucket {
    total: u64,
    confirmed_fire: u64,
    false_alarm: u64,
    pending: u64,
}

fn resolve_period_range(
    filters: &DashboardFilters,
) -> (
    String,
    laravel::time::Timestamp,
    laravel::time::Timestamp,
    Vec<(String, String)>,
) {
    let now_wib = laravel::now().in_tz("Asia/Jakarta").unwrap_or_else(|_| laravel::now());
    let today_date = now_wib.date();
    let requested = filters.period.as_deref().unwrap_or("7d");

    if requested == "custom"
        && let (Some(start_ts), Some(end_ts)) = (
            parse_wib_date_start(filters.date_from.as_deref()),
            parse_wib_date_end(filters.date_to.as_deref()),
        )
        && start_ts <= end_ts
    {
        let start_wib = start_ts.in_tz("Asia/Jakarta").unwrap_or_else(|_| now_wib.clone());
        let end_wib = end_ts.in_tz("Asia/Jakarta").unwrap_or_else(|_| now_wib.clone());
        let total_days = ((end_ts.as_second() - start_ts.as_second()) / 86_400).clamp(0, 59);
        let mut days = Vec::new();
        for offset in 0..=total_days {
            let d = start_wib.plus((offset).days());
            if d.date() > end_wib.date() {
                break;
            }
            days.push((d.format("%Y-%m-%d"), d.format("%d %b")));
        }
        if days.is_empty() {
            days.push((start_wib.format("%Y-%m-%d"), start_wib.format("%d %b")));
        }
        return ("custom".to_string(), start_ts, end_ts, days);
    }

    let (active_period, day_span) = match requested {
        "today" => ("today".to_string(), 0_i64),
        "30d" => ("30d".to_string(), 29_i64),
        _ => ("7d".to_string(), 6_i64),
    };

    let start_day = now_wib.minus(day_span.days());
    let start_ts = start_day
        .date()
        .at(0, 0, 0, 0)
        .in_tz("Asia/Jakarta")
        .map(|z| z.timestamp())
        .unwrap_or_else(|_| start_day.timestamp());
    let end_ts = today_date
        .at(23, 59, 59, 999_999_999)
        .in_tz("Asia/Jakarta")
        .map(|z| z.timestamp())
        .unwrap_or_else(|_| now_wib.timestamp());

    let days: Vec<(String, String)> = (0..=day_span)
        .rev()
        .map(|days_ago| {
            let day = now_wib.minus(days_ago.days());
            (day.format("%Y-%m-%d"), day.format("%d %b"))
        })
        .collect();

    (active_period, start_ts, end_ts, days)
}

async fn collect_system_health() -> serde_json::Value {
    let stale_cutoff = laravel::now().minus(1.minutes());
    let base_url = detector_base_url();

    let (db_res, yolo_payload, queue_res, failed_res, setting_res) = tokio::join!(
        db::query!("SELECT 1").scalar::<i64>(),
        probe_detector_health(&base_url),
        db::query!(
            "SELECT COUNT(*) AS pending_jobs, CAST(COALESCE(SUM(CASE WHEN reserved_at IS NULL AND available_at <= {stale_cutoff} THEN 1 ELSE 0 END), 0) AS SIGNED) AS stale_jobs FROM jobs"
        )
        .select_one_as::<QueueCountsRow>(),
        db::query!("SELECT COUNT(*) FROM failed_jobs").scalar::<i64>(),
        NotificationSetting::query().first(),
    );

    let db_ok = db_res.is_ok();
    let yolo_online = yolo_payload.is_some();
    let yolo_model = yolo_payload
        .as_ref()
        .and_then(|p| p["model"].as_str())
        .map(str::to_string);

    let queue_counts = queue_res.ok().flatten();
    let pending_jobs = queue_counts.as_ref().map(|q| q.pending_jobs).unwrap_or(0);
    let stale_jobs = queue_counts.as_ref().map(|q| q.stale_jobs).unwrap_or(0);
    let failed_jobs = failed_res.ok().flatten().unwrap_or(0);
    let queue_status = if stale_jobs > 0 { "stalled" } else { "online" };

    let setting = setting_res.ok().flatten();
    let telegram_creds = actions::telegram::resolve_credentials_from(setting.as_ref());
    let telegram_status = if telegram_creds.is_some() {
        "online"
    } else if setting
        .as_ref()
        .and_then(|s| s.telegram_bot_token.as_deref())
        .map(|v| !v.trim().is_empty())
        .unwrap_or(false)
    {
        "disabled"
    } else {
        "unconfigured"
    };

    let whatsapp_creds = actions::whatsapp::resolve_credentials_from(setting.as_ref());
    let whatsapp_status = if whatsapp_creds.is_some() {
        "online"
    } else if setting
        .as_ref()
        .and_then(|s| s.whatsapp_target.as_deref().or(s.whatsapp_api_token.as_deref()))
        .map(|v| !v.trim().is_empty())
        .unwrap_or(false)
    {
        "disabled"
    } else {
        "unconfigured"
    };

    json!({
        "yolo": {
            "status": if yolo_online { "online" } else { "offline" },
            "model": yolo_model,
        },
        "database": {
            "status": if db_ok { "online" } else { "offline" },
        },
        "queue": {
            "status": queue_status,
            "pending_jobs": pending_jobs,
            "stale_jobs": stale_jobs,
            "failed_jobs": failed_jobs,
        },
        "telegram": {
            "status": telegram_status,
        },
        "whatsapp": {
            "status": whatsapp_status,
            "provider": whatsapp_creds.map(|c| c.provider),
        },
    })
}

#[laravel::auth::page(home)]
pub async fn show(
    Authenticated(user): Authenticated<User>,
    Query(filters): Query<DashboardFilters>,
) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "view_dashboard").await?;

    let _ = actions::fire_alerts::escalate_overdue_alerts().await;

    let (active_period, start_ts, end_ts, trend_days) = resolve_period_range(&filters);

    let pending_fut = FireAlert::query()
        .filter(
            FireAlert::status.eq(AlertStatus::Pending)
                & FireAlert::detected_at.ge(start_ts)
                & FireAlert::detected_at.le(end_ts),
        )
        .with(FireAlert::user)
        .order_by(FireAlert::escalation_level.desc())
        .order_by(FireAlert::detected_at.desc())
        .order_by(FireAlert::id.desc())
        .limit(5)
        .get();

    let period_fut = db::table("fire_alerts")
        .select([
            "status",
            "escalation_level",
            "detected_label",
            "confidence",
            "detected_at",
            "reviewed_at",
        ])
        .filter(col("detected_at").ge(start_ts) & col("detected_at").le(end_ts))
        .order_by(col("detected_at").desc())
        .get::<DashboardAlertRow>();

    let cameras_fut = Camera::query()
        .filter(Camera::is_active.eq(true))
        .order_by(Camera::id.asc())
        .get();

    let health_fut = async { Ok::<_, laravel::Error>(collect_system_health().await) };

    let (pending_alerts, period_alerts, cameras, system_health) =
        tokio::try_join!(pending_fut, period_fut, cameras_fut, health_fut)?;

    let mut total_count = 0_u64;
    let mut pending_count = 0_u64;
    let mut escalated_count = 0_u64;
    let mut confirmed_fire_count = 0_u64;
    let mut false_alarm_count = 0_u64;
    let mut resolved_count = 0_u64;

    let mut fire_count = 0_u64;
    let mut smoke_count = 0_u64;
    let mut fire_conf_sum = 0.0_f64;
    let mut smoke_conf_sum = 0.0_f64;

    let mut response_durations_sec: Vec<i64> = Vec::new();
    let mut daily_map: HashMap<String, DayBucket> = HashMap::new();
    let mut false_alarm_hours = [0_u64; 24];

    for alert in &period_alerts {
        total_count += 1;
        match alert.status {
            AlertStatus::Pending => {
                pending_count += 1;
                if alert.escalation_level > 0 {
                    escalated_count += 1;
                }
            }
            AlertStatus::ConfirmedFire => confirmed_fire_count += 1,
            AlertStatus::FalseAlarm => false_alarm_count += 1,
            AlertStatus::Resolved => resolved_count += 1,
        }

        if alert.detected_label.eq_ignore_ascii_case("smoke") {
            smoke_count += 1;
            smoke_conf_sum += alert.confidence;
        } else {
            fire_count += 1;
            fire_conf_sum += alert.confidence;
        }

        if let Some(reviewed_at) = alert.reviewed_at {
            let diff_sec = (reviewed_at.as_second() - alert.detected_at.as_second()).max(0);
            response_durations_sec.push(diff_sec);
        }

        if let Ok(local_dt) = alert.detected_at.in_tz("Asia/Jakarta") {
            let date_key = local_dt.format("%Y-%m-%d");
            let entry = daily_map.entry(date_key).or_default();
            entry.total += 1;
            match alert.status {
                AlertStatus::ConfirmedFire | AlertStatus::Resolved => entry.confirmed_fire += 1,
                AlertStatus::FalseAlarm => entry.false_alarm += 1,
                AlertStatus::Pending => entry.pending += 1,
            }

            if alert.status == AlertStatus::FalseAlarm {
                let hour = usize::try_from(local_dt.hour()).unwrap_or(0).min(23);
                false_alarm_hours[hour] += 1;
            }
        }
    }

    let stats = json!({
        "total": total_count,
        "pending": pending_count,
        "escalated": escalated_count,
        "confirmed_fire": confirmed_fire_count,
        "false_alarm": false_alarm_count,
        "resolved": resolved_count,
    });

    let reviewed_count = response_durations_sec.len();
    let (average_seconds, fastest_seconds, slowest_seconds) = if reviewed_count > 0 {
        let sum: i64 = response_durations_sec.iter().sum();
        let min = *response_durations_sec.iter().min().unwrap_or(&0);
        let max = *response_durations_sec.iter().max().unwrap_or(&0);
        (
            Some(sum / i64::try_from(reviewed_count).unwrap_or(1)),
            Some(min),
            Some(max),
        )
    } else {
        (None, None, None)
    };

    let daily_trend: Vec<serde_json::Value> = trend_days
        .iter()
        .map(|(key, label)| {
            let bucket = daily_map.get(key);
            json!({
                "date": key,
                "label": label,
                "total": bucket.map(|b| b.total).unwrap_or(0),
                "confirmed_fire": bucket.map(|b| b.confirmed_fire).unwrap_or(0),
                "false_alarm": bucket.map(|b| b.false_alarm).unwrap_or(0),
                "pending": bucket.map(|b| b.pending).unwrap_or(0),
            })
        })
        .collect();

    let peak_false_alarm_hour = false_alarm_hours
        .iter()
        .enumerate()
        .max_by_key(|(_, count)| *count)
        .filter(|(_, count)| **count > 0)
        .map(|(hour, _)| hour);

    let false_alarm_by_hour: Vec<serde_json::Value> = false_alarm_hours
        .iter()
        .enumerate()
        .map(|(hour, count)| {
            json!({
                "hour": format!("{hour:02}:00"),
                "count": count,
            })
        })
        .collect();

    let detection_breakdown = json!({
        "fire_count": fire_count,
        "smoke_count": smoke_count,
        "fire_avg_confidence": if fire_count > 0 { Some((fire_conf_sum / fire_count as f64 * 10.0).round() / 10.0) } else { None },
        "smoke_avg_confidence": if smoke_count > 0 { Some((smoke_conf_sum / smoke_count as f64 * 10.0).round() / 10.0) } else { None },
        "overall_avg_confidence": if total_count > 0 { Some(((fire_conf_sum + smoke_conf_sum) / total_count as f64 * 10.0).round() / 10.0) } else { None },
    });

    let analytics = json!({
        "response_stats": {
            "average_seconds": average_seconds,
            "fastest_seconds": fastest_seconds,
            "slowest_seconds": slowest_seconds,
            "reviewed_count": reviewed_count,
        },
        "daily_trend": daily_trend,
        "false_alarm_by_hour": false_alarm_by_hour,
        "peak_false_alarm_hour": peak_false_alarm_hour,
        "detection_breakdown": detection_breakdown,
    });

    let active_filters = json!({
        "period": active_period,
        "date_from": filters.date_from.unwrap_or_default(),
        "date_to": filters.date_to.unwrap_or_default(),
    });

    Ok(inertia::render(
        "Dashboard",
        props! {
            user,
            stats,
            pending_alerts,
            analytics,
            cameras,
            system_health,
            filters => active_filters,
        },
    ))
}
