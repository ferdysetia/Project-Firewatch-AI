use laravel::db::{self, col, values};
use laravel::prelude::*;
use laravel::storage;
use laravel::time::{Dates, Timestamp};

use crate::jobs::{SendTelegramFireAlert, SendWhatsAppFireAlert};
use crate::models::{AlertStatus, DeletionScope, FireAlert, User};
use crate::support::trim_opt;

pub const ESCALATION_DELAY_MINUTES: i64 = 2;

pub async fn dispatch_notifications(alert_id: u64, is_escalation: bool) -> laravel::Result<()> {
    SendTelegramFireAlert {
        alert_id,
        is_escalation,
    }
    .dispatch()
    .await?;

    SendWhatsAppFireAlert {
        alert_id,
        is_escalation,
    }
    .dispatch()
    .await?;

    Ok(())
}

async fn claim_and_dispatch_escalation(
    alert_id: u64,
    escalated_at: &Timestamp,
    cutoff: &Timestamp,
) -> laravel::Result<bool> {
    let affected = db::table("fire_alerts")
        .filter(
            col("id").eq(alert_id)
                & col("status").eq(AlertStatus::Pending)
                & col("escalation_level").eq(0_i32)
                & col("detected_at").le(*cutoff),
        )
        .update(values! {
            escalation_level: 1_i32,
            escalated_at: *escalated_at,
            updated_at: *escalated_at,
        })
        .await?;

    if affected == 0 {
        return Ok(false);
    }

    dispatch_notifications(alert_id, true).await?;
    Ok(true)
}

pub async fn escalate_if_overdue(alert_id: u64) -> laravel::Result<bool> {
    let now_dt = laravel::now();
    let now = now_dt.timestamp();
    let cutoff = now_dt.minus(ESCALATION_DELAY_MINUTES.minutes()).timestamp();
    claim_and_dispatch_escalation(alert_id, &now, &cutoff).await
}

pub async fn escalate_overdue_alerts() -> laravel::Result<usize> {
    let now_dt = laravel::now();
    let now = now_dt.timestamp();
    let cutoff = now_dt.minus(ESCALATION_DELAY_MINUTES.minutes()).timestamp();

    let overdue_ids: Vec<u64> = db::table("fire_alerts")
        .filter(
            col("status").eq(AlertStatus::Pending) & col("escalation_level").eq(0_i32) & col("detected_at").le(cutoff),
        )
        .order_by(col("id").asc())
        .limit(200)
        .pluck("id")
        .await?;

    if overdue_ids.is_empty() {
        return Ok(0);
    }

    let mut escalated = 0_usize;
    for alert_id in overdue_ids {
        if claim_and_dispatch_escalation(alert_id, &now, &cutoff).await? {
            escalated += 1;
        }
    }

    Ok(escalated)
}

pub async fn delete_alerts(
    actor: &User,
    alerts: Vec<FireAlert>,
    scope: DeletionScope,
    reason: Option<String>,
) -> laravel::Result<usize> {
    if alerts.is_empty() {
        return Ok(0);
    }

    let deletion_reason = trim_opt(reason);
    let deleted_at = laravel::now().timestamp();
    let count = alerts.len();
    let alert_ids: Vec<u64> = alerts.iter().map(|alert| alert.id).collect();
    let media_paths: Vec<String> = alerts.iter().map(|alert| alert.snapshot_path.clone()).collect();

    db::transaction(async |_| {
        for chunk in alerts.chunks(250) {
            let rows: Vec<_> = chunk
                .iter()
                .map(|alert| {
                    let reported_by_name = alert.user.try_loaded().map(|user| user.name.clone());
                    values! {
                        original_alert_id: alert.id,
                        deleted_by: Some(actor.id),
                        deleted_by_name: &actor.name,
                        deleted_by_email: &actor.email,
                        reported_by_name: reported_by_name,
                        camera_label: &alert.camera_label,
                        detected_label: &alert.detected_label,
                        alert_status: alert.status,
                        confidence: alert.confidence,
                        snapshot_path: &alert.snapshot_path,
                        snapshot_sha256: alert.snapshot_sha256.clone(),
                        detected_at: alert.detected_at,
                        deletion_scope: scope,
                        deletion_reason: deletion_reason.clone(),
                        deleted_at: deleted_at,
                        created_at: deleted_at,
                        updated_at: deleted_at,
                    }
                })
                .collect();

            db::table("fire_alert_deletion_logs").insert(rows).await?;
        }

        FireAlert::query()
            .filter(FireAlert::id.is_in(alert_ids.clone()))
            .delete()
            .await?;

        Ok(())
    })
    .await?;

    for path in media_paths {
        let _ = storage::delete(&path).await;
    }

    Ok(count)
}

pub fn format_alert_notification_message(alert: &FireAlert, is_escalation: bool) -> String {
    let detected_wib = alert
        .detected_at
        .in_tz("Asia/Jakarta")
        .map(|dt| dt.format("%d %b %Y %H:%M:%S WIB"))
        .unwrap_or_else(|_| alert.detected_at.to_string());

    let app_config = laravel::config();
    let app_url = app_config.app.url.trim_end_matches('/');
    let detail_url = format!("{app_url}/fire-alerts/{}", alert.slug);

    let detection_name = match alert.detected_label.to_lowercase().as_str() {
        "fire" => "Api",
        "smoke" => "Asap",
        _ => alert.detected_label.as_str(),
    };

    let status_label = match alert.status {
        AlertStatus::Pending => "Menunggu Tindak Lanjut",
        AlertStatus::ConfirmedFire => "Api Beneran (Terkonfirmasi)",
        AlertStatus::FalseAlarm => "Bukan Api (False Alarm)",
        AlertStatus::Resolved => "Selesai Ditangani",
    };

    let (header, cta) = if is_escalation {
        (
            "[FireWatch AI] Eskalasi Kritis (>2 Menit Belum Ditindaklanjuti)",
            "Mohon segera lakukan verifikasi dan tindak lanjut melalui tautan berikut:",
        )
    } else {
        (
            "[FireWatch AI] Laporan Deteksi Dini Kebakaran",
            "Tindak lanjuti insiden melalui tautan berikut:",
        )
    };

    format!(
        "{header}\n\nKode Insiden: {}\nLokasi Kamera: {}\nHasil Deteksi: {detection_name} ({:.1}%)\nWaktu Deteksi: {}\nStatus: {status_label}\n\n{cta}\n{detail_url}",
        alert.slug, alert.camera_label, alert.confidence, detected_wib
    )
}
