use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{AlertStatus, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum DeletionScope {
    Single,
    Selected,
    All,
}

#[model]
pub struct FireAlertDeletionLog {
    pub id: u64,
    pub original_alert_id: u64,
    pub deleted_by: Option<u64>,
    pub deleted_by_name: String,
    pub deleted_by_email: String,
    pub reported_by_name: Option<String>,
    pub camera_label: String,
    pub detected_label: String,
    pub alert_status: AlertStatus,
    pub confidence: f64,
    pub snapshot_path: String,
    pub snapshot_sha256: Option<String>,
    pub detected_at: Timestamp,
    pub deletion_scope: DeletionScope,
    pub deletion_reason: Option<String>,
    pub deleted_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to(foreign_key = "deleted_by")]
    pub actor: BelongsTo<Option<User>>,
}
