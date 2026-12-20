use laravel::auth::Authenticated;
use laravel::db;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::models::{Role, RolePolicy, User, is_valid_permission, slugify_role_name};
use crate::support::trim_opt;

#[laravel::input]
#[validate(authorize(RolePolicy::manage))]
pub struct SaveRole {
    #[validate(required, max_length(100))]
    pub name: String,
    #[validate(max_length(255))]
    pub description: Option<String>,
    pub permissions: Vec<String>,
}

fn sanitize_permissions(raw: Vec<String>) -> Vec<String> {
    let mut cleaned = Vec::new();
    for perm in raw {
        let trimmed = perm.trim().to_string();
        if is_valid_permission(&trimmed) && !cleaned.contains(&trimmed) {
            cleaned.push(trimmed);
        }
    }
    cleaned
}

async fn unique_role_slug(name: &str, ignore_role_id: Option<u64>) -> laravel::Result<String> {
    let base = slugify_role_name(name);
    let exists = |candidate: String| async move {
        let mut query = Role::query().filter(Role::slug.eq(&candidate));
        if let Some(id) = ignore_role_id {
            query = query.filter(Role::id.ne(id));
        }
        query.exists().await
    };

    if !exists(base.clone()).await? {
        return Ok(base);
    }

    for suffix in 2..=99_u32 {
        let candidate = format!("{base}-{suffix}");
        if !exists(candidate.clone()).await? {
            return Ok(candidate);
        }
    }

    Ok(format!("{base}-{}", laravel::now().millisecond()))
}

pub async fn store(
    Authenticated(_actor): Authenticated<User>,
    Valid(form): Valid<SaveRole>,
) -> laravel::Result<Redirect> {
    let trimmed_name = form.name.trim().to_string();
    let permissions = sanitize_permissions(form.permissions);
    if permissions.is_empty() {
        invalid!(permissions => "Pilih minimal satu hak akses untuk role ini.");
    }

    let slug = unique_role_slug(&trimmed_name, None).await?;
    let description = trim_opt(form.description);

    create!(Role {
        name: trimmed_name,
        slug,
        description,
        permissions: db::Json(permissions),
        is_system: false,
    })
    .await?;

    Ok(Redirect::back().with("status", "Role baru beserta hak aksesnya berhasil ditambahkan."))
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut role: Role,
    Valid(form): Valid<SaveRole>,
) -> laravel::Result<Redirect> {
    let trimmed_name = form.name.trim().to_string();
    let permissions = sanitize_permissions(form.permissions);
    if permissions.is_empty() {
        invalid!(permissions => "Pilih minimal satu hak akses untuk role ini.");
    }

    if actor.role_id == Some(role.id) && !permissions.iter().any(|perm| perm == "manage_users") {
        invalid!(
            permissions => "Anda tidak dapat mencabut hak akses manajemen pengguna dari role yang sedang Anda gunakan."
        );
    }

    let description = trim_opt(form.description);

    let next_slug = if role.is_system {
        role.slug.clone()
    } else {
        unique_role_slug(&trimmed_name, Some(role.id)).await?
    };

    update!(role {
        name: trimmed_name,
        slug: next_slug,
        description,
        permissions: db::Json(permissions),
    })
    .await?;

    Ok(Redirect::back().with("status", "Role dan hak akses berhasil diperbarui."))
}

pub async fn destroy(Authenticated(actor): Authenticated<User>, role: Role) -> laravel::Result<Redirect> {
    actor.authorize(RolePolicy::manage, ()).await?;

    if role.is_system {
        return Ok(Redirect::back().with("status", "Role bawaan sistem tidak dapat dihapus."));
    }

    let assigned_count = User::query().filter(User::role_id.eq(role.id)).count().await?;
    if assigned_count > 0 {
        return Ok(Redirect::back().with(
            "status",
            "Role tidak dapat dihapus karena masih digunakan oleh pengguna. Pindahkan pengguna ke role lain terlebih dahulu.",
        ));
    }

    role.delete().await?;

    Ok(Redirect::back().with("status", "Role berhasil dihapus."))
}
