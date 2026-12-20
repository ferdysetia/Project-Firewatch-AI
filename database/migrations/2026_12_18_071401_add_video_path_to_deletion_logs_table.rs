use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("fire_alert_deletion_logs", |table| {
            table.string("video_path").nullable();
        })
        .await
}
