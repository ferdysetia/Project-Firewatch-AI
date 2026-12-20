import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import AppLayout from '../../layouts/AppLayout';
import { getIntlLocale } from '../../lib/i18n';
import type { DeletionScope, FireAlertDeletionLog, Paginator } from '../../types/fire';

interface DeletionLogCounts {
    all: number;
    single: number;
    selected: number;
    all_scope: number;
}

interface DeletionLogFilters {
    scope: string;
    search: string;
    date_from: string;
    date_to: string;
    sort: string;
}

interface DeletionLogsIndexProps {
    logs: Paginator<FireAlertDeletionLog>;
    active_scope: string;
    counts: DeletionLogCounts;
    filters: DeletionLogFilters;
}

const SCOPE_CLASSES: Record<DeletionScope, string> = {
    single: 'bg-slate-100 text-slate-700 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
    selected: 'bg-blue-50 text-blue-800 ring-1 ring-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800',
    all: 'bg-red-50 text-red-800 ring-1 ring-red-300 dark:bg-red-950/70 dark:text-red-300 dark:ring-red-800',
};

function formatDateTimeWithSeconds(iso: string, intlLocale: string): string {
    return new Date(iso).toLocaleString(intlLocale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    });
}

export default function DeletionLogsIndex({ logs, active_scope, counts, filters }: DeletionLogsIndexProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);
    const [scope, setScope] = useState(active_scope || 'everything');
    const [search, setSearch] = useState(filters.search ?? '');
    const [dateFrom, setDateFrom] = useState(filters.date_from ?? '');
    const [dateTo, setDateTo] = useState(filters.date_to ?? '');
    const [sort, setSort] = useState(filters.sort ?? 'newest');

    const buildQueryUrl = (overrideScope?: string) => {
        const params = new URLSearchParams();
        const sc = overrideScope ?? scope;
        if (sc && sc !== 'everything') params.set('scope', sc);
        if (search.trim()) params.set('search', search.trim());
        if (dateFrom) params.set('date_from', dateFrom);
        if (dateTo) params.set('date_to', dateTo);
        if (sort && sort !== 'newest') params.set('sort', sort);
        const qs = params.toString();
        return qs ? `/audit-logs?${qs}` : '/audit-logs';
    };

    const applyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(buildQueryUrl(), {}, { preserveState: true, preserveScroll: true });
    };

    const handleScopeChange = (nextScope: string) => {
        setScope(nextScope);
        router.get(buildQueryUrl(nextScope), {}, { preserveState: true, preserveScroll: true });
    };

    const resetFilters = () => {
        setScope('everything');
        setSearch('');
        setDateFrom('');
        setDateTo('');
        setSort('newest');
        router.get('/audit-logs', {}, { preserveState: false });
    };

    const inputClassName =
        'h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400';

    const scopeLabels: Record<DeletionScope, string> = {
        single: t('deletionLogs.scopeBadges.single'),
        selected: t('deletionLogs.scopeBadges.selected'),
        all: t('deletionLogs.scopeBadges.all'),
    };

    return (
        <AppLayout currentPath="/audit-logs">
            <Head title={t('deletionLogs.headTitle')} />

            <PageHeader
                title={t('deletionLogs.title')}
                subtitle={t('deletionLogs.subtitle')}
                actions={
                    <Link
                        href="/fire-alerts"
                        className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 sm:text-sm dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        {t('deletionLogs.backToAlerts')}
                    </Link>
                }
            />

            <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <strong>{t('deletionLogs.securityNoteTitle')}</strong> {t('deletionLogs.securityNoteBody')}
            </div>

            {/* Kontainer Filter Terpadu (Termasuk Dropdown Kategori) */}
            <form
                onSubmit={applyFilters}
                className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 lg:items-end dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none"
            >
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="log_search" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('deletionLogs.searchLabel')}
                    </label>
                    <input
                        id="log_search"
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('deletionLogs.searchPlaceholder')}
                        className={inputClassName}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="log_scope" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('deletionLogs.scopeLabel')}
                    </label>
                    <select
                        id="log_scope"
                        value={scope}
                        onChange={(e) => handleScopeChange(e.target.value)}
                        className={inputClassName}
                    >
                        <option value="everything">{t('deletionLogs.scopeEverything', { count: counts.all })}</option>
                        <option value="single">{t('deletionLogs.scopeSingle', { count: counts.single })}</option>
                        <option value="selected">{t('deletionLogs.scopeSelected', { count: counts.selected })}</option>
                        <option value="all">{t('deletionLogs.scopeAll', { count: counts.all_scope })}</option>
                    </select>
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="log_date_from" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('deletionLogs.dateFrom')}
                    </label>
                    <input
                        id="log_date_from"
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className={inputClassName}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="log_date_to" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('deletionLogs.dateTo')}
                    </label>
                    <input
                        id="log_date_to"
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className={inputClassName}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="log_sort" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('deletionLogs.sortBy')}
                    </label>
                    <select
                        id="log_sort"
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                        className={inputClassName}
                    >
                        <option value="newest">{t('deletionLogs.sortNewest')}</option>
                        <option value="oldest">{t('deletionLogs.sortOldest')}</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="submit"
                        className="inline-flex h-9.5 flex-1 items-center justify-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:bg-white"
                    >
                        {t('deletionLogs.applyBtn')}
                    </button>
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="inline-flex h-9.5 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        {t('deletionLogs.resetBtn')}
                    </button>
                </div>
            </form>

            {logs.data.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs dark:border-[#fffaed2d] dark:bg-[#161615] dark:text-[#A1A09A]">
                    {t('deletionLogs.emptyFiltered')}
                </div>
            ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs capitalize text-slate-600 dark:border-slate-800 dark:bg-[#0f1115] dark:text-slate-300">
                            <tr>
                                <th className="px-4 py-3 font-medium">{t('deletionLogs.colDeletedAt')}</th>
                                <th className="px-4 py-3 font-medium">{t('deletionLogs.colDeletedBy')}</th>
                                <th className="px-4 py-3 font-medium">{t('deletionLogs.colEvidence')}</th>
                                <th className="px-4 py-3 font-medium">{t('deletionLogs.colLastStatus')}</th>
                                <th className="px-4 py-3 font-medium">{t('deletionLogs.colMethod')}</th>
                                <th className="px-4 py-3 font-medium">{t('deletionLogs.colReason')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {logs.data.map((log) => {
                                const scopeClasses = SCOPE_CLASSES[log.deletion_scope] ?? SCOPE_CLASSES.single;
                                const scopeLabel = scopeLabels[log.deletion_scope] ?? scopeLabels.single;

                                return (
                                    <tr key={log.id} className="align-top">
                                        <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-800 dark:text-slate-200">
                                            {formatDateTimeWithSeconds(log.deleted_at, intlLocale)}
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium capitalize text-slate-900 dark:text-white">
                                                {log.deleted_by_name}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                                {log.deleted_by_email}
                                            </p>
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium capitalize text-slate-900 dark:text-white">
                                                Alert #{log.original_alert_id} &bull; {log.camera_label}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                                <span className="font-semibold capitalize text-red-600 dark:text-red-400">
                                                    {log.detected_label} ({log.confidence.toFixed(1)}%)
                                                </span>{' '}
                                                &bull; {t('deletionLogs.detectedPrefix')}{' '}
                                                {formatDateTimeWithSeconds(log.detected_at, intlLocale)}
                                            </p>
                                            <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-[#A1A09A]">
                                                {log.snapshot_path}
                                            </p>
                                            {log.snapshot_sha256 && (
                                                <p className="mt-0.5 font-mono text-[10px] break-all text-emerald-700 dark:text-emerald-400">
                                                    {t('deletionLogs.photoShaPrefix')} {log.snapshot_sha256}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <StatusBadge status={log.alert_status} />
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span
                                                className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ${scopeClasses}`}
                                            >
                                                {scopeLabel}
                                            </span>
                                        </td>
                                        <td className="max-w-xs px-4 py-3 text-xs text-slate-600 dark:text-[#A1A09A]">
                                            {log.deletion_reason || '-'}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {logs.links.length > 3 && (
                <nav className="mt-6 flex flex-wrap items-center justify-center gap-1">
                    {logs.links.map((link, index) =>
                        link.url ? (
                            <Link
                                key={index}
                                href={link.url}
                                className={`rounded-md px-3 py-1.5 text-sm ${
                                    link.active
                                        ? 'bg-slate-900 font-semibold text-white dark:bg-[#eeeeec] dark:text-[#1C1C1A]'
                                        : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-[#161615] dark:text-[#A1A09A] dark:ring-[#fffaed2d]'
                                }`}
                                dangerouslySetInnerHTML={{ __html: link.label }}
                            />
                        ) : (
                            <span
                                key={index}
                                className="px-3 py-1.5 text-sm text-zinc-400"
                                dangerouslySetInnerHTML={{ __html: link.label }}
                            />
                        ),
                    )}
                </nav>
            )}
        </AppLayout>
    );
}
