use laravel::db::Connection;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    if !db.schema().has_column("users", "department").await? {
        db.schema()
            .alter("users", |table| {
                table.string("department").nullable();
            })
            .await?;
    }

    if !db.schema().has_column("users", "job_title").await? {
        db.schema()
            .alter("users", |table| {
                table.string("job_title").nullable();
            })
            .await?;
    }

    if !db.schema().has_column("users", "last_login_at").await? {
        db.schema()
            .alter("users", |table| {
                table.timestamp("last_login_at").nullable();
            })
            .await?;
    }

    if !db.schema().has_column("users", "last_login_ip").await? {
        db.schema()
            .alter("users", |table| {
                table.string("last_login_ip").length(45).nullable();
            })
            .await?;
    }

    if !db.schema().has_column("users", "last_login_user_agent").await? {
        db.schema()
            .alter("users", |table| {
                table.text("last_login_user_agent").nullable();
            })
            .await?;
    }

    Ok(())
}
