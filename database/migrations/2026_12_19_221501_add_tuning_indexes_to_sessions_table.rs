use laravel::db::Connection;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    if !db.schema().has_index("sessions", ["user_id", "last_activity"]).await? {
        db.schema()
            .alter("sessions", |table| {
                table.index(["user_id", "last_activity"]);
            })
            .await?;
    }

    Ok(())
}
