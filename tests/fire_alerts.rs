use app::actions;
use app::jobs::{EscalatePendingAlert, SendTelegramFireAlert, SendWhatsAppFireAlert};
use app::models::{AlertStatus, Camera, DeletionScope, FireAlert, FireAlertDeletionLog, NotificationSetting, User};
use laravel::http::client::{self, Attachment};
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::{queue, storage};

#[laravel::test]
async fn guests_cannot_access_fire_monitoring_routes(app: Application) -> laravel::Result<()> {
    let alert = FireAlert::factory().create().await?;

    app.get("/live-monitor").await.assert_redirect_to("/login");
    app.get("/fire-alerts").await.assert_redirect_to("/login");
    app.get(format!("/fire-alerts/{}", alert.slug))
        .await
        .assert_redirect_to("/login");
    app.get(format!("/fire-alerts/{}/snapshot", alert.slug))
        .await
        .assert_redirect_to("/login");
    app.get("/audit-logs").await.assert_redirect_to("/login");
    app.post("/fire-detections/service").await.assert_redirect_to("/login");
    app.get("/integrations/whatsapp").await.assert_redirect_to("/login");
    app.get("/camera-profiles").await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn authenticated_users_can_view_monitor_and_alerts(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let alert = FireAlert::factory().for_(FireAlert::user, &user).create().await?;

    app.get("/live-monitor")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Monitor");

    app.get("/fire-alerts")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("FireAlerts/Index");

    app.get(format!("/fire-alerts/{}", alert.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("FireAlerts/Show");

    Ok(())
}

#[laravel::test]
async fn authenticated_users_can_store_fire_alert_with_snapshot(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let queue = queue::fake();
    let user = User::factory().create().await?;

    let frames_json = json!([
        { "frame": 1, "detections": [{ "label": "fire", "confidence": 82.4 }] },
        { "frame": 2, "detections": [{ "label": "fire", "confidence": 86.1 }] },
        {
            "frame": 3,
            "detections": [
                { "label": "fire", "confidence": 88.5 },
                { "label": "smoke", "confidence": 71.0 }
            ]
        }
    ])
    .to_string();

    let response = app
        .post("/fire-alerts")
        .acting_as(&user)
        .header("Accept", "application/json")
        .attach("snapshot", Attachment::fake_image("fire.png", 640, 480))
        .form([
            ("camera_label", "Webcam Laptop"),
            ("detected_label", "fire"),
            ("confidence", "88.5"),
            ("bbox_x", "100"),
            ("bbox_y", "80"),
            ("bbox_width", "120"),
            ("bbox_height", "140"),
            ("detected_frames", frames_json.as_str()),
        ])
        .await;

    response.assert_ok();

    let alert = FireAlert::query()
        .filter(FireAlert::user_id.eq(user.id))
        .first_or_fail()
        .await?;

    assert_eq!(alert.status, AlertStatus::Pending);
    assert_eq!(alert.detected_label, "fire");
    assert_eq!(alert.camera_label, "Webcam Laptop");
    assert!(alert.bounding_box.is_some());
    let frames = alert.detected_frames.as_ref().expect("detected_frames saved");
    assert_eq!(frames.len(), 3);
    assert_eq!(frames[2].detections.len(), 2);
    disk.assert_exists(&alert.snapshot_path).await;

    app.get(format!("/fire-alerts/{}/snapshot", alert.slug))
        .acting_as(&user)
        .await
        .assert_ok();

    queue.assert_pushed_where::<EscalatePendingAlert>(|job| job.alert_id == alert.id);
    queue.assert_pushed_where::<SendTelegramFireAlert>(|job| job.alert_id == alert.id && !job.is_escalation);
    queue.assert_pushed_where::<SendWhatsAppFireAlert>(|job| job.alert_id == alert.id && !job.is_escalation);

    Ok(())
}

#[laravel::test]
async fn users_can_follow_up_and_review_fire_alerts(app: Application) -> laravel::Result<()> {
    let reporter = User::factory().create().await?;
    let reviewer = User::factory().create().await?;
    let alert = FireAlert::factory().for_(FireAlert::user, &reporter).create().await?;

    app.post(format!("/fire-alerts/{}/review", alert.slug))
        .acting_as(&reviewer)
        .form([
            ("status", "confirmed_fire"),
            ("resolution_notes", "Api terkonfirmasi di dapur, sedang dipadamkan."),
        ])
        .await
        .assert_redirect();

    let updated = FireAlert::find_or_fail(alert.id).await?;
    assert_eq!(updated.status, AlertStatus::ConfirmedFire);
    assert_eq!(updated.reviewed_by, Some(reviewer.id));
    assert!(updated.reviewed_at.is_some());
    assert_eq!(
        updated.resolution_notes.as_deref(),
        Some("Api terkonfirmasi di dapur, sedang dipadamkan.")
    );

    app.post(format!("/fire-alerts/{}/review", alert.slug))
        .acting_as(&reviewer)
        .form([("status", "resolved"), ("resolution_notes", "Sudah padam dengan APAR.")])
        .await
        .assert_redirect();

    let resolved = FireAlert::find_or_fail(alert.id).await?;
    assert_eq!(resolved.status, AlertStatus::Resolved);

    let json_alert = FireAlert::factory().for_(FireAlert::user, &reporter).create().await?;

    app.post(format!("/fire-alerts/{}/review", json_alert.slug))
        .acting_as(&reviewer)
        .header("Accept", "application/json")
        .json(json!({
            "status": "false_alarm",
            "resolution_notes": "Ditandai bukan api dari Live Monitor."
        }))
        .await
        .assert_ok()
        .assert_json_path("alert.status", "false_alarm");

    Ok(())
}

#[laravel::test]
async fn invalid_review_status_and_invalid_snapshot_are_rejected(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let alert = FireAlert::factory().for_(FireAlert::user, &user).create().await?;

    app.post(format!("/fire-alerts/{}/review", alert.slug))
        .acting_as(&user)
        .form([("status", "pending")])
        .await
        .assert_invalid(&["status"]);

    app.post("/fire-alerts")
        .acting_as(&user)
        .attach("snapshot", Attachment::fake("not-an-image.txt", 1))
        .form([("detected_label", "fire"), ("confidence", "80")])
        .await
        .assert_invalid(&["snapshot"]);

    Ok(())
}

#[laravel::test]
async fn fire_detection_proxy_forwards_frames_to_yolo_service(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let _fake_http = client::fake().with(
        "127.0.0.1:8001/detect",
        json!({
            "width": 640,
            "height": 480,
            "detections": [
                {
                    "label": "fire",
                    "confidence": 91.2,
                    "bbox": { "x": 50.0, "y": 40.0, "width": 120.0, "height": 150.0 }
                }
            ]
        }),
    );

    app.post("/fire-detections")
        .acting_as(&user)
        .attach("frame", Attachment::fake_image("frame.png", 640, 480))
        .form([("confidence", "0.5")])
        .await
        .assert_ok()
        .assert_json_path("online", true)
        .assert_json_path("detections.0.label", "fire");

    Ok(())
}

#[laravel::test]
async fn authenticated_users_can_check_and_start_yolo_service(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let _fake_http = client::fake().with(
        "127.0.0.1:8001/health",
        json!({
            "status": "ok",
            "model": "fire_smoke_yolov8n.pt",
            "classes": ["smoke", "fire"]
        }),
    );

    app.get("/fire-detections/health")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("online", true)
        .assert_json_path("model", "fire_smoke_yolov8n.pt");

    app.post("/fire-detections/service")
        .acting_as(&user)
        .header("Accept", "application/json")
        .await
        .assert_ok()
        .assert_json_path("online", true)
        .assert_json_path("already_running", true)
        .assert_json_path("model", "fire_smoke_yolov8n.pt");

    Ok(())
}

#[laravel::test]
async fn users_can_delete_single_alert_and_audit_log_records_proof(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let reporter = User::factory().create().await?;
    let deleter = User::factory().create().await?;

    let store_res = app
        .post("/fire-alerts")
        .acting_as(&reporter)
        .header("Accept", "application/json")
        .attach("snapshot", Attachment::fake_image("evidence.png", 640, 480))
        .form([
            ("camera_label", "Kamera Depan"),
            ("detected_label", "fire"),
            ("confidence", "92.0"),
        ])
        .await;
    store_res.assert_ok();

    let alert = FireAlert::query()
        .filter(FireAlert::user_id.eq(reporter.id))
        .first_or_fail()
        .await?;
    disk.assert_exists(&alert.snapshot_path).await;

    app.delete(format!("/fire-alerts/{}", alert.slug))
        .acting_as(&deleter)
        .form([("deletion_reason", "Uji coba sudah selesai")])
        .await
        .assert_redirect_to("/fire-alerts");

    app.assert_model_missing(&alert).await;
    disk.assert_missing(&alert.snapshot_path).await;

    let log = FireAlertDeletionLog::query()
        .filter(FireAlertDeletionLog::original_alert_id.eq(alert.id))
        .first_or_fail()
        .await?;

    assert_eq!(log.deleted_by, Some(deleter.id));
    assert_eq!(log.deleted_by_name, deleter.name);
    assert_eq!(log.deleted_by_email, deleter.email);
    assert_eq!(log.deletion_scope, DeletionScope::Single);
    assert_eq!(log.deletion_reason.as_deref(), Some("Uji coba sudah selesai"));
    assert_eq!(log.snapshot_path, alert.snapshot_path);

    app.get("/audit-logs")
        .acting_as(&deleter)
        .await
        .assert_ok()
        .assert_inertia()
        .component("DeletionLogs/Index");

    Ok(())
}

#[laravel::test]
async fn users_can_bulk_delete_selected_and_all_alerts_with_audit_logs(app: Application) -> laravel::Result<()> {
    let actor = User::factory().create().await?;
    let a1 = FireAlert::factory().for_(FireAlert::user, &actor).create().await?;
    let a2 = FireAlert::factory().for_(FireAlert::user, &actor).create().await?;
    let a3 = FireAlert::factory().for_(FireAlert::user, &actor).create().await?;

    app.post("/fire-alerts/deletions")
        .acting_as(&actor)
        .json(json!({
            "scope": "selected",
            "ids": [a1.id, a2.id],
            "deletion_reason": "Hapus sebagian data latihan"
        }))
        .await
        .assert_redirect();

    app.assert_model_missing(&a1).await;
    app.assert_model_missing(&a2).await;
    app.assert_model_exists(&a3).await;

    let selected_logs = FireAlertDeletionLog::query()
        .filter(FireAlertDeletionLog::deletion_scope.eq(DeletionScope::Selected))
        .count()
        .await?;
    assert_eq!(selected_logs, 2);

    app.post("/fire-alerts/deletions")
        .acting_as(&actor)
        .json(json!({
            "scope": "all",
            "deletion_reason": "Bersihkan semua alert"
        }))
        .await
        .assert_redirect();

    app.assert_model_missing(&a3).await;

    let all_logs = FireAlertDeletionLog::query()
        .filter(FireAlertDeletionLog::deletion_scope.eq(DeletionScope::All))
        .count()
        .await?;
    assert_eq!(all_logs, 1);

    Ok(())
}

#[laravel::test]
async fn overdue_pending_alerts_are_auto_escalated_and_confirmed_fire_runs_sop(
    app: Application,
) -> laravel::Result<()> {
    let user = User::factory().create().await?;
    let alert = FireAlert::factory().for_(FireAlert::user, &user).create().await?;

    // Fresh alert (< 2 minutes) must not escalate yet
    let early = actions::fire_alerts::escalate_if_overdue(alert.id).await?;
    assert!(!early);

    // Travel 3 minutes into the future so the pending alert becomes overdue
    app.travel(3.minutes());

    let escalated = actions::fire_alerts::escalate_if_overdue(alert.id).await?;
    assert!(escalated);

    let updated = FireAlert::find_or_fail(alert.id).await?;
    assert_eq!(updated.escalation_level, 1);
    assert!(updated.escalated_at.is_some());

    // Confirming as real fire automatically initializes the 4-step emergency SOP checklist
    app.post(format!("/fire-alerts/{}/review", alert.slug))
        .acting_as(&user)
        .header("Accept", "application/json")
        .json(json!({
            "status": "confirmed_fire",
            "resolution_notes": "Api nyata di ruang server"
        }))
        .await
        .assert_ok()
        .assert_json_path("alert.sop_checklist.0.id", "power_off");

    // Toggle an SOP step
    app.post(format!("/fire-alerts/{}/sop", alert.slug))
        .acting_as(&user)
        .header("Accept", "application/json")
        .json(json!({
            "step_id": "power_off",
            "completed": true
        }))
        .await
        .assert_ok()
        .assert_json_path("alert.sop_checklist.0.completed", true);

    // Invalid step_id returns validation error
    app.post(format!("/fire-alerts/{}/sop", alert.slug))
        .acting_as(&user)
        .form([("step_id", "non_existent_step"), ("completed", "1")])
        .await
        .assert_invalid(&["step_id"]);

    Ok(())
}

#[laravel::test]
async fn users_can_configure_telegram_and_send_alert_notifications(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let user = User::factory().create().await?;

    app.get("/integrations/telegram")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Settings/Telegram");

    app.post("/settings/telegram")
        .acting_as(&user)
        .form([
            ("telegram_enabled", "1"),
            ("telegram_bot_token", "123456:TEST_TOKEN"),
            ("telegram_chat_id", "99887766"),
            ("notify_on_escalation", "1"),
        ])
        .await
        .assert_redirect();

    let setting = NotificationSetting::query().first_or_fail().await?;
    assert!(setting.telegram_enabled);
    assert_eq!(setting.telegram_chat_id.as_deref(), Some("99887766"));

    let fake_http = client::fake().with("api.telegram.org/*", json!({ "ok": true }));

    app.post("/settings/telegram/test")
        .acting_as(&user)
        .form([("telegram_chat_id", "99887766")])
        .await
        .assert_redirect();

    fake_http.assert_sent_count(1);

    let alert = create!(FireAlert::factory() {
        user: &user,
        snapshot_path: "fire-alerts/test.png",
    })
    .await?;
    storage::put(&alert.snapshot_path, b"fake-jpeg-bytes".to_vec()).await?;
    disk.assert_exists(&alert.snapshot_path).await;

    let sent = actions::telegram::send_alert_notification(alert.id, false).await?;
    assert!(sent);
    fake_http.assert_sent_count(2);

    let message = actions::fire_alerts::format_alert_notification_message(&alert, false);
    assert!(!message.contains('🔥'));
    assert!(!message.contains('🚨'));
    assert!(!message.contains('—'));
    assert!(message.contains("Menunggu Tindak Lanjut"));
    assert!(message.contains(&alert.slug));

    Ok(())
}

#[laravel::test]
async fn users_can_configure_whatsapp_and_send_alert_notifications(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let user = User::factory().create().await?;

    app.get("/integrations/whatsapp")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Settings/WhatsApp");

    app.post("/settings/whatsapp")
        .acting_as(&user)
        .form([
            ("whatsapp_enabled", "1"),
            ("whatsapp_provider", "fonnte"),
            ("whatsapp_api_token", "FONNTE_TEST_TOKEN"),
            ("whatsapp_target", "081234567890"),
            ("whatsapp_notify_on_escalation", "1"),
        ])
        .await
        .assert_redirect();

    let setting = NotificationSetting::query().first_or_fail().await?;
    assert!(setting.whatsapp_enabled);
    assert_eq!(setting.whatsapp_provider, "fonnte");
    assert_eq!(setting.whatsapp_target.as_deref(), Some("081234567890"));

    let fake_http = client::fake()
        .with("api.fonnte.com/*", json!({ "status": true }))
        .with("127.0.0.1:3000/*", json!({ "id": "waha-ok" }));

    app.post("/settings/whatsapp/test")
        .acting_as(&user)
        .form([("whatsapp_provider", "fonnte"), ("whatsapp_target", "081234567890")])
        .await
        .assert_redirect();

    fake_http.assert_sent_count(1);

    let alert = create!(FireAlert::factory() {
        user: &user,
        snapshot_path: "fire-alerts/wa-test.jpg",
    })
    .await?;
    storage::put(&alert.snapshot_path, b"fake-jpeg-bytes".to_vec()).await?;
    disk.assert_exists(&alert.snapshot_path).await;

    let sent = actions::whatsapp::send_alert_notification(alert.id, false).await?;
    assert!(sent);
    fake_http.assert_sent_count(2);

    // Also verify WAHA provider flow
    app.post("/settings/whatsapp")
        .acting_as(&user)
        .form([
            ("whatsapp_enabled", "1"),
            ("whatsapp_provider", "waha"),
            ("whatsapp_api_url", "http://127.0.0.1:3000"),
            ("whatsapp_target", "081234567890"),
            ("whatsapp_session", "default"),
            ("whatsapp_notify_on_escalation", "1"),
        ])
        .await
        .assert_redirect();

    let sent_waha = actions::whatsapp::send_alert_notification(alert.id, true).await?;
    assert!(sent_waha);
    fake_http.assert_sent_count(3);

    Ok(())
}

#[laravel::test]
async fn alerts_support_filtering_and_dashboard_analytics(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let _queue = queue::fake();
    let user = User::factory().create().await?;

    app.post("/fire-alerts")
        .acting_as(&user)
        .header("Accept", "application/json")
        .attach("snapshot", Attachment::fake_image("snap.png", 640, 480))
        .form([
            ("camera_label", "Kamera Gudang"),
            ("detected_label", "fire"),
            ("confidence", "94.5"),
        ])
        .await
        .assert_ok();

    let alert = FireAlert::query()
        .filter(FireAlert::camera_label.eq("Kamera Gudang"))
        .first_or_fail()
        .await?;
    assert!(
        alert.snapshot_path.starts_with("fire-alerts/20") && alert.snapshot_path.contains("_fire_kamera-gudang."),
        "unexpected snapshot path: {}",
        alert.snapshot_path
    );
    let snap_path = alert.snapshot_path.clone();
    let snap_hash = alert.snapshot_sha256.clone().expect("snapshot_sha256 recorded");
    assert_eq!(snap_hash.len(), 64);

    assert!(
        alert.slug.starts_with("20") && alert.slug.len() >= 19,
        "expected timestamp slug, got {}",
        alert.slug
    );

    app.get(format!("/fire-alerts/{}", alert.slug))
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("FireAlerts/Show")
        .equals("integrity.snapshot.status", "verified");

    app.get("/fire-alerts?search=Gudang&sort=highest_confidence")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("FireAlerts/Index");

    app.get("/audit-logs?search=Gudang&sort=oldest")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("DeletionLogs/Index");

    app.get("/dashboard?period=30d")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .has("analytics.detection_breakdown")
        .has("system_health.database")
        .has("system_health.queue")
        .has("cameras")
        .equals("filters.period", "30d");

    app.get("/dashboard?period=today")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .equals("filters.period", "today");

    app.delete(format!("/fire-alerts/{}", alert.slug))
        .acting_as(&user)
        .form([("deletion_reason", "Hapus bukti uji")])
        .await
        .assert_redirect_to("/fire-alerts");

    disk.assert_missing(&snap_path).await;

    let deletion_log = FireAlertDeletionLog::query()
        .filter(FireAlertDeletionLog::original_alert_id.eq(alert.id))
        .first_or_fail()
        .await?;
    assert_eq!(deletion_log.snapshot_sha256.as_deref(), Some(snap_hash.as_str()));

    Ok(())
}

#[laravel::test]
async fn users_can_manage_camera_profiles_and_roi_zones_in_database(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/camera-profiles")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Cameras/Index");

    let roi_json = json!([
        {
            "id": "roi-kompor",
            "label": "Area Kompor",
            "mode": "exclude",
            "x": 0.1,
            "y": 0.2,
            "width": 0.3,
            "height": 0.35
        }
    ])
    .to_string();

    app.post("/cameras")
        .acting_as(&user)
        .header("Accept", "application/json")
        .json(json!({
            "name": "Kamera Dapur Utama",
            "location": "Dapur Katering",
            "floor": "Lantai 1",
            "pic_name": "Sari (K3)",
            "nearest_apar": "APAR CO2 #04",
            "confidence_threshold": 0.6,
            "roi_zones": roi_json,
            "is_active": true
        }))
        .await
        .assert_ok()
        .assert_json_path("camera.name", "Kamera Dapur Utama");

    let camera = Camera::query()
        .filter(Camera::name.eq("Kamera Dapur Utama"))
        .first_or_fail()
        .await?;
    assert_eq!(camera.location.as_deref(), Some("Dapur Katering"));
    assert_eq!(camera.roi_zones.as_ref().map(|z| z.len()), Some(1));

    app.get("/live-monitor")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Monitor")
        .has("cameras");

    app.patch(format!("/cameras/{}", camera.id))
        .acting_as(&user)
        .header("Accept", "application/json")
        .json(json!({
            "name": "Kamera Dapur Direvisi",
            "location": "Dapur Katering",
            "is_active": false
        }))
        .await
        .assert_ok()
        .assert_json_path("camera.name", "Kamera Dapur Direvisi")
        .assert_json_path("camera.is_active", false);

    app.delete(format!("/cameras/{}", camera.id))
        .acting_as(&user)
        .header("Accept", "application/json")
        .await
        .assert_ok()
        .assert_json_path("deleted", true);

    assert!(Camera::find(camera.id).await?.is_none());

    Ok(())
}
