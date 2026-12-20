use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("fire_alerts", |table| {
            table.json("detected_frames").nullable();
        })
        .await
}
