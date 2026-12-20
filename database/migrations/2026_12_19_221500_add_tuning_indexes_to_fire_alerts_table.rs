use laravel::db::Connection;

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    let add_detected_at = !db.schema().has_index("fire_alerts", ["detected_at"]).await?;
    let add_escalation_queue = !db
        .schema()
        .has_index("fire_alerts", ["status", "escalation_level", "detected_at"])
        .await?;
    let add_confidence = !db.schema().has_index("fire_alerts", ["confidence"]).await?;

    if add_detected_at || add_escalation_queue || add_confidence {
        db.schema()
            .alter("fire_alerts", |table| {
                if add_detected_at {
                    table.index(["detected_at"]);
                }
                if add_escalation_queue {
                    table.index(["status", "escalation_level", "detected_at"]);
                }
                if add_confidence {
                    table.index(["confidence"]);
                }
            })
            .await?;
    }

    Ok(())
}
