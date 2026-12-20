use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::models::{Camera, RoiZone, User, UserPolicy};
use crate::support::trim_opt;

#[laravel::input]
#[validate(authenticated)]
pub struct SaveCamera {
    #[validate(required, max_length(100))]
    pub name: String,
    #[validate(max_length(150))]
    pub location: Option<String>,
    #[validate(max_length(60))]
    pub floor: Option<String>,
    #[validate(max_length(100))]
    pub pic_name: Option<String>,
    #[validate(max_length(120))]
    pub nearest_apar: Option<String>,
    #[validate(max_length(255))]
    pub device_id: Option<String>,
    #[validate(max_length(255))]
    pub stream_url: Option<String>,
    pub confidence_threshold: Option<f64>,
    pub roi_zones: Option<String>,
    pub is_active: Option<bool>,
}

fn parse_roi_zones(raw: Option<&str>) -> Result<Option<db::Json<Vec<RoiZone>>>, &'static str> {
    let Some(text) = raw.map(str::trim).filter(|v| !v.is_empty()) else {
        return Ok(None);
    };

    let zones = serde_json::from_str::<Vec<RoiZone>>(text).map_err(|_| "Format zona ROI tidak valid.")?;
    let sanitized = zones
        .into_iter()
        .map(|z| RoiZone {
            id: if z.id.trim().is_empty() {
                "roi".to_string()
            } else {
                z.id
            },
            label: if z.label.trim().is_empty() {
                "Zona ROI".to_string()
            } else {
                z.label.trim().to_string()
            },
            mode: if z.mode == "exclude" {
                "exclude".to_string()
            } else {
                "include".to_string()
            },
            x: z.x.clamp(0.0, 1.0),
            y: z.y.clamp(0.0, 1.0),
            width: z.width.clamp(0.01, 1.0),
            height: z.height.clamp(0.01, 1.0),
        })
        .collect();

    Ok(Some(db::Json(sanitized)))
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::permit, "manage_cameras").await?;

    let cameras = Camera::query()
        .with(Camera::user)
        .order_by(Camera::is_active.desc())
        .order_by(Camera::id.asc())
        .get()
        .await?;

    Ok(inertia::render("Cameras/Index", props! { cameras }))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    input: ValidRequest<SaveCamera>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::permit, "manage_cameras").await?;

    let (form, request) = input.into_parts();

    let roi_zones = match parse_roi_zones(form.roi_zones.as_deref()) {
        Ok(zones) => zones,
        Err(msg) => invalid!(roi_zones => msg),
    };

    let threshold = form.confidence_threshold.unwrap_or(0.5).clamp(0.1, 0.95);
    let is_active = form.is_active.unwrap_or(true);

    let camera = create!(Camera {
        user: &user,
        name: form.name.trim().to_string(),
        location: trim_opt(form.location),
        floor: trim_opt(form.floor),
        pic_name: trim_opt(form.pic_name),
        nearest_apar: trim_opt(form.nearest_apar),
        device_id: trim_opt(form.device_id),
        stream_url: trim_opt(form.stream_url),
        confidence_threshold: threshold,
        roi_zones,
        is_active,
    })
    .await?;

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({ "camera": camera })).into_response());
    }

    Ok(Redirect::back()
        .with("status", "Profil kamera berhasil disimpan ke database.")
        .into_response())
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut camera: Camera,
    input: ValidRequest<SaveCamera>,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::permit, "manage_cameras").await?;

    let (form, request) = input.into_parts();

    let roi_zones = match form.roi_zones.as_deref() {
        Some(raw) => match parse_roi_zones(Some(raw)) {
            Ok(zones) => zones,
            Err(msg) => invalid!(roi_zones => msg),
        },
        None => camera.roi_zones.clone(),
    };

    let threshold = form
        .confidence_threshold
        .unwrap_or(camera.confidence_threshold)
        .clamp(0.1, 0.95);
    let is_active = form.is_active.unwrap_or(camera.is_active);

    update!(camera {
        name: form.name.trim().to_string(),
        location: trim_opt(form.location),
        floor: trim_opt(form.floor),
        pic_name: trim_opt(form.pic_name),
        nearest_apar: trim_opt(form.nearest_apar),
        device_id: trim_opt(form.device_id),
        stream_url: trim_opt(form.stream_url),
        confidence_threshold: threshold,
        roi_zones,
        is_active,
    })
    .await?;

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({ "camera": camera })).into_response());
    }

    Ok(Redirect::back()
        .with("status", "Profil kamera berhasil diperbarui.")
        .into_response())
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    camera: Camera,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(UserPolicy::permit, "manage_cameras").await?;

    camera.delete().await?;

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({ "deleted": true })).into_response());
    }

    Ok(Redirect::back()
        .with("status", "Profil kamera berhasil dihapus dari database.")
        .into_response())
}
