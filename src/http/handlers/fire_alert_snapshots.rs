use laravel::auth::Authenticated;
use laravel::prelude::*;
use laravel::storage::{self, FileResponse};

use crate::models::{FireAlert, User, UserPolicy};

pub async fn show(Authenticated(user): Authenticated<User>, alert: FireAlert) -> laravel::Result<FileResponse> {
    user.authorize(UserPolicy::permit, "view_alerts").await?;

    storage::response(&alert.snapshot_path)
}
