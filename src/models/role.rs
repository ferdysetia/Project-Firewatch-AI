use laravel::auth::{Access, policy};
use laravel::db;
use laravel::model::{HasMany, model};
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::User;

#[derive(Clone, Copy, Debug, Serialize)]
pub struct PermissionDescriptor {
    pub key: &'static str,
    pub group: &'static str,
    pub label: &'static str,
    pub description: &'static str,
}

pub const ALL_PERMISSIONS: &[PermissionDescriptor] = &[
    PermissionDescriptor {
        key: "view_dashboard",
        group: "Pemantauan & Kontrol",
        label: "Lihat Dashboard & Analitik",
        description: "Melihat ringkasan statistik insiden, grafik tren, dan status layanan real-time.",
    },
    PermissionDescriptor {
        key: "view_monitor",
        group: "Pemantauan & Kontrol",
        label: "Akses Live Monitor & Deteksi",
        description: "Membuka ruang kontrol kamera langsung dan menjalankan deteksi api/asap.",
    },
    PermissionDescriptor {
        key: "control_yolo_service",
        group: "Pemantauan & Kontrol",
        label: "Nyalakan Layanan YOLO AI",
        description: "Menyalakan atau memeriksa kesehatan service deteksi AI lokal (port 8001).",
    },
    PermissionDescriptor {
        key: "view_alerts",
        group: "Penanganan Alert & Bukti",
        label: "Lihat Riwayat & Detail Alert",
        description: "Mengakses daftar alert, foto bukti, dan verifikasi integritas SHA-256.",
    },
    PermissionDescriptor {
        key: "review_alerts",
        group: "Penanganan Alert & Bukti",
        label: "Tindak Lanjut Alert",
        description: "Menandai kejadian sebagai api beneran, bukan api (false alarm), atau selesai.",
    },
    PermissionDescriptor {
        key: "manage_sop",
        group: "Penanganan Alert & Bukti",
        label: "Jalankan Checklist SOP Darurat",
        description: "Mencentang langkah-langkah tanggap darurat saat kebakaran terkonfirmasi.",
    },
    PermissionDescriptor {
        key: "delete_alerts",
        group: "Penanganan Alert & Bukti",
        label: "Hapus Data & Foto Alert",
        description: "Menghapus satu, sebagian, atau seluruh bukti alert (tercatat di Log Penghapusan).",
    },
    PermissionDescriptor {
        key: "manage_cameras",
        group: "Infrastruktur & Audit",
        label: "Kelola Profil Kamera & Zona ROI",
        description: "Menambah, mengedit, mengaktifkan/menonaktifkan, dan menghapus profil kamera.",
    },
    PermissionDescriptor {
        key: "view_deletion_logs",
        group: "Infrastruktur & Audit",
        label: "Lihat Log Penghapusan Bukti",
        description: "Memeriksa catatan audit siapa dan kapan barang bukti dihapus.",
    },
    PermissionDescriptor {
        key: "manage_notifications",
        group: "Integrasi & Administrasi",
        label: "Atur Telegram & WhatsApp Bot",
        description: "Mengubah konfigurasi token bot, target grup/nomor, dan mengirim pesan uji coba.",
    },
    PermissionDescriptor {
        key: "manage_users",
        group: "Integrasi & Administrasi",
        label: "Kelola Pengguna, Role & Hak Akses",
        description: "Menambah, mengedit, menghapus akun pengguna serta mengatur role dan hak akses.",
    },
];

pub fn all_permission_keys() -> Vec<String> {
    ALL_PERMISSIONS.iter().map(|p| p.key.to_string()).collect()
}

pub fn is_valid_permission(key: &str) -> bool {
    ALL_PERMISSIONS.iter().any(|p| p.key == key)
}

pub fn slugify_role_name(name: &str) -> String {
    let mut slug = String::new();
    let mut prev_dash = false;

    for ch in name.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }

        if slug.len() >= 60 {
            break;
        }
    }

    let trimmed = slug.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "role".to_string()
    } else {
        trimmed
    }
}

#[model]
pub struct Role {
    pub id: u64,
    pub name: String,
    pub slug: String,
    pub description: Option<String>,
    pub permissions: db::Json<Vec<String>>,
    #[default]
    pub is_system: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[has_many]
    pub users: HasMany<User>,
}

pub struct RolePolicy;

#[policy]
impl RolePolicy {
    pub async fn manage(user: &User) -> laravel::Result<Access> {
        if user.has_permission("manage_users").await? {
            Ok(Access::allow())
        } else {
            Ok(Access::deny("Anda tidak memiliki hak akses untuk mengelola role."))
        }
    }
}
