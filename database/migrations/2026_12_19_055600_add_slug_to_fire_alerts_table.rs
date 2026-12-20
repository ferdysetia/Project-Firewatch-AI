use std::collections::HashSet;

use laravel::db::{self, Connection};
use laravel::prelude::*;
use laravel::time::Timestamp;

fn format_slug_base(detected_at: &Timestamp) -> String {
    detected_at
        .in_tz("Asia/Jakarta")
        .map(|dt| dt.format("%Y-%m-%d-%H-%M-%S"))
        .unwrap_or_else(|_| {
            detected_at
                .to_string()
                .chars()
                .take(19)
                .map(|c| if c == 'T' || c == ':' { '-' } else { c })
                .collect()
        })
}

pub async fn migrate(db: &Connection) -> laravel::Result<()> {
    if !db.schema().has_column("fire_alerts", "slug").await? {
        db.schema()
            .alter("fire_alerts", |table| {
                table.string("slug").nullable();
            })
            .await?;
    }

    let rows = db::query!("SELECT id, slug, detected_at FROM fire_alerts ORDER BY id ASC")
        .select()
        .await?;

    let mut used_slugs = HashSet::new();

    for row in rows {
        let id: i64 = row.try_get("id")?;
        let detected_at: Timestamp = row.try_get("detected_at")?;
        let existing_slug: Option<String> = row.try_get("slug").ok().flatten();

        if let Some(slug) = existing_slug.filter(|value| !value.trim().is_empty()) {
            used_slugs.insert(slug);
            continue;
        }

        let base = format_slug_base(&detected_at);
        let mut candidate = base.clone();
        let mut suffix = 2_u32;
        while used_slugs.contains(&candidate) {
            candidate = format!("{base}-{suffix}");
            suffix += 1;
        }
        used_slugs.insert(candidate.clone());

        db::query!("UPDATE fire_alerts SET slug = {candidate} WHERE id = {id}")
            .update()
            .await?;
    }

    db.schema()
        .alter("fire_alerts", |table| {
            table.string("slug").default("").change();
        })
        .await?;

    if !db.schema().has_unique("fire_alerts", ["slug"]).await? {
        db.schema()
            .alter("fire_alerts", |table| {
                table.unique(["slug"]);
            })
            .await?;
    }

    Ok(())
}
