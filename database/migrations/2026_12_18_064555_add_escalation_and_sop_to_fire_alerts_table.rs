use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("fire_alerts", |table| {
            table.integer("escalation_level").default(0);
            table.timestamp("escalated_at").nullable();
            table.json("sop_checklist").nullable();
        })
        .await
}
