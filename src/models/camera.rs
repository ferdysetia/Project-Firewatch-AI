use laravel::auth::policy;
use laravel::db::Json;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::User;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct RoiZone {
    pub id: String,
    pub label: String,
    pub mode: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[model]
pub struct Camera {
    pub id: u64,
    pub user_id: u64,
    pub name: String,
    pub location: Option<String>,
    pub floor: Option<String>,
    pub pic_name: Option<String>,
    pub nearest_apar: Option<String>,
    pub device_id: Option<String>,
    pub stream_url: Option<String>,
    #[default]
    pub confidence_threshold: f64,
    pub roi_zones: Option<Json<Vec<RoiZone>>>,
    #[default]
    pub is_active: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
}

pub struct CameraPolicy;

#[policy]
impl CameraPolicy {
    pub fn view(_user: &User, _camera: &Camera) -> bool {
        true
    }

    pub fn update(_user: &User, _camera: &Camera) -> bool {
        true
    }

    pub fn delete(_user: &User, _camera: &Camera) -> bool {
        true
    }
}

#[factory(Camera)]
pub struct CameraFactory;

impl CameraFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Camera> {
        create!(Camera {
            user: User::factory(),
            name: format!("Kamera {}", fake.float(1.0..99.0) as u32),
            location: Some("Gudang Utama".to_string()),
            floor: Some("Lantai 1".to_string()),
            pic_name: Some("Petugas K3".to_string()),
            nearest_apar: Some("APAR CO2 #01".to_string()),
            confidence_threshold: 0.5,
            is_active: true,
        })
    }
}
