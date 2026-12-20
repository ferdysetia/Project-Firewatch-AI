use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("fire_alert_deletion_logs", |table| {
            table.id();
            table.foreign_id("original_alert_id");
            table
                .foreign_id("deleted_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.string("deleted_by_name");
            table.string("deleted_by_email");
            table.string("reported_by_name").nullable();
            table.string("camera_label");
            table.string("detected_label");
            table.string("alert_status");
            table.double("confidence");
            table.string("snapshot_path");
            table.timestamp("detected_at");
            table.string("deletion_scope");
            table.text("deletion_reason").nullable();
            table.timestamp("deleted_at");
            table.timestamps();

            table.index(["deleted_at"]);
            table.index(["deletion_scope", "deleted_at"]);
        })
        .await
}
