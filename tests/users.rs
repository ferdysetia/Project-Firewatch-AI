use app::models::{FireAlert, Role, User};
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_cannot_access_user_and_role_management(app: Application) -> laravel::Result<()> {
    app.get("/access-control").await.assert_redirect_to("/login");
    app.post("/users").await.assert_redirect_to("/login");
    app.post("/roles").await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn admin_can_manage_users_roles_and_granular_permissions(app: Application) -> laravel::Result<()> {
    let admin_role = Role::query()
        .filter(Role::slug.eq("administrator"))
        .first_or_fail()
        .await?;

    let admin = User::factory().with_role(&admin_role).create().await?;

    // Admin can view /access-control
    app.get("/access-control")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Users/Index")
        .has("users")
        .has("roles")
        .has("permissionCatalog");

    // Admin creates a custom role with specific permissions
    app.post("/roles")
        .acting_as(&admin)
        .json(json!({
            "name": "Petugas Shift Malam",
            "description": "Hanya boleh memantau monitor dan melihat riwayat alert.",
            "permissions": ["view_dashboard", "view_monitor", "view_alerts"]
        }))
        .await
        .assert_redirect();

    let custom_role = Role::query()
        .filter(Role::slug.eq("petugas-shift-malam"))
        .first_or_fail()
        .await?;
    assert_eq!(custom_role.name, "Petugas Shift Malam");
    assert_eq!(
        custom_role.permissions.0,
        vec![
            "view_dashboard".to_string(),
            "view_monitor".to_string(),
            "view_alerts".to_string()
        ]
    );

    // Admin creates a new user assigned to the custom role
    app.post("/users")
        .acting_as(&admin)
        .form([
            ("name", "Budi Santoso"),
            ("email", "budi@pabrik.id"),
            ("password", "Rahasia123!"),
            ("password_confirmation", "Rahasia123!"),
            ("role_id", custom_role.id.to_string().as_str()),
        ])
        .await
        .assert_redirect();

    let created_user = User::query()
        .filter(User::email.eq("budi@pabrik.id"))
        .first_or_fail()
        .await?;
    assert_eq!(created_user.name, "Budi Santoso");
    assert_eq!(created_user.role_id, Some(custom_role.id));

    // Role cannot be deleted while still assigned to a user
    app.delete(format!("/roles/{}", custom_role.id))
        .acting_as(&admin)
        .await
        .assert_redirect();
    app.assert_model_exists(&custom_role).await;

    // Restricted user can access allowed routes, and gets 403 on unauthorized routes
    let alert = FireAlert::factory().for_(FireAlert::user, &admin).create().await?;

    app.get("/dashboard").acting_as(&created_user).await.assert_ok();
    app.get("/live-monitor").acting_as(&created_user).await.assert_ok();
    app.get("/fire-alerts").acting_as(&created_user).await.assert_ok();

    app.get("/access-control")
        .acting_as(&created_user)
        .await
        .assert_status(403);
    app.get("/camera-profiles")
        .acting_as(&created_user)
        .await
        .assert_status(403);
    app.get("/audit-logs").acting_as(&created_user).await.assert_status(403);
    app.get("/integrations/telegram")
        .acting_as(&created_user)
        .await
        .assert_status(403);
    app.delete(format!("/fire-alerts/{}", alert.slug))
        .acting_as(&created_user)
        .await
        .assert_status(403);

    // Admin updates custom role permissions to also allow review_alerts
    app.post(format!("/roles/{}", custom_role.id))
        .acting_as(&admin)
        .json(json!({
            "name": "Petugas Shift Malam Senior",
            "description": "Dapat memantau dan menindaklanjuti alert.",
            "permissions": ["view_dashboard", "view_monitor", "view_alerts", "review_alerts"]
        }))
        .await
        .assert_redirect();

    app.post(format!("/fire-alerts/{}/review", alert.slug))
        .acting_as(&created_user)
        .form([("status", "false_alarm")])
        .await
        .assert_redirect();

    // Admin edits the user's name & email (without changing password)
    app.post(format!("/users/{}", created_user.id))
        .acting_as(&admin)
        .form([
            ("name", "Budi Santoso Updated"),
            ("email", "budi.baru@pabrik.id"),
            ("role_id", custom_role.id.to_string().as_str()),
        ])
        .await
        .assert_redirect();

    let updated_user = User::find_or_fail(created_user.id).await?;
    assert_eq!(updated_user.name, "Budi Santoso Updated");
    assert_eq!(updated_user.email, "budi.baru@pabrik.id");

    // Admin cannot delete themselves
    app.delete(format!("/users/{}", admin.id))
        .acting_as(&admin)
        .await
        .assert_status(403);

    // Admin deletes the created user, then deletes the unused custom role
    app.delete(format!("/users/{}", updated_user.id))
        .acting_as(&admin)
        .await
        .assert_redirect();
    app.assert_model_missing(&updated_user).await;

    let refreshed_role = Role::find_or_fail(custom_role.id).await?;
    app.delete(format!("/roles/{}", refreshed_role.id))
        .acting_as(&admin)
        .await
        .assert_redirect();
    app.assert_model_missing(&refreshed_role).await;

    // Verify a freshly created custom role with only view_dashboard cannot create users
    let viewer_role = create!(Role {
        name: "Viewer",
        slug: "viewer",
        description: Some("Read only dashboard".to_string()),
        permissions: db::Json(vec!["view_dashboard".to_string()]),
        is_system: false,
    })
    .await?;
    let viewer = User::factory().with_role(&viewer_role).create().await?;
    app.post("/users")
        .acting_as(&viewer)
        .form([
            ("name", "Unauthorized"),
            ("email", "unauth@pabrik.id"),
            ("password", "Password123!"),
            ("password_confirmation", "Password123!"),
            ("role_id", viewer_role.id.to_string().as_str()),
        ])
        .await
        .assert_status(403);

    Ok(())
}
