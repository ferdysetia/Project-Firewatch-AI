export type SupportedLocale = 'id' | 'en' | 'ja';

export interface LocaleOption {
    code: SupportedLocale;
    short: string;
    label: string;
}

export type AlertStatus = 'pending' | 'confirmed_fire' | 'false_alarm' | 'resolved';

export type DeletionScope = 'single' | 'selected' | 'all';

export interface SopStep {
    id: string;
    label: string;
    completed: boolean;
    completed_at: string | null;
    completed_by: string | null;
}

export interface FireAlertDeletionLog {
    id: number;
    original_alert_id: number;
    deleted_by: number | null;
    deleted_by_name: string;
    deleted_by_email: string;
    reported_by_name: string | null;
    camera_label: string;
    detected_label: string;
    alert_status: AlertStatus;
    confidence: number;
    snapshot_path: string;
    snapshot_sha256?: string | null;
    detected_at: string;
    deletion_scope: DeletionScope;
    deletion_reason: string | null;
    deleted_at: string;
}

export interface RoleSummary {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    permissions: string[];
    is_system: boolean;
}

export interface ManagedRole extends RoleSummary {
    users_count: number;
    created_at: string;
    updated_at: string;
}

export interface PermissionDescriptor {
    key: string;
    group: string;
    label: string;
    description: string;
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UserSummary {
    id: number;
    name: string;
    email: string;
    department?: string | null;
    job_title?: string | null;
    locale?: SupportedLocale;
    role_id?: number | null;
    role?: RoleSummary | null;
    approval_status?: ApprovalStatus;
    approval_reason?: string | null;
    approved_by?: number | null;
    approved_at?: string | null;
    last_login_at?: string | null;
    last_login_ip?: string | null;
    last_login_user_agent?: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface ActiveSessionItem {
    id: string;
    ip_address: string | null;
    user_agent: string | null;
    device_label: string;
    last_activity: string;
    is_current: boolean;
}

export interface BoundingBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface FrameDetectionItem {
    label: string;
    confidence: number;
    bbox?: BoundingBox | null;
}

export interface DetectedFrame {
    frame: number;
    detections: FrameDetectionItem[];
}

export interface FireAlert {
    id: number;
    user_id: number;
    slug: string;
    camera_label: string;
    detected_label: string;
    status: AlertStatus;
    confidence: number;
    snapshot_path: string;
    snapshot_sha256?: string | null;
    bounding_box: BoundingBox | null;
    detected_frames?: DetectedFrame[] | null;
    detected_at: string;
    escalation_level?: number;
    escalated_at?: string | null;
    sop_checklist?: SopStep[] | null;
    reviewed_by: number | null;
    reviewed_at: string | null;
    resolution_notes: string | null;
    created_at: string;
    updated_at: string;
    user?: UserSummary;
    reviewer?: UserSummary | null;
}

export interface YoloDetection {
    label: string;
    confidence: number;
    bbox: BoundingBox;
}

export interface PaginationLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface Paginator<T> {
    data: T[];
    links: PaginationLink[];
    current_page: number;
    last_page: number;
    total: number;
}

export interface SharedPageProps {
    [key: string]: unknown;
    name?: string;
    status?: string | null;
    locale?: SupportedLocale;
    supportedLocales?: LocaleOption[];
    pendingAlertsCount?: number;
    pendingApprovalsCount?: number;
    auth?: {
        user: UserSummary | null;
        role?: RoleSummary | null;
        permissions?: string[];
    };
}

export type CameraHealthStatus = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'error';

export interface HardwareLogEntry {
    id: string;
    timestamp: string;
    source: string;
    level: 'info' | 'warning' | 'error';
    message: string;
}

export interface RoiZone {
    id: string;
    label: string;
    mode: 'include' | 'exclude';
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface CameraProfile {
    id: number;
    user_id: number;
    name: string;
    location: string | null;
    floor: string | null;
    pic_name: string | null;
    nearest_apar: string | null;
    device_id: string | null;
    stream_url: string | null;
    confidence_threshold: number;
    roi_zones: RoiZone[] | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
    user?: UserSummary;
}

export type IntegrityStatus = 'verified' | 'tampered' | 'missing' | 'unrecorded';

export interface FileIntegrityCheck {
    status: IntegrityStatus;
    recorded_sha256: string | null;
    current_sha256: string | null;
}

export interface AlertIntegrityReport {
    snapshot: FileIntegrityCheck;
}

export interface DailyTrendPoint {
    date: string;
    label: string;
    total: number;
    confirmed_fire: number;
    false_alarm: number;
    pending: number;
}

export interface HourlyFalseAlarmPoint {
    hour: string;
    count: number;
}

export interface DetectionBreakdownStats {
    fire_count: number;
    smoke_count: number;
    fire_avg_confidence: number | null;
    smoke_avg_confidence: number | null;
    overall_avg_confidence: number | null;
}

export interface SystemHealthReport {
    yolo: {
        status: 'online' | 'offline';
        model: string | null;
    };
    database: {
        status: 'online' | 'offline';
    };
    queue: {
        status: 'online' | 'stalled';
        pending_jobs: number;
        stale_jobs: number;
        failed_jobs: number;
    };
    telegram: {
        status: 'online' | 'disabled' | 'unconfigured';
    };
    whatsapp: {
        status: 'online' | 'disabled' | 'unconfigured';
        provider?: string | null;
    };
}

export interface DashboardAnalytics {
    response_stats: {
        average_seconds: number | null;
        fastest_seconds: number | null;
        slowest_seconds: number | null;
        reviewed_count: number;
    };
    daily_trend: DailyTrendPoint[];
    false_alarm_by_hour: HourlyFalseAlarmPoint[];
    peak_false_alarm_hour: number | null;
    detection_breakdown: DetectionBreakdownStats;
}
