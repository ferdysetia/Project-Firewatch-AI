use app::models::{Role, User};
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_are_redirected_from_profile_routes(app: Application) {
    app.get("/profile").await.assert_redirect_to("/login");
    app.post("/profile").await.assert_redirect_to("/login");
    app.patch("/profile").await.assert_redirect_to("/login");
    app.post("/profile/password").await.assert_redirect_to("/login");
    app.put("/profile/password").await.assert_redirect_to("/login");
    app.delete("/profile/sessions").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn authenticated_user_can_view_profile_role_and_permissions(app: Application) -> laravel::Result<()> {
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    let user = User::factory().with_role(&operator_role).create().await?;

    app.get("/profile")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Profile/Edit")
        .has("profileUser")
        .has("role")
        .has("permissions")
        .has("permissionCatalog")
        .has("activeSessions")
        .has("lastLoginDevice");

    assert_eq!(
        user.resolved_role().await?.map(|r| r.name).as_deref(),
        Some("Operator Keamanan")
    );
    assert!(user.has_permission("view_dashboard").await?);

    Ok(())
}

#[laravel::test]
async fn authenticated_user_can_update_name_and_email(app: Application) -> laravel::Result<()> {
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    let user = create!(User::factory().with_role(&operator_role) {
        name: "Andi Operator",
        email: "andi@pabrik.id",
    })
    .await?;

    let other_user = create!(User::factory().with_role(&operator_role) {
        name: "Siti Petugas",
        email: "siti@pabrik.id",
    })
    .await?;

    // Updating name, department, and job title while keeping own email succeeds and capitalizes fields.
    app.post("/profile")
        .acting_as(&user)
        .form([
            ("name", "andi wijaya"),
            ("email", "andi@pabrik.id"),
            ("department", "produksi elektronik"),
            ("job_title", "supervisor shift"),
        ])
        .await
        .assert_redirect()
        .assert_valid(&["name", "email", "department", "job_title"]);

    let updated = User::find_or_fail(user.id).await?;
    assert_eq!(updated.name, "Andi Wijaya");
    assert_eq!(updated.email, "andi@pabrik.id");
    assert_eq!(updated.department.as_deref(), Some("Produksi Elektronik"));
    assert_eq!(updated.job_title.as_deref(), Some("Supervisor Shift"));

    // Updating email to a unique email (normalized lowercase) succeeds.
    app.patch("/profile")
        .acting_as(&updated)
        .form([("name", "Andi Wijaya"), ("email", "ANDI.WIJAYA@PABRIK.ID")])
        .await
        .assert_redirect()
        .assert_valid(&["name", "email"]);

    let updated_email = User::find_or_fail(user.id).await?;
    assert_eq!(updated_email.email, "andi.wijaya@pabrik.id");

    // Updating email to another user's email fails validation.
    app.post("/profile")
        .acting_as(&updated_email)
        .form([("name", "Andi Wijaya"), ("email", other_user.email.as_str())])
        .await
        .assert_invalid(&["email"]);

    let unchanged = User::find_or_fail(user.id).await?;
    assert_eq!(unchanged.email, "andi.wijaya@pabrik.id");

    Ok(())
}

#[laravel::test]
async fn authenticated_user_can_update_password_with_valid_current_password(app: Application) -> laravel::Result<()> {
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    let user = create!(User::factory().with_role(&operator_role) {
        email: "budi.profil@pabrik.id",
        password: "OldPassword123!",
    })
    .await?;

    // Wrong current_password is rejected.
    app.post("/profile/password")
        .acting_as(&user)
        .form([
            ("current_password", "WrongPassword123!"),
            ("password", "NewPassword123!"),
            ("password_confirmation", "NewPassword123!"),
        ])
        .await
        .assert_invalid(&["current_password"]);

    // Valid current_password and matching confirmation updates password.
    app.put("/profile/password")
        .acting_as(&user)
        .form([
            ("current_password", "OldPassword123!"),
            ("password", "NewPassword123!"),
            ("password_confirmation", "NewPassword123!"),
        ])
        .await
        .assert_redirect()
        .assert_valid(&["current_password", "password"]);

    // User can authenticate with the new password and login metadata is recorded.
    app.post("/login")
        .header(
            "user-agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0",
        )
        .form([("email", user.email.as_str()), ("password", "NewPassword123!")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    let logged_in_user = User::find_or_fail(user.id).await?;
    assert!(logged_in_user.last_login_at.is_some());
    assert!(logged_in_user.last_login_ip.is_some());
    assert!(
        logged_in_user
            .last_login_user_agent
            .as_deref()
            .is_some_and(|ua| ua.contains("Chrome/131"))
    );

    Ok(())
}

#[laravel::test]
async fn user_can_revoke_other_active_sessions(app: Application) -> laravel::Result<()> {
    let operator_role = Role::query()
        .filter(Role::slug.eq("operator-keamanan"))
        .first_or_fail()
        .await?;

    let user = User::factory().with_role(&operator_role).create().await?;
    let other_user = User::factory().with_role(&operator_role).create().await?;
    let now: laravel::time::Timestamp = laravel::now().into();
    let empty_payload = "{}";
    let user_id = user.id as i64;
    let other_user_id = other_user.id as i64;

    db::query!(
        "INSERT INTO sessions (id, user_id, ip_address, user_agent, payload, last_activity)
         VALUES ('sess-other-1', {user_id}, '10.10.1.25', 'Firefox/130.0', {empty_payload}, {now}),
                ('sess-other-2', {user_id}, '10.10.1.26', 'Edge/130.0', {empty_payload}, {now}),
                ('sess-foreign', {other_user_id}, '10.10.1.99', 'Chrome/130.0', {empty_payload}, {now})"
    )
    .insert()
    .await?;

    // Revoking one specific session removes only that session.
    app.delete("/profile/sessions/sess-other-1")
        .acting_as(&user)
        .await
        .assert_redirect();

    let count_one = db::query!("SELECT COUNT(*) FROM sessions WHERE id = 'sess-other-1'")
        .scalar::<i64>()
        .await?
        .unwrap_or(0);
    assert_eq!(count_one, 0);

    // Revoking all other sessions removes remaining sessions for this user, leaving other users intact.
    app.delete("/profile/sessions").acting_as(&user).await.assert_redirect();

    let remaining_own = db::query!("SELECT COUNT(*) FROM sessions WHERE id = 'sess-other-2'")
        .scalar::<i64>()
        .await?
        .unwrap_or(0);
    let remaining_foreign = db::query!("SELECT COUNT(*) FROM sessions WHERE id = 'sess-foreign'")
        .scalar::<i64>()
        .await?
        .unwrap_or(0);
    assert_eq!(remaining_own, 0);
    assert_eq!(remaining_foreign, 1);

    Ok(())
}
