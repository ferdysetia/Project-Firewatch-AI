use app::models::{Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn default_locale_is_indonesian_and_supported_locales_are_shared(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Welcome")
        .equals("locale", "id")
        .has("supportedLocales");
}

#[laravel::test]
async fn guest_can_switch_locale_in_session_and_rejects_invalid_locale(app: Application) {
    // Switch to Japanese via form post
    let ja_response = app.post("/locale").form([("locale", "ja")]).await;
    ja_response.assert_redirect();

    app.get("/login")
        .with_cookies_from(&ja_response)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login")
        .equals("locale", "ja");

    // Switch to English via JSON request while keeping session cookies
    let en_response = app
        .post("/locale")
        .with_cookies_from(&ja_response)
        .json(serde_json::json!({ "locale": "en" }))
        .await;
    en_response.assert_ok().assert_json_path("locale", "en");

    app.get("/")
        .with_cookies_from(&en_response)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("locale", "en");

    // Unsupported locale returns validation error
    app.post("/locale")
        .form([("locale", "fr")])
        .await
        .assert_invalid(&["locale"]);
}

#[laravel::test]
async fn authenticated_user_locale_persists_in_database(app: Application) -> laravel::Result<()> {
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    let user = create!(User::factory().with_role(&operator_role) {
        email: "kenji@plant.co.jp",
        password: "Password123!",
        locale: "id",
    })
    .await?;

    app.post("/locale")
        .acting_as(&user)
        .json(serde_json::json!({ "locale": "ja" }))
        .await
        .assert_ok()
        .assert_json_path("locale", "ja");

    let refreshed = User::find_or_fail(user.id).await?;
    assert_eq!(refreshed.locale, "ja");

    Ok(())
}

#[laravel::test]
async fn login_syncs_saved_user_locale_to_session(app: Application) -> laravel::Result<()> {
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    create!(User::factory().with_role(&operator_role) {
        email: "haruto@plant.co.jp",
        password: "Password123!",
        locale: "ja",
    })
    .await?;

    let login_response = app
        .post("/login")
        .form([("email", "haruto@plant.co.jp"), ("password", "Password123!")])
        .await;
    login_response.assert_redirect_to("/dashboard");

    app.get("/dashboard")
        .with_cookies_from(&login_response)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .equals("locale", "ja");

    Ok(())
}

#[laravel::test]
async fn registration_inherits_active_session_locale(app: Application) -> laravel::Result<()> {
    let locale_response = app.post("/locale").form([("locale", "en")]).await;
    locale_response.assert_redirect();

    app.post("/register")
        .with_cookies_from(&locale_response)
        .form([
            ("name", "Akira Tanaka"),
            ("email", "akira@plant.co.jp"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated();

    let created = User::query()
        .filter(User::email.eq("akira@plant.co.jp"))
        .first_or_fail()
        .await?;
    assert_eq!(created.locale, "en");

    Ok(())
}
