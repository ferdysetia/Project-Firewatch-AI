import { Head, router, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import { PasswordInput } from '../../components/PasswordInput';
import AppLayout from '../../layouts/AppLayout';
import { translatePermissionGroup, translatePermissionItem, translateRoleMeta } from '../../lib/i18n';
import type { ApprovalStatus, ManagedRole, PermissionDescriptor, SharedPageProps, UserSummary } from '../../types/fire';

interface UsersIndexProps {
    users: UserSummary[];
    roles: ManagedRole[];
    permissionCatalog: PermissionDescriptor[];
    errors?: Record<string, string>;
}

type ActiveTab = 'users' | 'roles';
type ApprovalFilter = 'all' | ApprovalStatus;

const APPROVAL_BADGE_CLASSES: Record<ApprovalStatus, string> = {
    pending:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200',
    approved:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200',
    rejected: 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-200',
};

function toCapitalizedWords(value: string): string {
    return value.replace(/(^|[\s(/-])([a-z\u00C0-\u024F])/g, (match) => match.toUpperCase());
}

export default function UsersIndex({ users, roles, permissionCatalog, errors = {} }: UsersIndexProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const currentUserId = page.props.auth?.user?.id ?? null;

    const [activeTab, setActiveTab] = useState<ActiveTab>('users');
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>('all');

    // User approval / rejection modal state
    const [approvingTarget, setApprovingTarget] = useState<UserSummary | null>(null);
    const [approvalRoleId, setApprovalRoleId] = useState<string>('');
    const [rejectingTarget, setRejectingTarget] = useState<UserSummary | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [submittingApproval, setSubmittingApproval] = useState(false);

    // User modal state
    const [userModalOpen, setUserModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserSummary | null>(null);
    const [userName, setUserName] = useState('');
    const [userEmail, setUserEmail] = useState('');
    const [userRoleId, setUserRoleId] = useState<string>('');
    const [userPassword, setUserPassword] = useState('');
    const [userPasswordConfirm, setUserPasswordConfirm] = useState('');
    const [savingUser, setSavingUser] = useState(false);
    const [deletingUserTarget, setDeletingUserTarget] = useState<UserSummary | null>(null);
    const [deletingUser, setDeletingUser] = useState(false);

    // Role modal state
    const [roleModalOpen, setRoleModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<ManagedRole | null>(null);
    const [roleName, setRoleName] = useState('');
    const [roleDescription, setRoleDescription] = useState('');
    const [rolePermissions, setRolePermissions] = useState<string[]>([]);
    const [savingRole, setSavingRole] = useState(false);
    const [deletingRoleTarget, setDeletingRoleTarget] = useState<ManagedRole | null>(null);
    const [deletingRole, setDeletingRole] = useState(false);

    const permissionLabelMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const item of permissionCatalog) {
            map.set(item.key, translatePermissionItem(t, item).label);
        }
        return map;
    }, [permissionCatalog, t]);

    const permissionGroups = useMemo(() => {
        const groups: { title: string; items: PermissionDescriptor[] }[] = [];
        for (const item of permissionCatalog) {
            const groupTitle = translatePermissionGroup(t, item.group);
            const localizedItem = translatePermissionItem(t, item);
            let group = groups.find((g) => g.title === groupTitle);
            if (!group) {
                group = { title: groupTitle, items: [] };
                groups.push(group);
            }
            group.items.push({
                ...item,
                group: groupTitle,
                label: localizedItem.label,
                description: localizedItem.description,
            });
        }
        return groups;
    }, [permissionCatalog, t]);

    const approvalCounts = useMemo(() => {
        let pending = 0;
        let approved = 0;
        let rejected = 0;
        for (const u of users) {
            const st = u.approval_status ?? 'approved';
            if (st === 'pending') pending += 1;
            else if (st === 'rejected') rejected += 1;
            else approved += 1;
        }
        return { all: users.length, pending, approved, rejected };
    }, [users]);

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return users
            .filter((u) => {
                const st = u.approval_status ?? 'approved';
                const matchesSearch =
                    !q ||
                    u.name.toLowerCase().includes(q) ||
                    u.email.toLowerCase().includes(q) ||
                    (u.department?.toLowerCase().includes(q) ?? false) ||
                    (u.job_title?.toLowerCase().includes(q) ?? false) ||
                    (u.role?.name.toLowerCase().includes(q) ?? false);
                const matchesRole = roleFilter === 'all' || String(u.role_id ?? '') === roleFilter;
                const matchesApproval = approvalFilter === 'all' || st === approvalFilter;
                return matchesSearch && matchesRole && matchesApproval;
            })
            .sort((a, b) => {
                const aPending = (a.approval_status ?? 'approved') === 'pending' ? 0 : 1;
                const bPending = (b.approval_status ?? 'approved') === 'pending' ? 0 : 1;
                if (aPending !== bPending) return aPending - bPending;
                return a.id - b.id;
            });
    }, [users, search, roleFilter, approvalFilter]);

    const openApproveModal = (target: UserSummary) => {
        setApprovingTarget(target);
        const fallbackRole = roles.find((r) => r.slug === 'operator-keamanan') ?? roles[0];
        setApprovalRoleId(target.role_id ? String(target.role_id) : fallbackRole ? String(fallbackRole.id) : '');
    };

    const submitApproveUser = (e: React.FormEvent) => {
        e.preventDefault();
        if (!approvingTarget) return;
        setSubmittingApproval(true);
        router.post(
            `/users/${approvingTarget.id}/approval`,
            {
                decision: 'approve',
                role_id: approvalRoleId ? Number(approvalRoleId) : undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => setApprovingTarget(null),
                onFinish: () => setSubmittingApproval(false),
            },
        );
    };

    const openRejectModal = (target: UserSummary) => {
        setRejectingTarget(target);
        setRejectionReason(target.approval_reason ?? '');
    };

    const submitRejectUser = (e: React.FormEvent) => {
        e.preventDefault();
        if (!rejectingTarget) return;
        setSubmittingApproval(true);
        router.post(
            `/users/${rejectingTarget.id}/approval`,
            {
                decision: 'reject',
                reason: rejectionReason.trim(),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setRejectingTarget(null);
                    setRejectionReason('');
                },
                onFinish: () => setSubmittingApproval(false),
            },
        );
    };

    const openCreateUser = () => {
        setEditingUser(null);
        setUserName('');
        setUserEmail('');
        const defaultRole = roles.find((r) => r.slug === 'operator-keamanan') ?? roles[0];
        setUserRoleId(defaultRole ? String(defaultRole.id) : '');
        setUserPassword('');
        setUserPasswordConfirm('');
        setUserModalOpen(true);
    };

    const openEditUser = (target: UserSummary) => {
        setEditingUser(target);
        setUserName(toCapitalizedWords(target.name));
        setUserEmail(target.email);
        setUserRoleId(target.role_id ? String(target.role_id) : roles[0] ? String(roles[0].id) : '');
        setUserPassword('');
        setUserPasswordConfirm('');
        setUserModalOpen(true);
    };

    const submitUser = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingUser(true);

        const payload: Record<string, string | number | undefined> = {
            name: toCapitalizedWords(userName.trim()),
            email: userEmail.trim().toLowerCase(),
            role_id: Number(userRoleId),
        };

        if (!editingUser || userPassword.trim() !== '') {
            payload.password = userPassword;
            payload.password_confirmation = userPasswordConfirm;
        }

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setUserModalOpen(false);
                setEditingUser(null);
            },
            onFinish: () => setSavingUser(false),
        };

        if (editingUser) {
            router.post(`/users/${editingUser.id}`, payload, options);
        } else {
            router.post('/users', payload, options);
        }
    };

    const confirmDeleteUser = () => {
        if (!deletingUserTarget) return;
        setDeletingUser(true);
        router.delete(`/users/${deletingUserTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeletingUser(false);
                setDeletingUserTarget(null);
            },
        });
    };

    const openCreateRole = () => {
        setEditingRole(null);
        setRoleName('');
        setRoleDescription('');
        setRolePermissions(['view_dashboard', 'view_monitor', 'view_alerts']);
        setRoleModalOpen(true);
    };

    const openEditRole = (role: ManagedRole) => {
        setEditingRole(role);
        setRoleName(toCapitalizedWords(role.name));
        setRoleDescription(role.description ?? '');
        setRolePermissions([...role.permissions]);
        setRoleModalOpen(true);
    };

    const toggleRolePermission = (key: string) => {
        setRolePermissions((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
    };

    const submitRole = (e: React.FormEvent) => {
        e.preventDefault();
        setSavingRole(true);

        const payload = {
            name: toCapitalizedWords(roleName.trim()),
            description: roleDescription.trim() || null,
            permissions: rolePermissions,
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setRoleModalOpen(false);
                setEditingRole(null);
            },
            onFinish: () => setSavingRole(false),
        };

        if (editingRole) {
            router.post(`/roles/${editingRole.id}`, payload, options);
        } else {
            router.post('/roles', payload, options);
        }
    };

    const confirmDeleteRole = () => {
        if (!deletingRoleTarget) return;
        setDeletingRole(true);
        router.delete(`/roles/${deletingRoleTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeletingRole(false);
                setDeletingRoleTarget(null);
            },
        });
    };

    const inputClassName =
        'h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400';

    return (
        <AppLayout currentPath="/access-control">
            <Head title={t('users.headTitle')} />

            {/* Header */}
            <PageHeader
                title={t('users.title')}
                subtitle={t('users.subtitle')}
                actions={
                    <>
                        <button
                            type="button"
                            onClick={openCreateRole}
                            className="inline-flex h-9.5 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            {t('users.addRole')}
                        </button>
                        <button
                            type="button"
                            onClick={openCreateUser}
                            className="inline-flex h-9.5 cursor-pointer items-center rounded-lg bg-[#dc2626] px-4 text-sm font-medium text-white shadow-xs transition hover:bg-[#b91c1c]"
                        >
                            {t('users.addUser')}
                        </button>
                    </>
                }
            />

            {/* Tab Switcher */}
            <div className="mb-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-[#161615] dark:shadow-none">
                <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition ${
                        activeTab === 'users'
                            ? 'bg-slate-900 text-white dark:bg-[#eeeeec] dark:text-[#1C1C1A]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A09A] dark:hover:text-white'
                    }`}
                >
                    {t('users.tabUsers', { count: users.length })}
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('roles')}
                    className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition ${
                        activeTab === 'roles'
                            ? 'bg-slate-900 text-white dark:bg-[#eeeeec] dark:text-[#1C1C1A]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#A1A09A] dark:hover:text-white'
                    }`}
                >
                    {t('users.tabRoles', { count: roles.length })}
                </button>
            </div>

            {activeTab === 'users' ? (
                <section className="flex flex-col gap-5">
                    {approvalCounts.pending > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100">
                            <div>
                                <p className="font-semibold">
                                    {t('users.pendingQueueTitle', { count: approvalCounts.pending })}
                                </p>
                                <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200/90">
                                    {t('users.pendingQueueDesc')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setApprovalFilter(approvalFilter === 'pending' ? 'all' : 'pending')}
                                className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-[#161615] dark:text-amber-200 dark:hover:bg-amber-900/50"
                            >
                                {approvalFilter === 'pending'
                                    ? t('users.showAllStatusBtn')
                                    : t('users.filterPendingBtn', { count: approvalCounts.pending })}
                            </button>
                        </div>
                    )}

                    {/* Filter Bar */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4 dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none">
                        <div className="flex flex-col gap-1.5 sm:col-span-2">
                            <label
                                htmlFor="user_search"
                                className="text-xs font-medium text-slate-600 dark:text-[#A1A09A]"
                            >
                                {t('users.searchLabel')}
                            </label>
                            <input
                                id="user_search"
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t('users.searchPlaceholder')}
                                className={inputClassName}
                            />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="user_role_filter"
                                className="text-xs font-medium text-slate-600 dark:text-[#A1A09A]"
                            >
                                {t('users.filterRoleLabel')}
                            </label>
                            <select
                                id="user_role_filter"
                                value={roleFilter}
                                onChange={(e) => setRoleFilter(e.target.value)}
                                className={inputClassName}
                            >
                                <option value="all">{t('users.allRolesOption', { count: users.length })}</option>
                                {roles.map((r) => (
                                    <option key={r.id} value={String(r.id)}>
                                        {translateRoleMeta(t, r).name} ({r.users_count})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="user_approval_filter"
                                className="text-xs font-medium text-slate-600 dark:text-[#A1A09A]"
                            >
                                {t('users.filterApprovalLabel')}
                            </label>
                            <select
                                id="user_approval_filter"
                                value={approvalFilter}
                                onChange={(e) => setApprovalFilter(e.target.value as ApprovalFilter)}
                                className={inputClassName}
                            >
                                <option value="all">
                                    {t('users.approvalAllOption', { count: approvalCounts.all })}
                                </option>
                                <option value="pending">
                                    {t('users.approvalPendingOption', { count: approvalCounts.pending })}
                                </option>
                                <option value="approved">
                                    {t('users.approvalApprovedOption', { count: approvalCounts.approved })}
                                </option>
                                <option value="rejected">
                                    {t('users.approvalRejectedOption', { count: approvalCounts.rejected })}
                                </option>
                            </select>
                        </div>
                    </div>

                    {/* Users Table (Desktop) & Cards (Mobile) */}
                    {filteredUsers.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#161615] dark:text-[#A1A09A]">
                            {t('users.emptyUsers')}
                        </div>
                    ) : (
                        <>
                            <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-[#0f1115] dark:text-[#A1A09A]">
                                        <tr>
                                            <th className="px-4 py-3">{t('users.colName')}</th>
                                            <th className="px-4 py-3">{t('users.colEmail')}</th>
                                            <th className="px-4 py-3">{t('users.colApprovalStatus')}</th>
                                            <th className="px-4 py-3">{t('users.colRole')}</th>
                                            <th className="px-4 py-3">{t('users.colPermissions')}</th>
                                            <th className="px-4 py-3 text-right">{t('users.colAction')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {filteredUsers.map((item) => {
                                            const isSelf = currentUserId === item.id;
                                            const permCount = item.role?.permissions.length ?? permissionCatalog.length;
                                            const approvalStatus: ApprovalStatus = item.approval_status ?? 'approved';
                                            const approvalLabel =
                                                approvalStatus === 'pending'
                                                    ? t('users.statusPending')
                                                    : approvalStatus === 'rejected'
                                                      ? t('users.statusRejected')
                                                      : t('users.statusApproved');

                                            return (
                                                <tr
                                                    key={item.id}
                                                    className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                                                >
                                                    <td className="px-4 py-3.5">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-medium capitalize text-slate-900 dark:text-white">
                                                                {item.name}
                                                            </span>
                                                            {isSelf && (
                                                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                                    {t('users.youBadge')}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {(item.department || item.job_title) && (
                                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                                                {[item.department, item.job_title]
                                                                    .filter(Boolean)
                                                                    .join(' • ')}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-slate-600 dark:text-[#A1A09A]">
                                                        {item.email}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        <span
                                                            className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${APPROVAL_BADGE_CLASSES[approvalStatus]}`}
                                                        >
                                                            {approvalLabel}
                                                        </span>
                                                        {approvalStatus === 'rejected' && item.approval_reason && (
                                                            <p className="mt-1 max-w-xs text-xs text-red-600 dark:text-red-400">
                                                                {item.approval_reason}
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-800 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200">
                                                            {item.role
                                                                ? translateRoleMeta(t, item.role).name
                                                                : t('users.defaultFullAccess')}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-[#A1A09A]">
                                                        {t('users.permRatio', {
                                                            count: permCount,
                                                            total: permissionCatalog.length,
                                                        })}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-right">
                                                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                                            {approvalStatus !== 'approved' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openApproveModal(item)}
                                                                    className="cursor-pointer rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                                                                >
                                                                    {t('users.approveBtn')}
                                                                </button>
                                                            )}
                                                            {!isSelf && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openRejectModal(item)}
                                                                    className="cursor-pointer rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/60"
                                                                >
                                                                    {approvalStatus === 'rejected'
                                                                        ? t('users.editRejectReasonBtn')
                                                                        : t('users.rejectBtn')}
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditUser(item)}
                                                                className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                                                            >
                                                                {t('users.editBtn')}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={isSelf}
                                                                onClick={() => setDeletingUserTarget(item)}
                                                                className="cursor-pointer rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/70 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-950/50"
                                                            >
                                                                {t('users.deleteBtn')}
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Card List */}
                            <div className="flex flex-col gap-3 md:hidden">
                                {filteredUsers.map((item) => {
                                    const isSelf = currentUserId === item.id;
                                    const permCount = item.role?.permissions.length ?? permissionCatalog.length;
                                    const approvalStatus: ApprovalStatus = item.approval_status ?? 'approved';
                                    const approvalLabel =
                                        approvalStatus === 'pending'
                                            ? t('users.statusPending')
                                            : approvalStatus === 'rejected'
                                              ? t('users.statusRejected')
                                              : t('users.statusApproved');

                                    return (
                                        <div
                                            key={item.id}
                                            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h2 className="truncate text-sm font-semibold capitalize text-slate-900 dark:text-white">
                                                            {item.name}
                                                        </h2>
                                                        {isSelf && (
                                                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                                {t('users.youBadge')}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-[#A1A09A]">
                                                        {item.email}
                                                    </p>
                                                    {(item.department || item.job_title) && (
                                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                                            {[item.department, item.job_title]
                                                                .filter(Boolean)
                                                                .join(' • ')}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex shrink-0 flex-col items-end gap-1">
                                                    <span
                                                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${APPROVAL_BADGE_CLASSES[approvalStatus]}`}
                                                    >
                                                        {approvalLabel}
                                                    </span>
                                                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium capitalize text-slate-800 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200">
                                                        {item.role
                                                            ? translateRoleMeta(t, item.role).name
                                                            : t('users.defaultShort')}
                                                    </span>
                                                </div>
                                            </div>

                                            {approvalStatus === 'rejected' && item.approval_reason && (
                                                <p className="mt-2 rounded-md border border-red-200/80 bg-red-50/70 px-2.5 py-1.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                                                    {item.approval_reason}
                                                </p>
                                            )}

                                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                                                <span className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                                    {t('users.permRatio', {
                                                        count: permCount,
                                                        total: permissionCatalog.length,
                                                    })}
                                                </span>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {approvalStatus !== 'approved' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openApproveModal(item)}
                                                            className="cursor-pointer rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200"
                                                        >
                                                            {t('users.approveBtn')}
                                                        </button>
                                                    )}
                                                    {!isSelf && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openRejectModal(item)}
                                                            className="cursor-pointer rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200"
                                                        >
                                                            {approvalStatus === 'rejected'
                                                                ? t('users.editRejectReasonBtn')
                                                                : t('users.rejectBtn')}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditUser(item)}
                                                        className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                                                    >
                                                        {t('users.editBtn')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSelf}
                                                        onClick={() => setDeletingUserTarget(item)}
                                                        className="cursor-pointer rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/70 dark:bg-transparent dark:text-red-400"
                                                    >
                                                        {t('users.deleteBtn')}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </section>
            ) : (
                <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {roles.map((role) => {
                        const localizedRole = translateRoleMeta(t, role);
                        return (
                            <article
                                key={role.id}
                                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                                        <div className="min-w-0">
                                            <h2 className="truncate text-base font-semibold capitalize text-slate-900 dark:text-white">
                                                {localizedRole.name}
                                            </h2>
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                                {t('users.roleCardStats', {
                                                    users: role.users_count,
                                                    perms: role.permissions.length,
                                                })}
                                            </p>
                                        </div>
                                        {role.is_system && (
                                            <span className="shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-300">
                                                {t('users.systemRoleBadge')}
                                            </span>
                                        )}
                                    </div>

                                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                                        {localizedRole.description || t('users.noRoleDescription')}
                                    </p>

                                    <div className="mt-4 flex flex-wrap gap-1.5">
                                        {role.permissions.map((permKey) => (
                                            <span
                                                key={permKey}
                                                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-300"
                                            >
                                                {permissionLabelMap.get(permKey) ?? permKey}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                                    <button
                                        type="button"
                                        onClick={() => openEditRole(role)}
                                        className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        {t('users.editRolePermsBtn')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={role.is_system || role.users_count > 0}
                                        onClick={() => setDeletingRoleTarget(role)}
                                        title={
                                            role.is_system
                                                ? t('users.deleteRoleSystemTitle')
                                                : role.users_count > 0
                                                  ? t('users.deleteRoleInUseTitle')
                                                  : t('users.deleteRoleTitle')
                                        }
                                        className="cursor-pointer rounded-lg border border-red-200 bg-white px-3.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/70 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-950/50"
                                    >
                                        {t('users.deleteBtn')}
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </section>
            )}

            {/* Modal Tambah / Edit Pengguna */}
            {userModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                                {editingUser ? t('users.editUserModalTitle') : t('users.addUserModalTitle')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setUserModalOpen(false)}
                                className="cursor-pointer rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                {t('users.closeBtn')}
                            </button>
                        </div>

                        <form onSubmit={submitUser} className="flex flex-col gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="managed_user_name" className="text-xs font-medium">
                                    {t('users.fullNameLabel')}
                                </label>
                                <input
                                    id="managed_user_name"
                                    type="text"
                                    required
                                    value={userName}
                                    onChange={(e) => setUserName(toCapitalizedWords(e.target.value))}
                                    placeholder={t('users.fullNamePlaceholder')}
                                    className={`${inputClassName} capitalize`}
                                />
                                {errors.name && <p className="text-xs text-red-600">{errors.name}</p>}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="managed_user_email" className="text-xs font-medium">
                                    {t('users.emailLabel')}
                                </label>
                                <input
                                    id="managed_user_email"
                                    type="email"
                                    required
                                    value={userEmail}
                                    onChange={(e) => setUserEmail(e.target.value)}
                                    placeholder={t('users.emailPlaceholder')}
                                    className={inputClassName}
                                />
                                {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="managed_user_role" className="text-xs font-medium">
                                    {t('users.roleAndPermsLabel')}
                                </label>
                                <select
                                    id="managed_user_role"
                                    required
                                    value={userRoleId}
                                    onChange={(e) => setUserRoleId(e.target.value)}
                                    className={inputClassName}
                                >
                                    {roles.map((r) => (
                                        <option key={r.id} value={String(r.id)}>
                                            {t('users.roleOptionPerms', {
                                                name: translateRoleMeta(t, r).name,
                                                count: r.permissions.length,
                                            })}
                                        </option>
                                    ))}
                                </select>
                                {errors.role_id && <p className="text-xs text-red-600">{errors.role_id}</p>}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="managed_user_password" className="text-xs font-medium">
                                    {editingUser ? t('users.newPasswordOptionalLabel') : t('users.passwordLabel')}
                                </label>
                                <PasswordInput
                                    id="managed_user_password"
                                    name="password"
                                    value={userPassword}
                                    onChange={(e) => setUserPassword(e.target.value)}
                                    required={!editingUser}
                                    placeholder={
                                        editingUser
                                            ? t('users.newPasswordOptionalPlaceholder')
                                            : t('users.passwordMinPlaceholder')
                                    }
                                    className={`${inputClassName} pr-10`}
                                />
                                {errors.password && <p className="text-xs text-red-600">{errors.password}</p>}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="managed_user_password_confirm" className="text-xs font-medium">
                                    {t('users.passwordConfirmLabel')}
                                </label>
                                <PasswordInput
                                    id="managed_user_password_confirm"
                                    name="password_confirmation"
                                    value={userPasswordConfirm}
                                    onChange={(e) => setUserPasswordConfirm(e.target.value)}
                                    required={!editingUser || userPassword.trim() !== ''}
                                    placeholder={t('users.passwordConfirmPlaceholder')}
                                    className={`${inputClassName} pr-10`}
                                />
                            </div>

                            <div className="mt-2 flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                                <button
                                    type="button"
                                    disabled={savingUser}
                                    onClick={() => setUserModalOpen(false)}
                                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                                >
                                    {t('users.cancelBtn')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingUser}
                                    className="cursor-pointer rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#b91c1c] disabled:opacity-50"
                                >
                                    {savingUser
                                        ? t('users.savingBtn')
                                        : editingUser
                                          ? t('users.saveChangesBtn')
                                          : t('users.saveUserBtn')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Tambah / Edit Role */}
            {roleModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                                {editingRole
                                    ? t('users.editRoleModalTitle', { name: translateRoleMeta(t, editingRole).name })
                                    : t('users.addRoleModalTitle')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setRoleModalOpen(false)}
                                className="cursor-pointer rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                {t('users.closeBtn')}
                            </button>
                        </div>

                        <form onSubmit={submitRole} className="flex flex-col gap-4">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="role_name" className="text-xs font-medium">
                                        {t('users.roleNameLabel')}
                                    </label>
                                    <input
                                        id="role_name"
                                        type="text"
                                        required
                                        value={roleName}
                                        onChange={(e) => setRoleName(toCapitalizedWords(e.target.value))}
                                        placeholder={t('users.roleNamePlaceholder')}
                                        className={`${inputClassName} capitalize`}
                                    />
                                    {errors.name && <p className="text-xs text-red-600">{errors.name}</p>}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="role_description" className="text-xs font-medium">
                                        {t('users.roleDescLabel')}
                                    </label>
                                    <input
                                        id="role_description"
                                        type="text"
                                        value={roleDescription}
                                        onChange={(e) => setRoleDescription(e.target.value)}
                                        placeholder={t('users.roleDescPlaceholder')}
                                        className={inputClassName}
                                    />
                                    {errors.description && <p className="text-xs text-red-600">{errors.description}</p>}
                                </div>
                            </div>

                            <div>
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-900 dark:text-white">
                                        {t('users.assignPermsTitle', {
                                            selected: rolePermissions.length,
                                            total: permissionCatalog.length,
                                        })}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setRolePermissions(permissionCatalog.map((p) => p.key))}
                                            className="cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            {t('users.selectAllBtn')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setRolePermissions([])}
                                            className="cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                        >
                                            {t('users.clearAllBtn')}
                                        </button>
                                    </div>
                                </div>

                                {errors.permissions && (
                                    <p className="mb-2 text-xs text-red-600">{errors.permissions}</p>
                                )}

                                <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0f1115]">
                                    {permissionGroups.map((group) => (
                                        <div key={group.title}>
                                            <h3 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                                {group.title}
                                            </h3>
                                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                {group.items.map((perm) => {
                                                    const checked = rolePermissions.includes(perm.key);
                                                    return (
                                                        <label
                                                            key={perm.key}
                                                            className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition ${
                                                                checked
                                                                    ? 'border-red-300 bg-white ring-1 ring-red-200 dark:border-red-800 dark:bg-[#161615] dark:ring-red-900/60'
                                                                    : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#161615]/60'
                                                            }`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => toggleRolePermission(perm.key)}
                                                                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#dc2626]"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="font-medium text-slate-900 dark:text-white">
                                                                    {perm.label}
                                                                </p>
                                                                <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-[#A1A09A]">
                                                                    {perm.description}
                                                                </p>
                                                            </div>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="mt-2 flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                                <button
                                    type="button"
                                    disabled={savingRole}
                                    onClick={() => setRoleModalOpen(false)}
                                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                                >
                                    {t('users.cancelBtn')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingRole}
                                    className="cursor-pointer rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#b91c1c] disabled:opacity-50"
                                >
                                    {savingRole
                                        ? t('users.savingBtn')
                                        : editingRole
                                          ? t('users.saveRoleBtn')
                                          : t('users.createRoleBtn')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Setujui Pendaftaran Pengguna */}
            {approvingTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <h2 className="mb-2 text-base font-semibold text-slate-900 dark:text-white">
                            {t('users.approveModalTitle')}
                        </h2>
                        <p className="mb-4 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                            {t('users.approveModalDesc', {
                                name: approvingTarget.name,
                                email: approvingTarget.email,
                            })}
                        </p>
                        <form onSubmit={submitApproveUser} className="flex flex-col gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="approve_role_id" className="text-xs font-medium">
                                    {t('users.approveRoleLabel')}
                                </label>
                                <select
                                    id="approve_role_id"
                                    value={approvalRoleId}
                                    onChange={(e) => setApprovalRoleId(e.target.value)}
                                    className={inputClassName}
                                >
                                    {roles.map((r) => (
                                        <option key={r.id} value={String(r.id)}>
                                            {t('users.roleOptionPerms', {
                                                name: translateRoleMeta(t, r).name,
                                                count: r.permissions.length,
                                            })}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                                <button
                                    type="button"
                                    disabled={submittingApproval}
                                    onClick={() => setApprovingTarget(null)}
                                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                                >
                                    {t('users.cancelBtn')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={submittingApproval}
                                    className="cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                >
                                    {submittingApproval ? t('users.savingBtn') : t('users.confirmApproveBtn')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Tolak Pendaftaran Pengguna */}
            {rejectingTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <h2 className="mb-2 text-base font-semibold text-red-600 dark:text-red-400">
                            {t('users.rejectModalTitle')}
                        </h2>
                        <p className="mb-4 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                            {t('users.rejectModalDesc', {
                                name: rejectingTarget.name,
                                email: rejectingTarget.email,
                            })}
                        </p>
                        <form onSubmit={submitRejectUser} className="flex flex-col gap-4">
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="reject_reason" className="text-xs font-medium">
                                    {t('users.rejectReasonLabel')}
                                </label>
                                <textarea
                                    id="reject_reason"
                                    required
                                    rows={3}
                                    value={rejectionReason}
                                    onChange={(e) => setRejectionReason(e.target.value)}
                                    placeholder={t('users.rejectReasonPlaceholder')}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400"
                                />
                                {errors.reason && <p className="text-xs text-red-600">{errors.reason}</p>}
                            </div>
                            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                                <button
                                    type="button"
                                    disabled={submittingApproval}
                                    onClick={() => setRejectingTarget(null)}
                                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                                >
                                    {t('users.cancelBtn')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={submittingApproval || rejectionReason.trim() === ''}
                                    className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                                >
                                    {submittingApproval ? t('users.savingBtn') : t('users.confirmRejectBtn')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Konfirmasi Hapus Pengguna */}
            {deletingUserTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <h2 className="mb-2 text-base font-semibold text-red-600 dark:text-red-400">
                            {t('users.deleteUserModalTitle')}
                        </h2>
                        <p className="mb-5 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                            {t('users.deleteUserConfirmText', {
                                name: deletingUserTarget.name,
                                email: deletingUserTarget.email,
                            })}
                        </p>
                        <div className="flex justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={deletingUser}
                                onClick={() => setDeletingUserTarget(null)}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                            >
                                {t('users.cancelBtn')}
                            </button>
                            <button
                                type="button"
                                disabled={deletingUser}
                                onClick={confirmDeleteUser}
                                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                            >
                                {deletingUser ? t('users.deletingBtn') : t('users.confirmDeleteBtn')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Konfirmasi Hapus Role */}
            {deletingRoleTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <h2 className="mb-2 text-base font-semibold text-red-600 dark:text-red-400">
                            {t('users.deleteRoleModalTitle')}
                        </h2>
                        <p className="mb-5 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                            {t('users.deleteRoleConfirmText', { name: translateRoleMeta(t, deletingRoleTarget).name })}
                        </p>
                        <div className="flex justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={deletingRole}
                                onClick={() => setDeletingRoleTarget(null)}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200"
                            >
                                {t('users.cancelBtn')}
                            </button>
                            <button
                                type="button"
                                disabled={deletingRole}
                                onClick={confirmDeleteRole}
                                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                            >
                                {deletingRole ? t('users.deletingBtn') : t('users.confirmDeleteBtn')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
