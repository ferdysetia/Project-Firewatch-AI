use laravel::db::Connection;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    let drop_video_path = db.schema().has_column("fire_alerts", "video_path").await?;
    let drop_video_sha256 = db.schema().has_column("fire_alerts", "video_sha256").await?;

    if drop_video_path || drop_video_sha256 {
        db.schema()
            .alter("fire_alerts", |table| {
                if drop_video_path {
                    table.drop_column("video_path");
                }
                if drop_video_sha256 {
                    table.drop_column("video_sha256");
                }
            })
            .await?;
    }

    Ok(())
}
