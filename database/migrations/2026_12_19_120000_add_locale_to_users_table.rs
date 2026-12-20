use laravel::db::Connection;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    if !db.schema().has_column("users", "locale").await? {
        db.schema()
            .alter("users", |table| {
                table.string("locale").length(8).default("id");
            })
            .await?;
    }

    Ok(())
}
