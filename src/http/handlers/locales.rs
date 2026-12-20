use laravel::auth::Auth;
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::{ValidRequest, invalid};
use serde_json::json;

use crate::models::User;

pub const DEFAULT_LOCALE: &str = "id";
pub const SUPPORTED_LOCALES: [&str; 3] = ["id", "en", "ja"];

pub fn normalize_locale(value: &str) -> Option<&'static str> {
    match value.trim().to_lowercase().as_str() {
        "id" | "id-id" => Some("id"),
        "en" | "en-us" | "en-gb" => Some("en"),
        "ja" | "jp" | "ja-jp" => Some("ja"),
        _ => None,
    }
}

#[laravel::input]
#[validate(anyone)]
pub struct UpdateLocale {
    #[validate(required, max_length(10))]
    pub locale: String,
}

/// Persist the user's preferred interface language in session and, when signed in, on the User record.
pub async fn update(
    auth: Auth<User>,
    session: Session,
    input: ValidRequest<UpdateLocale>,
) -> laravel::Result<Response> {
    let (form, request) = input.into_parts();
    let Some(locale) = normalize_locale(&form.locale) else {
        invalid!(locale => "Bahasa yang dipilih tidak valid. Pilih id, en, atau ja.");
    };

    session.put("locale", locale);

    if let Some(mut user) = auth.user().await?
        && user.locale != locale
    {
        update!(user { locale: locale }).await?;
    }

    if request.wants_json() {
        return Ok(laravel::prelude::Json(json!({ "locale": locale })).into_response());
    }

    Ok(Redirect::back().into_response())
}
