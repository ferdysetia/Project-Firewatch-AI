use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::validation::{ValidRequest, invalid};

use crate::http::handlers::dashboard;
use crate::http::handlers::locales::{DEFAULT_LOCALE, normalize_locale};
use crate::models::{ApprovalStatus, User};

#[laravel::input]
#[validate(anyone)]
pub struct LoginForm {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
}

fn invalid_credentials_message(locale: &str) -> &'static str {
    match locale {
        "en" => {
            "Email or password does not match our records. If you still cannot sign in, please contact the relevant administrator."
        }
        "ja" => {
            "メールアドレスまたはパスワードが一致しません。ログインできない場合は担当管理者へお問い合わせください。"
        }
        _ => "Email atau kata sandi tidak sesuai. Jika tetap tidak dapat login, silakan hubungi admin terkait.",
    }
}

fn pending_approval_message(locale: &str) -> &'static str {
    match locale {
        "en" => {
            "Your registration is still awaiting administrator approval. Please try signing in after approval or contact the relevant administrator if you need assistance."
        }
        "ja" => {
            "アカウント登録は管理者の承認待ちです。承認後にログインするか、お急ぎの場合は担当管理者へお問い合わせください。"
        }
        _ => {
            "Akun Anda masih menunggu persetujuan dari admin. Anda baru dapat login setelah akun disetujui; jika membutuhkan bantuan atau belum bisa login, silakan hubungi admin terkait."
        }
    }
}

fn rejected_approval_message(locale: &str, reason: Option<&str>) -> String {
    let cleaned_reason = reason.map(str::trim).filter(|s| !s.is_empty());
    match (locale, cleaned_reason) {
        ("en", Some(reason)) => format!(
            "Login was not approved by the administrator because: {reason}. Please contact the relevant administrator for further assistance."
        ),
        ("en", None) => {
            "Login was not approved by the administrator. Please contact the relevant administrator for further assistance."
                .to_string()
        }
        ("ja", Some(reason)) => format!(
            "管理者によりログインが承認されませんでした（理由: {reason}）。詳細は担当管理者へお問い合わせください。"
        ),
        ("ja", None) => "管理者によりログインが承認されませんでした。詳細は担当管理者へお問い合わせください。".to_string(),
        (_, Some(reason)) => format!(
            "Login tidak disetujui oleh admin dikarenakan {reason}. Jika terdapat kendala atau membutuhkan klarifikasi, silakan hubungi admin terkait."
        ),
        (_, None) => {
            "Login tidak disetujui oleh admin. Silakan hubungi admin terkait untuk informasi lebih lanjut."
                .to_string()
        }
    }
}

#[laravel::auth::page(login)]
pub async fn create() -> Page {
    inertia::render("Auth/Login", props! {})
}

pub async fn store(auth: Auth<User>, session: Session, input: ValidRequest<LoginForm>) -> laravel::Result<Redirect> {
    let (form, request) = input.into_parts();
    let session_locale = session
        .get::<String>("locale")
        .and_then(|val| normalize_locale(&val))
        .unwrap_or(DEFAULT_LOCALE);

    let limit = Limit::per_minute(10);
    let throttle_key = format!("login:{}:{}", request.ip(), form.email);
    rate_limit::check(&throttle_key, limit).await??;

    let Some(mut user) = auth.validate(&form.email, &form.password).await? else {
        rate_limit::hit(&throttle_key, limit).await?;
        invalid!(email => invalid_credentials_message(session_locale));
    };

    let message_locale = normalize_locale(&user.locale).unwrap_or(session_locale);

    match user.approval_status {
        ApprovalStatus::Pending => {
            invalid!("approval" => pending_approval_message(message_locale));
        }
        ApprovalStatus::Rejected => {
            invalid!(
                "approval" => rejected_approval_message(message_locale, user.approval_reason.as_deref())
            );
        }
        ApprovalStatus::Approved => {}
    }

    let _ = rate_limit::clear(&throttle_key).await;
    auth.login(&user).remember(form.remember).await?;

    let login_ip = request.ip().to_string();
    let login_ua = request
        .header("user-agent")
        .map(|ua| ua.trim().to_string())
        .filter(|ua| !ua.is_empty());

    update!(user {
        last_login_at: Some(laravel::now()),
        last_login_ip: Some(login_ip),
        last_login_user_agent: login_ua,
    })
    .await?;

    if let Some(user_locale) = normalize_locale(&user.locale) {
        session.put("locale", user_locale);
    }

    Ok(redirect!(dashboard::show))
}

pub async fn destroy(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;

    inertia.clear_history();

    Ok(Redirect::to("/"))
}
