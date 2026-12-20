use app::models::{ApprovalStatus, Role, User};
use laravel::auth::ResetPasswordEmail;
use laravel::mail;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_can_view_login_register_and_forgot_password_pages(app: Application) {
    app.get("/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Login");

    app.get("/register")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Register");

    app.get("/forgot-password")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/ForgotPassword");
}

#[laravel::test]
async fn guests_are_redirected_from_dashboard_to_login(app: Application) {
    app.get("/dashboard").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn users_can_register(app: Application) -> laravel::Result<()> {
    let response = app
        .post("/register")
        .form([
            ("name", "Test User"),
            ("email", "test@example.com"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await;

    response.assert_redirect_to("/dashboard").assert_authenticated();

    let user = User::query()
        .filter(User::email.eq("test@example.com"))
        .first_or_fail()
        .await?;

    assert_eq!(user.name, "Test User");

    Ok(())
}

#[laravel::test]
async fn users_can_log_in_with_valid_credentials(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password" }).await?;

    let response = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;

    response.assert_redirect_to("/dashboard").assert_authenticated_as(&user);

    app.get("/dashboard")
        .with_cookies_from(&response)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard");

    Ok(())
}

#[laravel::test]
async fn users_cannot_log_in_with_invalid_password(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password" }).await?;

    let response = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "wrong-password")])
        .await;

    response.assert_guest().assert_invalid(&["email"]);

    Ok(())
}

#[laravel::test]
async fn authenticated_users_are_redirected_from_guest_pages(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/login")
        .acting_as(&user)
        .await
        .assert_redirect_to("/dashboard");

    app.get("/register")
        .acting_as(&user)
        .await
        .assert_redirect_to("/dashboard");

    app.get("/forgot-password")
        .acting_as(&user)
        .await
        .assert_redirect_to("/dashboard");

    Ok(())
}

#[laravel::test]
async fn users_can_log_out(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    let response = app.post("/logout").acting_as(&user).await;

    response.assert_redirect_to("/").assert_guest();

    Ok(())
}

#[laravel::test]
async fn login_always_redirects_directly_to_dashboard(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { password: "password" }).await?;

    let guest_attempt = app.get("/live-monitor").await;
    guest_attempt.assert_redirect_to("/login");

    app.post("/login")
        .with_cookies_from(&guest_attempt)
        .form([("email", user.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn users_can_reset_their_password_via_forgot_password_flow(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let user = create!(User::factory() { password: "old-password" }).await?;

    let forgot_page = app.get("/forgot-password").await;
    forgot_page.assert_ok();

    app.post("/forgot-password")
        .with_cookies_from(&forgot_page)
        .form([("email", user.email.as_str())])
        .await
        .assert_redirect_to("/forgot-password");

    let emails = mail.queued::<ResetPasswordEmail>();
    assert_eq!(emails.len(), 1);
    let token = emails[0].mailable().token.clone();

    let encoded_email = user.email.replace('@', "%40");
    let reset_response = app.get(format!("/reset-password/{token}?email={encoded_email}")).await;
    let reset_page = reset_response.assert_ok().assert_inertia();
    reset_page.component("Auth/ResetPassword");
    assert_eq!(reset_page.prop("tokenValid").and_then(|v| v.as_bool()), Some(true));

    app.post("/reset-password")
        .form([
            ("token", token.as_str()),
            ("email", user.email.as_str()),
            ("password", "NewSecurePass123!"),
            ("password_confirmation", "NewSecurePass123!"),
        ])
        .await
        .assert_redirect_to("/login");

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "NewSecurePass123!")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn invalid_reset_token_renders_reset_page_as_invalid(app: Application) -> laravel::Result<()> {
    let response = app.get("/reset-password/invalid-token?email=user@example.com").await;
    let page = response.assert_ok().assert_inertia();
    page.component("Auth/ResetPassword");
    assert_eq!(page.prop("tokenValid").and_then(|v| v.as_bool()), Some(false));

    Ok(())
}

#[laravel::test]
async fn newly_registered_users_require_admin_approval_and_can_login_after_approved(
    app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    let register_response = app
        .post("/register")
        .form([
            ("name", "rina kurnia"),
            ("email", "rina@pabrik.co.id"),
            ("department", "ehs & safety"),
            ("job_title", "safety officer"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await;

    register_response.assert_redirect_to("/login").assert_guest();

    let registered = User::query()
        .filter(User::email.eq("rina@pabrik.co.id"))
        .first_or_fail()
        .await?;
    assert_eq!(registered.name, "Rina Kurnia");
    assert_eq!(registered.department.as_deref(), Some("Ehs & Safety"));
    assert_eq!(registered.job_title.as_deref(), Some("Safety Officer"));
    assert_eq!(registered.approval_status, ApprovalStatus::Pending);

    // Pending user cannot log in before admin approval
    app.post("/login")
        .form([("email", "rina@pabrik.co.id"), ("password", "Password123!")])
        .await
        .assert_guest()
        .assert_invalid(&["approval"]);

    // Non-admin / unauthorized user cannot approve? Verified via UserPolicy::manage; admin approves cleanly:
    app.post(format!("/users/{}/approval", registered.id))
        .acting_as(&admin)
        .form([
            ("decision", "approve"),
            ("role_id", operator_role.id.to_string().as_str()),
        ])
        .await
        .assert_redirect();

    let approved = User::find_or_fail(registered.id).await?;
    assert_eq!(approved.approval_status, ApprovalStatus::Approved);
    assert_eq!(approved.approved_by, Some(admin.id));
    assert!(approved.approved_at.is_some());

    // Approved user can log in immediately
    app.post("/login")
        .form([("email", "rina@pabrik.co.id"), ("password", "Password123!")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&approved);

    Ok(())
}

#[laravel::test]
async fn rejected_users_see_admin_reason_and_cannot_login(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;

    app.post("/register")
        .form([
            ("name", "Dodi Pratama"),
            ("email", "dodi@pabrik.co.id"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
        ])
        .await
        .assert_redirect_to("/login")
        .assert_guest();

    let pending_user = User::query()
        .filter(User::email.eq("dodi@pabrik.co.id"))
        .first_or_fail()
        .await?;

    // Rejecting without reason fails validation
    app.post(format!("/users/{}/approval", pending_user.id))
        .acting_as(&admin)
        .form([("decision", "reject"), ("reason", "   ")])
        .await
        .assert_invalid(&["reason"]);

    // Rejecting with reason persists reason and blocks login with reason message
    app.post(format!("/users/{}/approval", pending_user.id))
        .acting_as(&admin)
        .form([
            ("decision", "reject"),
            ("reason", "Data karyawan belum terdaftar di divisi HSE"),
        ])
        .await
        .assert_redirect();

    let rejected = User::find_or_fail(pending_user.id).await?;
    assert_eq!(rejected.approval_status, ApprovalStatus::Rejected);
    assert_eq!(
        rejected.approval_reason.as_deref(),
        Some("Data karyawan belum terdaftar di divisi HSE")
    );

    let login_attempt = app
        .post("/login")
        .header("Accept", "application/json")
        .form([("email", "dodi@pabrik.co.id"), ("password", "Password123!")])
        .await;

    let body = login_attempt.assert_status(422).text();
    assert!(body.contains("Data karyawan belum terdaftar di divisi HSE"));
    assert!(body.contains("hubungi admin terkait"));

    Ok(())
}
