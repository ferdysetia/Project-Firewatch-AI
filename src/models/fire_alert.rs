use laravel::auth::policy;
use laravel::db::{self, Json};
use laravel::model::{BelongsTo, Draft, Faker, Hooks, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::User;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum AlertStatus {
    Pending,
    ConfirmedFire,
    FalseAlarm,
    Resolved,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct BoundingBox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FrameDetectionItem {
    pub label: String,
    pub confidence: f64,
    pub bbox: Option<BoundingBox>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct DetectedFrame {
    pub frame: u32,
    pub detections: Vec<FrameDetectionItem>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SopStep {
    pub id: String,
    pub label: String,
    pub completed: bool,
    pub completed_at: Option<String>,
    pub completed_by: Option<String>,
}

pub fn default_sop_checklist() -> Vec<SopStep> {
    vec![
        SopStep {
            id: "power_off".to_string(),
            label: "Matikan MCB / sumber listrik di area terdampak".to_string(),
            completed: false,
            completed_at: None,
            completed_by: None,
        },
        SopStep {
            id: "evacuate".to_string(),
            label: "Evakuasi penghuni dan amankan jarak aman dari titik api".to_string(),
            completed: false,
            completed_at: None,
            completed_by: None,
        },
        SopStep {
            id: "use_apar".to_string(),
            label: "Gunakan APAR atau pemadam terdekat jika situasi masih aman".to_string(),
            completed: false,
            completed_at: None,
            completed_by: None,
        },
        SopStep {
            id: "call_firefighters".to_string(),
            label: "Hubungi Pemadam Kebakaran (113) / tim keamanan gedung".to_string(),
            completed: false,
            completed_at: None,
            completed_by: None,
        },
    ]
}

#[model(route_key = "slug", hooks)]
pub struct FireAlert {
    pub id: u64,
    pub user_id: u64,
    #[default]
    pub slug: String,
    #[default]
    pub camera_label: String,
    #[default]
    pub detected_label: String,
    #[default]
    pub status: AlertStatus,
    pub confidence: f64,
    pub snapshot_path: String,
    pub snapshot_sha256: Option<String>,
    pub bounding_box: Option<BoundingBox>,
    pub detected_frames: Option<Json<Vec<DetectedFrame>>>,
    pub detected_at: Timestamp,
    #[default]
    pub escalation_level: i32,
    pub escalated_at: Option<Timestamp>,
    pub sop_checklist: Option<Json<Vec<SopStep>>>,
    pub reviewed_by: Option<u64>,
    pub reviewed_at: Option<Timestamp>,
    pub resolution_notes: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
    #[belongs_to(foreign_key = "reviewed_by")]
    pub reviewer: BelongsTo<Option<User>>,
}

pub fn format_alert_slug_base(detected_at: &Timestamp) -> String {
    detected_at
        .in_tz("Asia/Jakarta")
        .map(|dt| dt.format("%Y-%m-%d-%H-%M-%S"))
        .unwrap_or_else(|_| {
            detected_at
                .to_string()
                .chars()
                .take(19)
                .map(|c| if c == 'T' || c == ':' { '-' } else { c })
                .collect()
        })
}

async fn unique_alert_slug(detected_at: &Timestamp) -> laravel::Result<String> {
    let base = format_alert_slug_base(detected_at);
    if !FireAlert::query().filter(FireAlert::slug.eq(&base)).exists().await? {
        return Ok(base);
    }

    for suffix in 2..=999_u32 {
        let candidate = format!("{base}-{suffix}");
        if !FireAlert::query()
            .filter(FireAlert::slug.eq(&candidate))
            .exists()
            .await?
        {
            return Ok(candidate);
        }
    }

    Ok(format!("{base}-{}", laravel::now().millisecond()))
}

impl Hooks for FireAlert {
    async fn creating(alert: &mut Draft<Self>) -> laravel::Result<()> {
        let has_slug = alert.get(FireAlert::slug).is_some_and(|value| !value.trim().is_empty());

        if !has_slug {
            let detected_at: Timestamp = alert
                .get(FireAlert::detected_at)
                .cloned()
                .unwrap_or_else(|| laravel::now().into());
            let slug = unique_alert_slug(&detected_at).await?;
            alert.set(FireAlert::slug, slug);
        }

        Ok(())
    }
}

pub struct FireAlertPolicy;

#[policy]
impl FireAlertPolicy {
    pub fn view(_user: &User, _alert: &FireAlert) -> bool {
        true
    }

    pub fn review(_user: &User, _alert: &FireAlert) -> bool {
        true
    }
}

#[factory(FireAlert)]
pub struct FireAlertFactory;

impl FireAlertFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<FireAlert> {
        create!(FireAlert {
            user: User::factory(),
            camera_label: "Webcam Laptop",
            detected_label: "fire",
            status: AlertStatus::Pending,
            confidence: fake.float(60.0..98.0),
            snapshot_path: "fire-alerts/sample.jpg",
            detected_at: laravel::now(),
        })
    }

    pub fn confirmed_fire(self) -> Self {
        self.state(|alert, _| alert.status(AlertStatus::ConfirmedFire).reviewed_at(laravel::now()))
    }

    pub fn false_alarm(self) -> Self {
        self.state(|alert, _| alert.status(AlertStatus::FalseAlarm).reviewed_at(laravel::now()))
    }
}
