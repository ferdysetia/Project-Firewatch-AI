use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("fire_alerts", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("camera_label").default("Webcam Laptop");
            table.string("detected_label").default("fire");
            table.string("status").default("pending");
            table.double("confidence");
            table.string("snapshot_path");
            table.json("bounding_box").nullable();
            table.timestamp("detected_at");
            table
                .foreign_id("reviewed_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp("reviewed_at").nullable();
            table.text("resolution_notes").nullable();
            table.timestamps();

            table.index(["status", "detected_at"]);
        })
        .await
}
