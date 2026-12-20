use laravel::auth::Authenticated;
use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::invalid;
use serde::Serialize;

use crate::models::{ALL_PERMISSIONS, User};
use crate::support::{capitalize_words, clean_capitalized_opt};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProfile {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, unique(User::email, ignore = user))]
    pub email: String,
    #[validate(max_length(100))]
    pub department: Option<String>,
    #[validate(max_length(100))]
    pub job_title: Option<String>,
}

#[derive(Serialize)]
pub struct ActiveSessionItem {
    pub id: String,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub device_label: String,
    pub last_activity: Timestamp,
    pub is_current: bool,
}

fn summarize_user_agent(user_agent: Option<&str>) -> String {
    let Some(ua) = user_agent.map(str::trim).filter(|s| !s.is_empty()) else {
        return "Perangkat Tidak Dikenal".to_string();
    };
    let lower = ua.to_lowercase();

    let browser = if lower.contains("edg/") {
        "Microsoft Edge"
    } else if lower.contains("opr/") || lower.contains("opera") {
        "Opera"
    } else if lower.contains("chrome/") && !lower.contains("edg/") {
        "Google Chrome"
    } else if lower.contains("firefox/") {
        "Mozilla Firefox"
    } else if lower.contains("safari/") && !lower.contains("chrome/") {
        "Safari"
    } else if lower.contains("curl/") {
        "cURL Client"
    } else {
        "Browser Web"
    };

    let os = if lower.contains("windows") {
        "Windows"
    } else if lower.contains("android") {
        "Android"
    } else if lower.contains("iphone") || lower.contains("ipad") {
        "iOS"
    } else if lower.contains("mac os x") || lower.contains("macintosh") {
        "macOS"
    } else if lower.contains("linux") {
        "Linux"
    } else {
        "Perangkat Lain"
    };

    format!("{browser} di {os}")
}

/// Show the authenticated user's profile, role, active permissions, login info, and active sessions.
pub async fn edit(
    Authenticated(user): Authenticated<User>,
    session: Session,
    request: Request,
) -> laravel::Result<Page> {
    let role = user.resolved_role().await?;
    let permissions = user.permissions().await?;
    let current_session_id = session.id();
    let user_id = user.id as i64;
    let active_cutoff: Timestamp = laravel::now().minus(120.minutes()).into();

    let session_rows = db::query!(
        "SELECT id, ip_address, user_agent, last_activity
         FROM sessions
         WHERE user_id = {user_id} AND last_activity >= {active_cutoff}
         ORDER BY last_activity DESC"
    )
    .select()
    .await
    .unwrap_or_default();

    let mut active_sessions = Vec::with_capacity(session_rows.len() + 1);
    let mut has_current = false;

    for row in session_rows {
        let Ok(id) = row.try_get::<String>("id") else {
            continue;
        };
        let ip_address: Option<String> = row.try_get("ip_address").ok().flatten();
        let user_agent: Option<String> = row.try_get("user_agent").ok().flatten();
        let last_activity: Timestamp = row
            .try_get::<Timestamp>("last_activity")
            .unwrap_or_else(|_| laravel::now().into());
        let is_current = id == current_session_id;
        if is_current {
            has_current = true;
        }
        let device_label = summarize_user_agent(user_agent.as_deref());

        active_sessions.push(ActiveSessionItem {
            id,
            ip_address,
            user_agent,
            device_label,
            last_activity,
            is_current,
        });
    }

    if !has_current {
        let req_ua = request
            .header("user-agent")
            .map(|ua| ua.trim().to_string())
            .filter(|ua| !ua.is_empty());
        let device_label = summarize_user_agent(req_ua.as_deref());
        active_sessions.insert(
            0,
            ActiveSessionItem {
                id: current_session_id,
                ip_address: Some(request.ip().to_string()),
                user_agent: req_ua,
                device_label,
                last_activity: laravel::now().into(),
                is_current: true,
            },
        );
    }

    let last_login_device = summarize_user_agent(user.last_login_user_agent.as_deref());

    Ok(inertia::render(
        "Profile/Edit",
        props! {
            profileUser => user,
            role,
            permissions,
            permissionCatalog => ALL_PERMISSIONS,
            activeSessions => active_sessions,
            lastLoginDevice => last_login_device,
        },
    ))
}

/// Update the authenticated user's profile fields (name, email, department, and job title).
pub async fn update(
    Authenticated(mut user): Authenticated<User>,
    Valid(form): Valid<UpdateProfile>,
) -> laravel::Result<Redirect> {
    let capitalized_name = capitalize_words(&form.name);
    if capitalized_name.is_empty() {
        invalid!(name => "Nama lengkap wajib diisi.");
    }

    let department = clean_capitalized_opt(form.department);
    let job_title = clean_capitalized_opt(form.job_title);

    update!(user {
        name: &capitalized_name,
        email: &form.email,
        department,
        job_title,
    })
    .await?;

    Ok(Redirect::back().with("status", "Informasi profil Anda berhasil diperbarui."))
}
