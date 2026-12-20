use laravel::auth::Authenticated;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::json;

use crate::models::{ALL_PERMISSIONS, ApprovalStatus, Role, User, UserPolicy};

#[laravel::input]
#[validate(authorize(UserPolicy::manage))]
pub struct StoreManagedUser {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, unique(User::email))]
    pub email: String,
    #[validate(required, password, confirmed)]
    pub password: Password,
    #[validate(required)]
    pub role_id: u64,
}

#[laravel::input]
#[validate(authorize(UserPolicy::manage))]
pub struct UpdateManagedUser {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(password, confirmed)]
    pub password: Option<Password>,
    #[validate(required)]
    pub role_id: u64,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(UserPolicy::manage, ()).await?;

    let users = User::query().with(User::role).order_by(User::id.asc()).get().await?;

    let roles = Role::query().order_by(Role::id.asc()).get().await?;
    let role_summaries: Vec<serde_json::Value> = roles
        .into_iter()
        .map(|role| {
            let users_count = users.iter().filter(|u| u.role_id == Some(role.id)).count();
            json!({
                "id": role.id,
                "name": role.name,
                "slug": role.slug,
                "description": role.description,
                "permissions": role.permissions,
                "is_system": role.is_system,
                "users_count": users_count,
                "created_at": role.created_at,
                "updated_at": role.updated_at,
            })
        })
        .collect();

    Ok(inertia::render(
        "Users/Index",
        props! {
            users,
            roles => role_summaries,
            permissionCatalog => ALL_PERMISSIONS,
        },
    ))
}

pub async fn store(
    Authenticated(actor): Authenticated<User>,
    Valid(form): Valid<StoreManagedUser>,
) -> laravel::Result<Redirect> {
    let Some(role) = Role::find(form.role_id).await? else {
        invalid!(role_id => "Role yang dipilih tidak ditemukan.");
    };

    create!(User {
        name: form.name.trim(),
        email: &form.email,
        email_verified_at: Some(laravel::now()),
        role_id: Some(role.id),
        approval_status: ApprovalStatus::Approved,
        approved_by: Some(actor.id),
        approved_at: Some(laravel::now().timestamp()),
        password: &form.password,
    })
    .await?;

    Ok(Redirect::back().with("status", "Pengguna baru berhasil ditambahkan."))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut target: User,
    Valid(form): Valid<UpdateManagedUser>,
) -> laravel::Result<Redirect> {
    let email_taken = User::query()
        .filter(User::email.eq(&form.email) & User::id.ne(target.id))
        .exists()
        .await?;
    if email_taken {
        invalid!(email => "Email ini sudah digunakan oleh pengguna lain.");
    }

    let Some(role) = Role::find(form.role_id).await? else {
        invalid!(role_id => "Role yang dipilih tidak ditemukan.");
    };

    if actor.id == target.id && !role.permissions.0.iter().any(|perm| perm == "manage_users") {
        invalid!(
            role_id => "Anda tidak dapat mengubah role akun Anda sendiri ke role tanpa hak akses manajemen pengguna."
        );
    }

    let trimmed_name = form.name.trim().to_string();
    match form.password {
        Some(new_password) => {
            update!(target {
                name: &trimmed_name,
                email: &form.email,
                role_id: Some(role.id),
                password: &new_password,
            })
            .await?;
        }
        None => {
            update!(target {
                name: &trimmed_name,
                email: &form.email,
                role_id: Some(role.id),
            })
            .await?;
        }
    }

    Ok(Redirect::back().with("status", "Data pengguna berhasil diperbarui."))
}

pub async fn destroy(Authenticated(actor): Authenticated<User>, target: User) -> laravel::Result<Redirect> {
    actor.authorize(UserPolicy::delete, &target).await?;

    target.delete().await?;

    Ok(Redirect::back().with("status", "Pengguna berhasil dihapus dari sistem."))
}
