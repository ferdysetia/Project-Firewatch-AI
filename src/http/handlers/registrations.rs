use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::ValidRequest;

use crate::http::handlers::dashboard;
use crate::http::handlers::locales::{DEFAULT_LOCALE, normalize_locale};
use crate::models::{ApprovalStatus, Role, User};
use crate::support::{capitalize_words, clean_capitalized_opt};

#[laravel::input]
#[validate(anyone)]
pub struct RegisterForm {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, unique(User::email))]
    pub email: String,
    #[validate(max_length(100))]
    pub department: Option<String>,
    #[validate(max_length(100))]
    pub job_title: Option<String>,
    #[validate(required, password, confirmed)]
    pub password: Password,
}

pub async fn create() -> Page {
    inertia::render("Auth/Register", props! {})
}

pub async fn store(auth: Auth<User>, session: Session, input: ValidRequest<RegisterForm>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let active_locale = session
        .get::<String>("locale")
        .and_then(|val| normalize_locale(&val))
        .unwrap_or(DEFAULT_LOCALE);

    let existing_users = User::query().count().await?;
    let is_bootstrap_admin = existing_users == 0;
    let target_slug = if is_bootstrap_admin {
        "administrator"
    } else {
        "operator-keamanan"
    };
    let assigned_role = Role::query().filter(Role::slug.eq(target_slug)).first().await?;

    let display_name = capitalize_words(&form.name);
    let department = clean_capitalized_opt(form.department);
    let job_title = clean_capitalized_opt(form.job_title);

    if is_bootstrap_admin {
        let login_ip = request.ip().to_string();
        let login_ua = request
            .header("user-agent")
            .map(|ua| ua.trim().to_string())
            .filter(|ua| !ua.is_empty());

        let user = create!(User {
            name: &display_name,
            email: &form.email,
            department,
            job_title,
            locale: active_locale,
            role_id: assigned_role.map(|r| r.id),
            approval_status: ApprovalStatus::Approved,
            approved_at: Some(laravel::now().timestamp()),
            last_login_at: Some(laravel::now()),
            last_login_ip: Some(login_ip),
            last_login_user_agent: login_ua,
            password: &form.password,
        })
        .await?;

        auth.login(&user).await?;

        return Ok(redirect!(dashboard::show));
    }

    create!(User {
        name: &display_name,
        email: &form.email,
        department,
        job_title,
        locale: active_locale,
        role_id: assigned_role.map(|r| r.id),
        approval_status: ApprovalStatus::Pending,
        password: &form.password,
    })
    .await?;

    Ok(Redirect::to("/login").with(
        "status",
        "Pendaftaran akun berhasil dikirim dan menunggu persetujuan admin. Anda dapat login setelah disetujui; jika mengalami kendala login, silakan hubungi admin terkait.",
    ))
}
