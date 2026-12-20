import { Head, router } from '@inertiajs/react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { PageHeader } from '../../components/PageHeader';
import { PasswordInput } from '../../components/PasswordInput';
import AppLayout from '../../layouts/AppLayout';
import {
    getIntlLocale,
    translateDeviceLabel,
    translatePermissionGroup,
    translatePermissionItem,
    translateRoleMeta,
} from '../../lib/i18n';
import type { ActiveSessionItem, PermissionDescriptor, RoleSummary, UserSummary } from '../../types/fire';

interface ProfileEditProps {
    profileUser: UserSummary;
    role: RoleSummary | null;
    permissions: string[];
    permissionCatalog: PermissionDescriptor[];
    activeSessions: ActiveSessionItem[];
    lastLoginDevice: string;
    errors?: Record<string, string>;
}

interface PasswordStrengthResult {
    score: number;
    levelKey: 'empty' | 'weak' | 'fair' | 'strong' | 'veryStrong';
    barClass: string;
    textClass: string;
    checks: {
        minLength: boolean;
        mixedCase: boolean;
        hasNumber: boolean;
        hasSymbol: boolean;
    };
}

function toCapitalizedWords(value: string): string {
    return value.replace(/(^|[\s(/-])([a-z\u00C0-\u024F])/g, (match) => match.toUpperCase());
}

function formatDateTime(value: string | null | undefined, intlLocale: string): string {
    if (!value) {
        return '-';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return value;
    }
    return new Intl.DateTimeFormat(intlLocale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

function evaluatePasswordStrength(password: string): PasswordStrengthResult {
    const checks = {
        minLength: password.length >= 8,
        mixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
        hasNumber: /\d/.test(password),
        hasSymbol: /[^A-Za-z0-9]/.test(password),
    };

    if (password.length === 0) {
        return {
            score: 0,
            levelKey: 'empty',
            barClass: 'bg-slate-200 dark:bg-slate-800',
            textClass: 'text-slate-500 dark:text-slate-400',
            checks,
        };
    }

    let score = 0;
    if (checks.minLength) score += 1;
    if (checks.mixedCase) score += 1;
    if (checks.hasNumber) score += 1;
    if (checks.hasSymbol) score += 1;

    if (password.length < 6 && score <= 1) {
        return {
            score: 1,
            levelKey: 'weak',
            barClass: 'bg-red-500',
            textClass: 'text-red-600 dark:text-red-400',
            checks,
        };
    }

    if (score <= 1) {
        return {
            score: 1,
            levelKey: 'weak',
            barClass: 'bg-red-500',
            textClass: 'text-red-600 dark:text-red-400',
            checks,
        };
    }
    if (score === 2) {
        return {
            score: 2,
            levelKey: 'fair',
            barClass: 'bg-amber-500',
            textClass: 'text-amber-600 dark:text-amber-400',
            checks,
        };
    }
    if (score === 3) {
        return {
            score: 3,
            levelKey: 'strong',
            barClass: 'bg-sky-500',
            textClass: 'text-sky-600 dark:text-sky-400',
            checks,
        };
    }

    return {
        score: 4,
        levelKey: password.length >= 12 ? 'veryStrong' : 'strong',
        barClass: 'bg-emerald-500',
        textClass: 'text-emerald-600 dark:text-emerald-400',
        checks,
    };
}

export default function ProfileEdit({
    profileUser,
    role,
    permissions,
    permissionCatalog,
    activeSessions,
    lastLoginDevice,
    errors = {},
}: ProfileEditProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);

    const [name, setName] = useState(() => toCapitalizedWords(profileUser.name));
    const [email, setEmail] = useState(() => toCapitalizedWords(profileUser.email));
    const [department, setDepartment] = useState(() =>
        profileUser.department ? toCapitalizedWords(profileUser.department) : '',
    );
    const [jobTitle, setJobTitle] = useState(() =>
        profileUser.job_title ? toCapitalizedWords(profileUser.job_title) : '',
    );
    const [savingProfile, setSavingProfile] = useState(false);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);
    const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
    const [revokingAllOthers, setRevokingAllOthers] = useState(false);
    const [showAllPermissions, setShowAllPermissions] = useState(false);

    useEffect(() => {
        setName(toCapitalizedWords(profileUser.name));
        setEmail(toCapitalizedWords(profileUser.email));
        setDepartment(profileUser.department ? toCapitalizedWords(profileUser.department) : '');
        setJobTitle(profileUser.job_title ? toCapitalizedWords(profileUser.job_title) : '');
    }, [profileUser.name, profileUser.email, profileUser.department, profileUser.job_title]);

    const activePermissionSet = useMemo(() => new Set(permissions), [permissions]);
    const passwordStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
    const otherSessionsCount = useMemo(
        () => activeSessions.filter((item) => !item.is_current).length,
        [activeSessions],
    );

    const resolvedRole = useMemo(() => (role ? translateRoleMeta(t, role) : null), [role, t]);

    const groupedPermissions = useMemo(() => {
        const groups: { title: string; items: (PermissionDescriptor & { granted: boolean })[] }[] = [];
        for (const item of permissionCatalog) {
            const granted = activePermissionSet.has(item.key);
            if (!showAllPermissions && !granted) {
                continue;
            }
            const groupTitle = translatePermissionGroup(t, item.group);
            const localizedPerm = translatePermissionItem(t, item);
            let group = groups.find((g) => g.title === groupTitle);
            if (!group) {
                group = { title: groupTitle, items: [] };
                groups.push(group);
            }
            group.items.push({ ...item, label: localizedPerm.label, description: localizedPerm.description, granted });
        }
        return groups;
    }, [permissionCatalog, activePermissionSet, showAllPermissions, t]);

    const profileDirty =
        name.trim() !== toCapitalizedWords(profileUser.name).trim() ||
        email.trim().toLowerCase() !== profileUser.email.trim().toLowerCase() ||
        department.trim() !== (profileUser.department ? toCapitalizedWords(profileUser.department).trim() : '') ||
        jobTitle.trim() !== (profileUser.job_title ? toCapitalizedWords(profileUser.job_title).trim() : '');

    const handleProfileSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setSavingProfile(true);
        router.post(
            '/profile',
            {
                name: toCapitalizedWords(name.trim()),
                email: email.trim().toLowerCase(),
                department: toCapitalizedWords(department.trim()),
                job_title: toCapitalizedWords(jobTitle.trim()),
            },
            {
                preserveScroll: true,
                onFinish: () => setSavingProfile(false),
            },
        );
    };

    const handlePasswordSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setSavingPassword(true);
        router.post(
            '/profile/password',
            {
                current_password: currentPassword,
                password: newPassword,
                password_confirmation: newPasswordConfirm,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setNewPasswordConfirm('');
                },
                onFinish: () => setSavingPassword(false),
            },
        );
    };

    const handleRevokeSession = (sessionId: string) => {
        setRevokingSessionId(sessionId);
        router.delete(`/profile/sessions/${encodeURIComponent(sessionId)}`, {
            preserveScroll: true,
            onFinish: () => setRevokingSessionId(null),
        });
    };

    const handleRevokeOtherSessions = () => {
        setRevokingAllOthers(true);
        router.delete('/profile/sessions', {
            preserveScroll: true,
            onFinish: () => setRevokingAllOthers(false),
        });
    };

    return (
        <AppLayout currentPath="/profile">
            <Head title={t('profile.headTitle')} />

            <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-5">
                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#12151c]">
                        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
                            <div className="min-w-0 flex-1">
                                <h2 className="truncate text-base font-medium text-slate-900 dark:text-white">
                                    {toCapitalizedWords(profileUser.name)}
                                </h2>
                                <p className="mt-0.5 truncate text-sm text-slate-600 dark:text-slate-400">
                                    {toCapitalizedWords(profileUser.email)}
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                                <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-normal text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                                    {resolvedRole?.name ?? t('profile.noRole')}
                                </span>
                                {role?.is_system && (
                                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-normal text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                                        {t('profile.systemRole')}
                                    </span>
                                )}
                            </div>
                        </div>

                        {resolvedRole?.description && (
                            <p className="mt-4 rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                                {resolvedRole.description}
                            </p>
                        )}

                        <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                            <div className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
                                <dt className="text-slate-500 dark:text-slate-400">{t('profile.department')}</dt>
                                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                                    {profileUser.department
                                        ? toCapitalizedWords(profileUser.department)
                                        : t('common.notSet')}
                                </dd>
                            </div>
                            <div className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
                                <dt className="text-slate-500 dark:text-slate-400">{t('profile.jobTitle')}</dt>
                                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                                    {profileUser.job_title
                                        ? toCapitalizedWords(profileUser.job_title)
                                        : t('common.notSet')}
                                </dd>
                            </div>
                            <div className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
                                <dt className="text-slate-500 dark:text-slate-400">{t('profile.userId')}</dt>
                                <dd className="mt-1 font-mono text-slate-800 dark:text-slate-200">#{profileUser.id}</dd>
                            </div>
                            <div className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
                                <dt className="text-slate-500 dark:text-slate-400">{t('profile.totalPermissions')}</dt>
                                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                                    {t('profile.permissionsCount', {
                                        active: permissions.length,
                                        total: permissionCatalog.length,
                                    })}
                                </dd>
                            </div>
                            <div className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
                                <dt className="text-slate-500 dark:text-slate-400">{t('profile.registeredAt')}</dt>
                                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                                    {formatDateTime(profileUser.created_at, intlLocale)}
                                </dd>
                            </div>
                            <div className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
                                <dt className="text-slate-500 dark:text-slate-400">{t('profile.updatedAt')}</dt>
                                <dd className="mt-1 text-slate-800 dark:text-slate-200">
                                    {formatDateTime(profileUser.updated_at, intlLocale)}
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#12151c]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {t('profile.lastLoginAndSessionsTitle')}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    {t('profile.lastLoginAndSessionsSubtitle')}
                                </p>
                            </div>
                            {otherSessionsCount > 0 && (
                                <button
                                    type="button"
                                    disabled={revokingAllOthers}
                                    onClick={handleRevokeOtherSessions}
                                    className="cursor-pointer rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70"
                                >
                                    {revokingAllOthers
                                        ? t('profile.revokingOtherSessions')
                                        : t('profile.revokeOtherSessions')}
                                </button>
                            )}
                        </div>

                        <div className="mt-4 rounded-md border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                                    {t('profile.lastLoginLabel')}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {profileUser.last_login_at
                                        ? formatDateTime(profileUser.last_login_at, intlLocale)
                                        : t('profile.runningSession')}
                                </span>
                            </div>
                            {profileUser.last_login_at ? (
                                <dl className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                                    <div>
                                        <dt className="text-slate-500 dark:text-slate-400">{t('profile.ipAddress')}</dt>
                                        <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                                            {profileUser.last_login_ip ?? '-'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            {t('profile.deviceBrowser')}
                                        </dt>
                                        <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                                            {translateDeviceLabel(t, lastLoginDevice)}
                                        </dd>
                                    </div>
                                </dl>
                            ) : (
                                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    {t('profile.noLastLoginYet')}
                                </p>
                            )}
                        </div>

                        <div className="mt-4 space-y-2.5">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                    {t('profile.activeDevicesTitle')}
                                </span>
                                <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    {t('profile.sessionCount', { count: activeSessions.length })}
                                </span>
                            </div>

                            {activeSessions.map((sessionItem) => (
                                <div
                                    key={sessionItem.id}
                                    className={`rounded-md border px-3.5 py-3 text-xs ${
                                        sessionItem.is_current
                                            ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/15'
                                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0f1115]'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-medium text-slate-900 dark:text-white">
                                                    {translateDeviceLabel(t, sessionItem.device_label)}
                                                </span>
                                                {sessionItem.is_current && (
                                                    <span className="rounded border border-emerald-200 bg-emerald-100/80 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                                                        {t('profile.thisDevice')}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                                                IP: <span className="font-mono">{sessionItem.ip_address ?? '-'}</span> |{' '}
                                                {t('profile.activityLabel')}{' '}
                                                {formatDateTime(sessionItem.last_activity, intlLocale)}
                                            </p>
                                        </div>
                                        {!sessionItem.is_current && (
                                            <button
                                                type="button"
                                                disabled={revokingSessionId === sessionItem.id}
                                                onClick={() => handleRevokeSession(sessionItem.id)}
                                                className="cursor-pointer rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-red-600 transition hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                                            >
                                                {revokingSessionId === sessionItem.id
                                                    ? t('profile.revokingBtn')
                                                    : t('profile.revokeBtn')}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#12151c]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {t('profile.roleAndPermissionsTitle')}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    {t('profile.roleAndPermissionsSubtitle')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAllPermissions((prev) => !prev)}
                                className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                                {showAllPermissions ? t('profile.onlyActivePermissions') : t('profile.showAllModules')}
                            </button>
                        </div>

                        {groupedPermissions.length === 0 ? (
                            <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                {t('profile.noActivePermissions')}
                            </p>
                        ) : (
                            <div className="mt-4 space-y-4">
                                {groupedPermissions.map((group) => (
                                    <div key={group.title} className="space-y-2">
                                        <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                            {group.title}
                                        </h3>
                                        <div className="space-y-1.5">
                                            {group.items.map((perm) => (
                                                <div
                                                    key={perm.key}
                                                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                                                        perm.granted
                                                            ? 'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                                                            : 'border-slate-200/70 bg-slate-50/60 opacity-65 dark:border-slate-800 dark:bg-slate-900/30'
                                                    }`}
                                                >
                                                    <span
                                                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                                                            perm.granted
                                                                ? 'bg-emerald-600 text-white'
                                                                : 'border border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900'
                                                        }`}
                                                        aria-hidden="true"
                                                    >
                                                        {perm.granted ? (
                                                            <svg
                                                                viewBox="0 0 24 24"
                                                                fill="none"
                                                                stroke="currentColor"
                                                                strokeWidth="2.5"
                                                                className="h-3 w-3"
                                                            >
                                                                <polyline points="20 6 9 17 4 12" />
                                                            </svg>
                                                        ) : (
                                                            <svg
                                                                viewBox="0 0 24 24"
                                                                fill="none"
                                                                stroke="currentColor"
                                                                strokeWidth="2"
                                                                className="h-2.5 w-2.5"
                                                            >
                                                                <line x1="5" y1="12" x2="19" y2="12" />
                                                            </svg>
                                                        )}
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="font-medium text-slate-800 dark:text-slate-100">
                                                            {perm.label}
                                                        </p>
                                                        <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                                                            {perm.description}
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                <div className="space-y-6 lg:col-span-7">
                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#12151c]">
                        <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                                {t('profile.infoTitle')}
                            </h2>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                {t('profile.infoSubtitle')}
                            </p>
                        </div>

                        <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="profile-name"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.fullName')}
                                    </label>
                                    <input
                                        id="profile-name"
                                        name="name"
                                        type="text"
                                        required
                                        maxLength={255}
                                        autoComplete="name"
                                        value={name}
                                        onChange={(e) => setName(toCapitalizedWords(e.target.value))}
                                        placeholder={t('profile.fullNamePlaceholder')}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                                    />
                                    {errors.name && (
                                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.name}</p>
                                    )}
                                </div>

                                <div>
                                    <label
                                        htmlFor="profile-email"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.emailAddress')}
                                    </label>
                                    <input
                                        id="profile-email"
                                        name="email"
                                        type="email"
                                        required
                                        autoComplete="email"
                                        value={email}
                                        onChange={(e) => setEmail(toCapitalizedWords(e.target.value))}
                                        placeholder={t('profile.emailPlaceholder')}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                                    />
                                    {errors.email && (
                                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{errors.email}</p>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="profile-department"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.department')}
                                    </label>
                                    <input
                                        id="profile-department"
                                        name="department"
                                        type="text"
                                        maxLength={100}
                                        value={department}
                                        onChange={(e) => setDepartment(toCapitalizedWords(e.target.value))}
                                        placeholder={t('profile.departmentPlaceholder')}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                                    />
                                    {errors.department && (
                                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                                            {errors.department}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label
                                        htmlFor="profile-job-title"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.jobTitle')}
                                    </label>
                                    <input
                                        id="profile-job-title"
                                        name="job_title"
                                        type="text"
                                        maxLength={100}
                                        value={jobTitle}
                                        onChange={(e) => setJobTitle(toCapitalizedWords(e.target.value))}
                                        placeholder={t('profile.jobTitlePlaceholder')}
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                                    />
                                    {errors.job_title && (
                                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                                            {errors.job_title}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="profile-role-readonly"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.registeredRole')}
                                    </label>
                                    <input
                                        id="profile-role-readonly"
                                        type="text"
                                        readOnly
                                        disabled
                                        value={resolvedRole?.name ?? t('profile.noRole')}
                                        className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
                                    />
                                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                        {t('profile.roleReadonlyNote')}
                                    </p>
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                                        {t('profile.interfaceLanguage')}
                                    </label>
                                    <LanguageSwitcher variant="select" />
                                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                        {t('profile.interfaceLanguageHelp')}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                    {profileDirty ? t('profile.unsavedChanges') : t('profile.profileSynced')}
                                </span>
                                <button
                                    type="submit"
                                    disabled={savingProfile}
                                    className="cursor-pointer rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                                >
                                    {savingProfile ? t('common.saving') : t('profile.saveProfileBtn')}
                                </button>
                            </div>
                        </form>
                    </section>

                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-[#12151c]">
                        <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                                {t('profile.passwordTitle')}
                            </h2>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                {t('profile.passwordSubtitle')}
                            </p>
                        </div>

                        <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
                            <div>
                                <label
                                    htmlFor="current_password"
                                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                >
                                    {t('profile.currentPassword')}
                                </label>
                                <PasswordInput
                                    id="current_password"
                                    name="current_password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    autoComplete="current-password"
                                    placeholder={t('profile.currentPasswordPlaceholder')}
                                />
                                {errors.current_password && (
                                    <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                                        {errors.current_password}
                                    </p>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="password"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.newPassword')}
                                    </label>
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        autoComplete="new-password"
                                        placeholder={t('profile.newPasswordPlaceholder')}
                                    />
                                    {errors.password && (
                                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                                            {errors.password}
                                        </p>
                                    )}
                                </div>

                                <div>
                                    <label
                                        htmlFor="password_confirmation"
                                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                        {t('profile.confirmNewPassword')}
                                    </label>
                                    <PasswordInput
                                        id="password_confirmation"
                                        name="password_confirmation"
                                        value={newPasswordConfirm}
                                        onChange={(e) => setNewPasswordConfirm(e.target.value)}
                                        autoComplete="new-password"
                                        placeholder={t('profile.confirmNewPasswordPlaceholder')}
                                    />
                                    {errors.password_confirmation && (
                                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                                            {errors.password_confirmation}
                                        </p>
                                    )}
                                    {newPasswordConfirm.length > 0 && !errors.password_confirmation && (
                                        <p
                                            className={`mt-1.5 text-xs ${
                                                newPassword === newPasswordConfirm
                                                    ? 'text-emerald-600 dark:text-emerald-400'
                                                    : 'text-red-600 dark:text-red-400'
                                            }`}
                                        >
                                            {newPassword === newPasswordConfirm
                                                ? t('profile.passwordMatch')
                                                : t('profile.passwordMismatch')}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-slate-700 dark:text-slate-300">
                                        {t('profile.strengthTitle')}
                                    </span>
                                    <span className={`font-medium ${passwordStrength.textClass}`}>
                                        {t(`profile.strengthLevels.${passwordStrength.levelKey}`)}
                                    </span>
                                </div>
                                <div className="mt-2 grid grid-cols-4 gap-1.5" aria-hidden="true">
                                    {[1, 2, 3, 4].map((segment) => (
                                        <div
                                            key={segment}
                                            className={`h-1.5 rounded-sm transition-colors ${
                                                passwordStrength.score >= segment
                                                    ? passwordStrength.barClass
                                                    : 'bg-slate-200 dark:bg-slate-800'
                                            }`}
                                        />
                                    ))}
                                </div>
                                <ul className="mt-3 grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                                    {[
                                        { ok: passwordStrength.checks.minLength, key: 'minLength' },
                                        { ok: passwordStrength.checks.mixedCase, key: 'mixedCase' },
                                        { ok: passwordStrength.checks.hasNumber, key: 'hasNumber' },
                                        { ok: passwordStrength.checks.hasSymbol, key: 'hasSymbol' },
                                    ].map((rule) => (
                                        <li
                                            key={rule.key}
                                            className={`flex items-center gap-1.5 ${
                                                rule.ok
                                                    ? 'text-emerald-700 dark:text-emerald-400'
                                                    : 'text-slate-500 dark:text-slate-400'
                                            }`}
                                        >
                                            <span
                                                className={`inline-block h-1.5 w-1.5 rounded-full ${
                                                    rule.ok ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                                                }`}
                                            />
                                            <span>{t(`profile.strengthRules.${rule.key}`)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="flex items-center justify-end border-t border-slate-100 pt-4 dark:border-slate-800">
                                <button
                                    type="submit"
                                    disabled={savingPassword}
                                    className="cursor-pointer rounded-lg bg-[#dc2626] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {savingPassword ? t('profile.updatingPasswordBtn') : t('profile.updatePasswordBtn')}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}
