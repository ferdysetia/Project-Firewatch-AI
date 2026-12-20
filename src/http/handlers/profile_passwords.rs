use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::prelude::*;

use crate::models::User;

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProfilePassword {
    #[validate(required, current_password)]
    pub current_password: Password,
    #[validate(required, password, confirmed)]
    pub password: Password,
}

/// Update the authenticated user's password and log out other active devices.
pub async fn update(auth: Auth<User>, Valid(form): Valid<UpdateProfilePassword>) -> laravel::Result<Redirect> {
    auth.update_password(&form.password).await?;

    Ok(Redirect::back().with("status", "Kata sandi Anda berhasil diperbarui."))
}
