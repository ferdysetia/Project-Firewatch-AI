use laravel::db::Connection;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    let add_status = !db.schema().has_column("users", "approval_status").await?;
    let add_reason = !db.schema().has_column("users", "approval_reason").await?;
    let add_approved_by = !db.schema().has_column("users", "approved_by").await?;
    let add_approved_at = !db.schema().has_column("users", "approved_at").await?;

    if add_status || add_reason || add_approved_by || add_approved_at {
        db.schema()
            .alter("users", |table| {
                if add_status {
                    table.string("approval_status").length(20).default("approved");
                    table.index(["approval_status"]);
                }
                if add_reason {
                    table.text("approval_reason").nullable();
                }
                if add_approved_by {
                    table
                        .foreign_id("approved_by")
                        .nullable()
                        .references("users")
                        .null_on_delete();
                }
                if add_approved_at {
                    table.timestamp("approved_at").nullable();
                }
            })
            .await?;
    }

    Ok(())
}
