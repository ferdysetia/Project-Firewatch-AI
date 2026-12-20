use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("notification_settings", |table| {
            table.id();
            table.boolean("telegram_enabled").default(false);
            table.string("telegram_bot_token").nullable();
            table.string("telegram_chat_id").nullable();
            table.boolean("notify_on_escalation").default(true);
            table.timestamps();
        })
        .await
}
