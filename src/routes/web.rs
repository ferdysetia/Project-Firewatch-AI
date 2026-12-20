use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::LimitUploads;
use laravel::prelude::*;

use crate::http::handlers::{
    about, cameras, dashboard, deletion_logs, fire_alert_deletions, fire_alert_reviews, fire_alert_snapshots,
    fire_alert_sops, fire_alerts, fire_detections, locales, monitor, passwords, profile_passwords, profile_sessions,
    profiles, registrations, roles, sessions, telegram_settings, user_approvals, users, welcome, whatsapp_settings,
    yolo_service,
};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);
    route.get("/about", about::show);
    route.post("/locale", locales::update);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", sessions::create);
        route.post("/login", sessions::store);
        route.get("/register", registrations::create);
        route.post("/register", registrations::store);
        route.get("/forgot-password", passwords::show_forgot_password);
        route.post("/forgot-password", passwords::send_reset_link);
        route.get("/reset-password/{token}", passwords::show_reset_password);
        route.post("/reset-password", passwords::reset_password);
    });

    route.middleware(Authenticate).group(|route| {
        route.get("/dashboard", dashboard::show);
        route.get("/live-monitor", monitor::show);
        route.get("/camera-profiles", cameras::index);
        route.post("/cameras", cameras::store);
        route.post("/cameras/{camera}", cameras::update);
        route.patch("/cameras/{camera}", cameras::update);
        route.delete("/cameras/{camera}", cameras::destroy);
        route.get("/fire-detections/health", fire_detections::health);
        route.post("/fire-detections/service", yolo_service::store);
        route.post("/fire-detections", fire_detections::store);

        route.get("/fire-alerts", fire_alerts::index);
        route
            .post("/fire-alerts", fire_alerts::store)
            .middleware(LimitUploads::megabytes(32));
        route.post("/fire-alerts/deletions", fire_alert_deletions::store);
        route.get("/fire-alerts/{fire_alert}", fire_alerts::show);
        route.delete("/fire-alerts/{fire_alert}", fire_alerts::destroy);
        route.post("/fire-alerts/{fire_alert}/review", fire_alert_reviews::store);
        route.post("/fire-alerts/{fire_alert}/sop", fire_alert_sops::store);
        route.get("/fire-alerts/{fire_alert}/snapshot", fire_alert_snapshots::show);

        route.get("/audit-logs", deletion_logs::index);

        route.get("/integrations/telegram", telegram_settings::edit);
        route.post("/settings/telegram", telegram_settings::update);
        route.post("/settings/telegram/test", telegram_settings::test);

        route.get("/integrations/whatsapp", whatsapp_settings::edit);
        route.post("/settings/whatsapp", whatsapp_settings::update);
        route.post("/settings/whatsapp/test", whatsapp_settings::test);

        route.get("/access-control", users::index);
        route.post("/users", users::store);
        route.post("/users/{user}", users::update);
        route.patch("/users/{user}", users::update);
        route.post("/users/{user}/approval", user_approvals::update);
        route.patch("/users/{user}/approval", user_approvals::update);
        route.delete("/users/{user}", users::destroy);

        route.post("/roles", roles::store);
        route.post("/roles/{role}", roles::update);
        route.patch("/roles/{role}", roles::update);
        route.delete("/roles/{role}", roles::destroy);

        route.get("/profile", profiles::edit);
        route.post("/profile", profiles::update);
        route.patch("/profile", profiles::update);
        route.post("/profile/password", profile_passwords::update);
        route.put("/profile/password", profile_passwords::update);
        route.delete("/profile/sessions", profile_sessions::destroy_others);
        route.delete("/profile/sessions/{session_id}", profile_sessions::destroy);

        route.post("/logout", sessions::destroy);
    });

    route.fallback(async || laravel::abort(404));
}
