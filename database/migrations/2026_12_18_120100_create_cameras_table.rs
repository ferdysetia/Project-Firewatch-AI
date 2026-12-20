use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("cameras", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("name");
            table.string("location").nullable();
            table.string("floor").nullable();
            table.string("pic_name").nullable();
            table.string("nearest_apar").nullable();
            table.string("device_id").nullable();
            table.string("stream_url").nullable();
            table.double("confidence_threshold").default(0.5);
            table.json("roi_zones").nullable();
            table.boolean("is_active").default(true);
            table.timestamps();

            table.index(["is_active", "id"]);
        })
        .await
}
