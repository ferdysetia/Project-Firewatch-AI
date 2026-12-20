use laravel::auth::{Access, Authenticatable, RememberToken, policy};
use laravel::hash::PasswordHash;
use laravel::mail::Address;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::prelude::Enum;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::role::{Role, all_permission_keys};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ApprovalStatus {
    Pending,
    Approved,
    Rejected,
}

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub department: Option<String>,
    pub job_title: Option<String>,
    #[default]
    pub locale: String,
    pub email_verified_at: Option<Timestamp>,
    pub role_id: Option<u64>,
    #[default]
    pub approval_status: ApprovalStatus,
    pub approval_reason: Option<String>,
    pub approved_by: Option<u64>,
    pub approved_at: Option<Timestamp>,
    pub last_login_at: Option<Timestamp>,
    pub last_login_ip: Option<String>,
    pub last_login_user_agent: Option<String>,
    #[serde(skip)]
    pub password: PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub role: BelongsTo<Option<Role>>,
}

impl User {
    pub async fn resolved_role(&self) -> laravel::Result<Option<Role>> {
        let Some(role_id) = self.role_id else {
            return Ok(None);
        };
        Role::find(role_id).await
    }

    pub async fn role_and_permissions(&self) -> laravel::Result<(Option<Role>, Vec<String>)> {
        let Some(role) = self.resolved_role().await? else {
            return Ok((None, all_permission_keys()));
        };
        let perms = role.permissions.0.clone();
        Ok((Some(role), perms))
    }

    pub async fn permissions(&self) -> laravel::Result<Vec<String>> {
        let (_, perms) = self.role_and_permissions().await?;
        Ok(perms)
    }

    pub async fn has_permission(&self, permission: &str) -> laravel::Result<bool> {
        let perms = self.permissions().await?;
        Ok(perms.iter().any(|item| item == permission))
    }
}

impl From<&User> for Address {
    fn from(user: &User) -> Self {
        Address::new(&user.email).with_name(&user.name)
    }
}

pub struct UserPolicy;

#[policy]
impl UserPolicy {
    pub async fn permit(user: &User, permission: &str) -> laravel::Result<Access> {
        if user.has_permission(permission).await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Anda tidak memiliki hak akses untuk tindakan ini."))
        }
    }

    pub async fn manage(user: &User) -> laravel::Result<Access> {
        if user.has_permission("manage_users").await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Anda tidak memiliki hak akses untuk mengelola pengguna."))
        }
    }

    pub async fn delete(user: &User, target: &User) -> laravel::Result<Access> {
        if !user.has_permission("manage_users").await? {
            return Ok(Access::deny("Anda tidak memiliki hak akses untuk menghapus pengguna."));
        }
        if user.id == target.id {
            return Ok(Access::deny("Anda tidak dapat menghapus akun Anda sendiri."));
        }
        Ok(Access::allow())
    }
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }

    pub fn with_role(self, role: &Role) -> Self {
        let role_id = role.id;
        self.state(move |user, _| user.role_id(Some(role_id)))
    }

    pub fn pending(self) -> Self {
        self.state(|user, _| user.approval_status(ApprovalStatus::Pending))
    }

    pub fn rejected(self, reason: impl Into<String>) -> Self {
        let reason = reason.into();
        self.state(move |user, _| {
            user.approval_status(ApprovalStatus::Rejected)
                .approval_reason(Some(reason.clone()))
        })
    }
}
