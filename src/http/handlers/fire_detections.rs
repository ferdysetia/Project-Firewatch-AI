use laravel::http::{UploadedFile, client};
use laravel::prelude::*;
use laravel::time::ToSpan;
use serde_json::json;

use crate::actions;
use crate::models::{AlertStatus, FireAlert};

#[laravel::input]
#[validate(authenticated)]
pub struct DetectFrame {
    #[validate(required, image, max_kilobytes(5120))]
    pub frame: UploadedFile,
    pub confidence: Option<f64>,
}

pub(crate) fn detector_base_url() -> String {
    std::env::var("YOLO_DETECTOR_URL").unwrap_or_else(|_| "http://127.0.0.1:8001".to_string())
}

pub(crate) async fn probe_detector_health(base_url: &str) -> Option<serde_json::Value> {
    let url = format!("{}/health", base_url.trim_end_matches('/'));
    match client::get(&url).timeout(4.seconds()).await {
        Ok(response) if response.successful() => {
            Some(response.json::<serde_json::Value>().unwrap_or_else(|_| json!({})))
        }
        _ => None,
    }
}

pub async fn health() -> Json<serde_json::Value> {
    let newly_escalated = actions::fire_alerts::escalate_overdue_alerts().await.unwrap_or(0);

    let escalated_alerts = FireAlert::query()
        .filter(FireAlert::status.eq(AlertStatus::Pending) & FireAlert::escalation_level.gt(0))
        .order_by(FireAlert::detected_at.desc())
        .get()
        .await
        .unwrap_or_default();

    let base_url = detector_base_url();

    match probe_detector_health(&base_url).await {
        Some(payload) => Json(json!({
            "online": true,
            "model": payload["model"],
            "classes": payload["classes"],
            "newly_escalated": newly_escalated,
            "escalated_count": escalated_alerts.len(),
            "escalated_ids": escalated_alerts.iter().map(|a| a.id).collect::<Vec<_>>(),
        })),
        None => Json(json!({
            "online": false,
            "newly_escalated": newly_escalated,
            "escalated_count": escalated_alerts.len(),
            "escalated_ids": escalated_alerts.iter().map(|a| a.id).collect::<Vec<_>>(),
        })),
    }
}

pub async fn store(Valid(form): Valid<DetectFrame>) -> Json<serde_json::Value> {
    let url = format!("{}/detect", detector_base_url().trim_end_matches('/'));
    let conf = form.confidence.unwrap_or(0.45).clamp(0.1, 0.95);

    match client::post(&url)
        .attach("frame", &form.frame)
        .form([("confidence", conf.to_string())])
        .timeout(15.seconds())
        .await
    {
        Ok(response) if response.successful() => {
            let payload = response
                .json::<serde_json::Value>()
                .unwrap_or_else(|_| json!({ "detections": [] }));

            Json(json!({
                "online": true,
                "width": payload["width"],
                "height": payload["height"],
                "detections": payload["detections"],
            }))
        }
        _ => Json(json!({
            "online": false,
            "detections": [],
        })),
    }
}
