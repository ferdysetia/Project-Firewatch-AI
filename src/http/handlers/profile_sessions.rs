use laravel::auth::Authenticated;
use laravel::db;
use laravel::prelude::*;

use crate::models::User;

/// Terminate a single active session belonging to the authenticated user (except current session).
pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    Params(session_id): Params<String>,
    session: Session,
) -> laravel::Result<Redirect> {
    let current_session_id = session.id();
    if session_id == current_session_id {
        return Ok(Redirect::back().with(
            "status",
            "Gunakan tombol Keluar untuk mengakhiri sesi perangkat yang sedang Anda gunakan.",
        ));
    }

    let user_id = user.id as i64;
    db::query!("DELETE FROM sessions WHERE id = {session_id} AND user_id = {user_id}")
        .delete()
        .await?;

    Ok(Redirect::back().with("status", "Sesi perangkat yang dipilih telah diputuskan."))
}

/// Terminate all other active sessions belonging to the authenticated user.
pub async fn destroy_others(Authenticated(user): Authenticated<User>, session: Session) -> laravel::Result<Redirect> {
    let current_session_id = session.id();
    let user_id = user.id as i64;

    db::query!("DELETE FROM sessions WHERE user_id = {user_id} AND id != {current_session_id}")
        .delete()
        .await?;

    Ok(Redirect::back().with("status", "Seluruh sesi aktif pada perangkat lain telah diputuskan."))
}
