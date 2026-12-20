use laravel::db::{self, Connection};
use serde_json::json;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    if !db.schema().has_table("roles").await? {
        db.schema()
            .create("roles", |table| {
                table.id();
                table.string("name");
                table.string("slug").unique();
                table.string("description").nullable();
                table.json("permissions");
                table.boolean("is_system").default(false);
                table.timestamps();
            })
            .await?;
    }

    if !db.schema().has_column("users", "role_id").await? {
        db.schema()
            .alter("users", |table| {
                table.foreign_id("role_id").nullable().references("roles").null_on_delete();
            })
            .await?;
    }

    let role_count = db::query!("SELECT COUNT(*) FROM roles")
        .scalar::<i64>()
        .await?
        .unwrap_or(0);

    if role_count == 0 {
        let now = laravel::now();

        let admin_perms = json!([
            "view_dashboard",
            "view_monitor",
            "control_yolo_service",
            "view_alerts",
            "review_alerts",
            "manage_sop",
            "delete_alerts",
            "manage_cameras",
            "view_deletion_logs",
            "manage_notifications",
            "manage_users"
        ])
        .to_string();

        let supervisor_perms = json!([
            "view_dashboard",
            "view_monitor",
            "control_yolo_service",
            "view_alerts",
            "review_alerts",
            "manage_sop",
            "delete_alerts",
            "manage_cameras",
            "view_deletion_logs",
            "manage_notifications"
        ])
        .to_string();

        let operator_perms = json!([
            "view_dashboard",
            "view_monitor",
            "view_alerts",
            "review_alerts",
            "manage_sop"
        ])
        .to_string();

        let is_system_role = true;
        let is_custom_role = false;

        let (admin_name, admin_slug, admin_desc) = (
            "Administrator",
            "administrator",
            "Akses penuh ke seluruh fitur sistem, manajemen pengguna, dan pengaturan role.",
        );
        db::query!(
            "INSERT INTO roles (name, slug, description, permissions, is_system, created_at, updated_at)
             VALUES ({admin_name}, {admin_slug}, {admin_desc}, {admin_perms}, {is_system_role}, {now}, {now})"
        )
        .insert()
        .await?;

        let (sup_name, sup_slug, sup_desc) = (
            "Supervisor HSE",
            "supervisor-hse",
            "Mengelola kamera, notifikasi bot, tindak lanjut insiden, dan audit log penghapusan.",
        );
        db::query!(
            "INSERT INTO roles (name, slug, description, permissions, is_system, created_at, updated_at)
             VALUES ({sup_name}, {sup_slug}, {sup_desc}, {supervisor_perms}, {is_custom_role}, {now}, {now})"
        )
        .insert()
        .await?;

        let (op_name, op_slug, op_desc) = (
            "Operator Keamanan",
            "operator-keamanan",
            "Memantau kamera langsung, melihat riwayat alert, melakukan verifikasi, dan mengisi SOP darurat.",
        );
        db::query!(
            "INSERT INTO roles (name, slug, description, permissions, is_system, created_at, updated_at)
             VALUES ({op_name}, {op_slug}, {op_desc}, {operator_perms}, {is_custom_role}, {now}, {now})"
        )
        .insert()
        .await?;
    }

    if let Some(admin_role_id) = db::query!("SELECT id FROM roles WHERE slug = 'administrator' LIMIT 1")
        .scalar::<i64>()
        .await?
    {
        db::query!("UPDATE users SET role_id = {admin_role_id} WHERE role_id IS NULL")
            .update()
            .await?;
    }

    Ok(())
}
