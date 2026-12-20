use laravel::inertia::{self, Props, props};
use laravel::prelude::*;

use serde_json::json;

use crate::http::handlers::locales::{DEFAULT_LOCALE, normalize_locale};
use crate::models::{AlertStatus, ApprovalStatus, FireAlert, User};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let session_locale = request
            .session()
            .ok()
            .and_then(|session| session.get::<String>("locale"))
            .and_then(|val| normalize_locale(&val));

        let active_locale = session_locale
            .or_else(|| user.as_ref().and_then(|u| normalize_locale(&u.locale)))
            .unwrap_or(DEFAULT_LOCALE);

        if session_locale.is_none()
            && let Ok(session) = request.session()
        {
            session.put("locale", active_locale);
        }

        let (pending_alerts_count, pending_approvals_count, role, permissions) = if let Some(ref signed_in) = user {
            let pending_fut = FireAlert::query()
                .filter(FireAlert::status.eq(AlertStatus::Pending))
                .count();
            let role_fut = signed_in.role_and_permissions();
            let (pending, (resolved_role, perms)) = tokio::try_join!(pending_fut, role_fut)?;
            let pending_approvals = if perms.iter().any(|perm| perm == "manage_users") {
                User::query()
                    .filter(User::approval_status.eq(ApprovalStatus::Pending))
                    .count()
                    .await?
            } else {
                0
            };
            (pending, pending_approvals, resolved_role, perms)
        } else {
            (0, 0, None, Vec::new())
        };

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            locale => active_locale,
            supportedLocales => json!([
                { "code": "id", "short": "ID", "label": "Bahasa Indonesia" },
                { "code": "en", "short": "EN", "label": "English" },
                { "code": "ja", "short": "JA", "label": "日本語" }
            ]),
            auth => props! {
                user,
                role,
                permissions,
            },
            pendingAlertsCount => pending_alerts_count,
            pendingApprovalsCount => pending_approvals_count,
        })
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
