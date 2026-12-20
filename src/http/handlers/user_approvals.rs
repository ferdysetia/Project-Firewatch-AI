use laravel::auth::Authenticated;
use laravel::db;
use laravel::model::update;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::models::{ApprovalStatus, Role, User, UserPolicy};
use crate::support::trim_opt;

#[laravel::input]
#[validate(authorize(UserPolicy::manage))]
pub struct UpdateUserApproval {
    #[validate(required, one_of(["approve", "reject"]))]
    pub decision: String,
    pub role_id: Option<u64>,
    #[validate(max_length(500))]
    pub reason: Option<String>,
}

pub async fn update(
    Authenticated(actor): Authenticated<User>,
    mut target: User,
    Valid(form): Valid<UpdateUserApproval>,
) -> laravel::Result<Redirect> {
    match form.decision.as_str() {
        "approve" => {
            let next_role_id = if let Some(role_id) = form.role_id {
                let Some(role) = Role::find(role_id).await? else {
                    invalid!(role_id => "Role yang dipilih tidak ditemukan.");
                };
                Some(role.id)
            } else {
                target.role_id
            };

            update!(target {
                role_id: next_role_id,
                approval_status: ApprovalStatus::Approved,
                approval_reason: None::<String>,
                approved_by: Some(actor.id),
                approved_at: Some(laravel::now().timestamp()),
            })
            .await?;

            Ok(Redirect::back().with(
                "status",
                "Akun pengguna berhasil disetujui dan kini dapat langsung login.",
            ))
        }
        "reject" => {
            if actor.id == target.id {
                invalid!(decision => "Anda tidak dapat menolak akun Anda sendiri.");
            }

            let Some(reason) = trim_opt(form.reason) else {
                invalid!(reason => "Masukkan alasan penolakan agar pengguna mengetahui penyebabnya.");
            };

            update!(target {
                approval_status: ApprovalStatus::Rejected,
                approval_reason: Some(reason),
                approved_by: Some(actor.id),
                approved_at: Some(laravel::now().timestamp()),
            })
            .await?;

            let target_id = target.id as i64;
            db::query!("DELETE FROM sessions WHERE user_id = {target_id}")
                .delete()
                .await?;

            Ok(Redirect::back().with(
                "status",
                "Pendaftaran pengguna ditolak dengan alasan yang telah dicatat.",
            ))
        }
        _ => unreachable!("validated by one_of"),
    }
}
