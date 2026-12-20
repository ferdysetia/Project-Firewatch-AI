use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("notification_settings", |table| {
            table.boolean("whatsapp_enabled").default(false);
            table.string("whatsapp_provider").default("fonnte");
            table.string("whatsapp_api_url").nullable();
            table.string("whatsapp_api_token").nullable();
            table.string("whatsapp_target").nullable();
            table.string("whatsapp_session").nullable();
            table.boolean("whatsapp_notify_on_escalation").default(true);
        })
        .await
}
