import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import AppLayout from '../../layouts/AppLayout';
import { getIntlLocale } from '../../lib/i18n';
import type { FireAlert, Paginator } from '../../types/fire';

interface Counts {
    all: number;
    pending: number;
    confirmed_fire: number;
    false_alarm: number;
    resolved: number;
}

interface ActiveFilters {
    status: string;
    search: string;
    date_from: string;
    date_to: string;
    sort: string;
}

interface FireAlertsIndexProps {
    alerts: Paginator<FireAlert>;
    active_status: string;
    counts: Counts;
    filters: ActiveFilters;
}

type PendingDeleteAction =
    | { type: 'single'; alert: FireAlert }
    | { type: 'selected'; ids: number[] }
    | { type: 'all'; count: number };

function TrashIcon({ className = 'h-4 w-4' }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            aria-hidden="true"
        >
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
            <line x1="10" x2="10" y1="11" y2="17" />
            <line x1="14" x2="14" y1="11" y2="17" />
        </svg>
    );
}

function formatAlertTime(iso: string, intlLocale: string): string {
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

export default function FireAlertsIndex({ alerts, active_status, counts, filters }: FireAlertsIndexProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [pendingAction, setPendingAction] = useState<PendingDeleteAction | null>(null);
    const [deletionReason, setDeletionReason] = useState('');
    const [deleting, setDeleting] = useState(false);

    const [status, setStatus] = useState(active_status || 'all');
    const [search, setSearch] = useState(filters.search ?? '');
    const [dateFrom, setDateFrom] = useState(filters.date_from ?? '');
    const [dateTo, setDateTo] = useState(filters.date_to ?? '');
    const [sort, setSort] = useState(filters.sort ?? 'newest');

    useEffect(() => {
        const visibleIds = new Set(alerts.data.map((a) => a.id));
        setSelectedIds((prev) => prev.filter((id) => visibleIds.has(id)));
    }, [alerts.data]);

    const buildQueryUrl = (overrideStatus?: string) => {
        const params = new URLSearchParams();
        const st = overrideStatus ?? status;
        if (st && st !== 'all') params.set('status', st);
        if (search.trim()) params.set('search', search.trim());
        if (dateFrom) params.set('date_from', dateFrom);
        if (dateTo) params.set('date_to', dateTo);
        if (sort && sort !== 'newest') params.set('sort', sort);
        const qs = params.toString();
        return qs ? `/fire-alerts?${qs}` : '/fire-alerts';
    };

    const applyFilters = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(buildQueryUrl(), {}, { preserveState: true, preserveScroll: true });
    };

    const handleStatusChange = (nextStatus: string) => {
        setStatus(nextStatus);
        router.get(buildQueryUrl(nextStatus), {}, { preserveState: true, preserveScroll: true });
    };

    const resetFilters = () => {
        setStatus('all');
        setSearch('');
        setDateFrom('');
        setDateTo('');
        setSort('newest');
        router.get('/fire-alerts', {}, { preserveState: false });
    };

    const allPageSelected = alerts.data.length > 0 && alerts.data.every((item) => selectedIds.includes(item.id));

    const toggleSelectAllOnPage = () => {
        if (allPageSelected) {
            setSelectedIds([]);
        } else {
            setSelectedIds(alerts.data.map((item) => item.id));
        }
    };

    const toggleOne = (id: number) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const openConfirmModal = (action: PendingDeleteAction) => {
        setDeletionReason('');
        setPendingAction(action);
    };

    const closeConfirmModal = () => {
        if (deleting) {
            return;
        }
        setPendingAction(null);
        setDeletionReason('');
    };

    const executeDelete = () => {
        if (!pendingAction) {
            return;
        }

        setDeleting(true);
        const reason = deletionReason.trim() || undefined;

        if (pendingAction.type === 'single') {
            router.delete(`/fire-alerts/${pendingAction.alert.slug}`, {
                data: { deletion_reason: reason },
                preserveScroll: true,
                onFinish: () => {
                    setDeleting(false);
                    setPendingAction(null);
                    setDeletionReason('');
                },
            });
            return;
        }

        router.post(
            '/fire-alerts/deletions',
            {
                scope: pendingAction.type === 'selected' ? 'selected' : 'all',
                ids: pendingAction.type === 'selected' ? pendingAction.ids : undefined,
                status_filter: status !== 'all' ? status : undefined,
                deletion_reason: reason,
            },
            {
                preserveScroll: true,
                onFinish: () => {
                    setDeleting(false);
                    setPendingAction(null);
                    setDeletionReason('');
                    setSelectedIds([]);
                },
            },
        );
    };

    const activeCountForStatus =
        status === 'pending'
            ? counts.pending
            : status === 'confirmed_fire'
              ? counts.confirmed_fire
              : status === 'false_alarm'
                ? counts.false_alarm
                : status === 'resolved'
                  ? counts.resolved
                  : counts.all;

    const inputClassName =
        'h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400';

    return (
        <AppLayout currentPath="/fire-alerts">
            <Head title={t('fireAlerts.headTitle')} />

            {/* Header Halaman */}
            <PageHeader
                title={t('fireAlerts.indexTitle')}
                subtitle={t('fireAlerts.indexSubtitle')}
                actions={
                    <>
                        <Link
                            href="/audit-logs"
                            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            {t('fireAlerts.auditLogsBtn')}
                        </Link>
                        <Link
                            href="/live-monitor"
                            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#dc2626] px-3.5 text-xs font-medium text-white shadow-xs transition hover:bg-[#b91c1c]"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                            >
                                <path d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4z" />
                                <rect x="3" y="6" width="12" height="12" rx="2" />
                            </svg>
                            <span>{t('fireAlerts.liveMonitorBtn')}</span>
                        </Link>
                    </>
                }
            />

            {/* Kontainer Filter Terpadu (Termasuk Dropdown Status) */}
            <form
                onSubmit={applyFilters}
                className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 lg:items-end dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none"
            >
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="alert_search" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('fireAlerts.searchLabel')}
                    </label>
                    <input
                        id="alert_search"
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('fireAlerts.searchPlaceholder')}
                        className={inputClassName}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="alert_status" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('fireAlerts.filterStatus')}
                    </label>
                    <select
                        id="alert_status"
                        value={status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className={inputClassName}
                    >
                        <option value="all">{t('fireAlerts.statusAllCount', { count: counts.all })}</option>
                        <option value="pending">{t('fireAlerts.statusPendingCount', { count: counts.pending })}</option>
                        <option value="confirmed_fire">
                            {t('fireAlerts.statusConfirmedCount', { count: counts.confirmed_fire })}
                        </option>
                        <option value="false_alarm">
                            {t('fireAlerts.statusFalseCount', { count: counts.false_alarm })}
                        </option>
                        <option value="resolved">
                            {t('fireAlerts.statusResolvedCount', { count: counts.resolved })}
                        </option>
                    </select>
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="alert_date_from" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('fireAlerts.dateFrom')}
                    </label>
                    <input
                        id="alert_date_from"
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className={inputClassName}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="alert_date_to" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('fireAlerts.dateTo')}
                    </label>
                    <input
                        id="alert_date_to"
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className={inputClassName}
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label htmlFor="alert_sort" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t('fireAlerts.sortBy')}
                    </label>
                    <select
                        id="alert_sort"
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                        className={inputClassName}
                    >
                        <option value="newest">{t('fireAlerts.sortNewest')}</option>
                        <option value="oldest">{t('fireAlerts.sortOldest')}</option>
                        <option value="highest_confidence">{t('fireAlerts.sortHighestConf')}</option>
                        <option value="lowest_confidence">{t('fireAlerts.sortLowestConf')}</option>
                    </select>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="submit"
                        className="inline-flex h-9.5 flex-1 items-center justify-center rounded-lg bg-slate-900 px-3 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:bg-white"
                    >
                        {t('fireAlerts.applyBtn')}
                    </button>
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="inline-flex h-9.5 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        {t('fireAlerts.resetBtn')}
                    </button>
                </div>
            </form>

            {alerts.data.length > 0 && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none">
                    <div className="flex items-center gap-4">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm dark:text-slate-200">
                            <input
                                type="checkbox"
                                checked={allPageSelected}
                                onChange={toggleSelectAllOnPage}
                                className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#dc2626]"
                            />
                            <span>{t('fireAlerts.selectAllOnPage')}</span>
                        </label>

                        {selectedIds.length > 0 && (
                            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-300">
                                {t('fireAlerts.selectedCount', { count: selectedIds.length })}
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {selectedIds.length > 0 && (
                            <button
                                type="button"
                                onClick={() => openConfirmModal({ type: 'selected', ids: selectedIds })}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-red-700"
                            >
                                <TrashIcon className="h-3.5 w-3.5" />
                                <span>{t('fireAlerts.deleteSelected', { count: selectedIds.length })}</span>
                            </button>
                        )}

                        {activeCountForStatus > 0 && (
                            <button
                                type="button"
                                onClick={() => openConfirmModal({ type: 'all', count: activeCountForStatus })}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50/70 px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
                            >
                                <TrashIcon className="h-3.5 w-3.5" />
                                <span>
                                    {status !== 'all' ? t('fireAlerts.deleteAllInCategory') : t('fireAlerts.deleteAll')}{' '}
                                    ({activeCountForStatus})
                                </span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {alerts.data.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs dark:border-[#fffaed2d] dark:bg-[#161615] dark:text-[#A1A09A]">
                    {t('fireAlerts.emptyFiltered')}
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {alerts.data.map((alert) => {
                        const isSelected = selectedIds.includes(alert.id);
                        const sopTotal = alert.sop_checklist?.length ?? 0;
                        const sopDone = alert.sop_checklist?.filter((s) => s.completed).length ?? 0;

                        return (
                            <article
                                key={alert.id}
                                className={`group flex flex-col overflow-hidden rounded-xl bg-white shadow-xs transition dark:bg-[#161615] dark:shadow-none ${
                                    isSelected
                                        ? 'ring-2 ring-[#dc2626]'
                                        : 'border border-slate-200 hover:border-slate-300 dark:border-[#fffaed2d] dark:hover:border-slate-600'
                                }`}
                            >
                                {/* Thumbnail Bukti Visual */}
                                <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-zinc-950">
                                    <Link href={`/fire-alerts/${alert.slug}`} className="block h-full w-full">
                                        <img
                                            src={`/fire-alerts/${alert.slug}/snapshot`}
                                            alt={`Alert ${alert.slug}`}
                                            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                                        />
                                    </Link>

                                    <label
                                        className="absolute top-2.5 left-2.5 flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-950/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs"
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => toggleOne(alert.id)}
                                            aria-label={t('fireAlerts.selectAlertAria', { id: alert.id })}
                                            className="h-3.5 w-3.5 cursor-pointer accent-[#dc2626]"
                                        />
                                        <span className="capitalize">
                                            {alert.detected_label} {alert.confidence.toFixed(1)}%
                                        </span>
                                    </label>

                                    <button
                                        type="button"
                                        onClick={() => openConfirmModal({ type: 'single', alert })}
                                        title={t('fireAlerts.deleteAlertAria', { id: alert.id })}
                                        aria-label={t('fireAlerts.deleteAlertAria', { id: alert.id })}
                                        className="absolute top-2.5 right-2.5 rounded-md bg-slate-950/80 p-1.5 text-white backdrop-blur-xs transition hover:bg-red-600"
                                    >
                                        <TrashIcon className="h-4 w-4" />
                                    </button>
                                </div>

                                {/* Detail Bukti Terstruktur */}
                                <Link href={`/fire-alerts/${alert.slug}`} className="flex flex-1 flex-col gap-3 p-4">
                                    {/* Header Kartu: Sumber Kamera & Status */}
                                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                                        <div className="min-w-0">
                                            <h2 className="truncate text-sm font-semibold capitalize text-slate-900 dark:text-white">
                                                {alert.camera_label}
                                            </h2>
                                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#A1A09A]">
                                                {alert.slug}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                                            {alert.status === 'pending' && (alert.escalation_level ?? 0) > 0 && (
                                                <span className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-medium text-white">
                                                    {t('fireAlerts.escalationBadge')}
                                                </span>
                                            )}
                                            <StatusBadge status={alert.status} />
                                        </div>
                                    </div>

                                    {/* Ringkasan Metadata Terstruktur */}
                                    <dl className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-[#0f1115]">
                                        <div className="flex items-center justify-between gap-2">
                                            <dt className="text-slate-500 dark:text-[#A1A09A]">
                                                {t('fireAlerts.detectedAtLabel')}
                                            </dt>
                                            <dd className="font-medium text-slate-800 dark:text-slate-200">
                                                {formatAlertTime(alert.detected_at, intlLocale)}
                                            </dd>
                                        </div>

                                        {sopTotal > 0 && (
                                            <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                                                <dt className="text-slate-500 dark:text-[#A1A09A]">
                                                    {t('fireAlerts.sopEmergencyLabel')}
                                                </dt>
                                                <dd className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                                                    {t('fireAlerts.sopDoneProgress', {
                                                        done: sopDone,
                                                        total: sopTotal,
                                                    })}
                                                </dd>
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                                            <dt className="text-slate-500 dark:text-[#A1A09A]">
                                                {t('fireAlerts.handledByLabel')}
                                            </dt>
                                            <dd className="truncate font-medium capitalize text-slate-800 dark:text-slate-200">
                                                {alert.reviewer ? alert.reviewer.name : t('fireAlerts.unhandledLabel')}
                                            </dd>
                                        </div>
                                    </dl>

                                    {/* Rincian Frame Terdeteksi */}
                                    {alert.detected_frames && alert.detected_frames.length > 0 && (
                                        <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-[11px] dark:border-slate-800 dark:bg-[#0f1115]">
                                            <div className="mb-2 flex items-center justify-between gap-2">
                                                <span className="font-medium text-slate-700 dark:text-slate-200">
                                                    {t('fireAlerts.detectedFrames')}
                                                </span>
                                                <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-300">
                                                    {t('fireAlerts.framesBadge', {
                                                        count: alert.detected_frames.length,
                                                    })}
                                                </span>
                                            </div>
                                            <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
                                                {alert.detected_frames.map((item) => (
                                                    <span
                                                        key={item.frame}
                                                        className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-medium capitalize text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
                                                    >
                                                        F{item.frame}:{' '}
                                                        {item.detections
                                                            .map((d) => `${d.label} ${d.confidence.toFixed(1)}%`)
                                                            .join(', ')}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-[#A1A09A]">
                                        <span>{t('fireAlerts.cardHint')}</span>
                                        <span className="font-medium text-slate-800 transition-transform group-hover:translate-x-0.5 dark:text-slate-200">
                                            {t('fireAlerts.detailArrow')} &rarr;
                                        </span>
                                    </div>
                                </Link>
                            </article>
                        );
                    })}
                </div>
            )}

            {alerts.links.length > 3 && (
                <nav className="mt-6 flex flex-wrap items-center justify-center gap-1">
                    {alerts.links.map((link, index) =>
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

            {pendingAction && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-[#fffaed2d] dark:bg-[#161615]">
                        <div className="mb-3 flex items-center gap-2 text-red-600 dark:text-red-400">
                            <TrashIcon className="h-5 w-5" />
                            <h2 className="text-base font-semibold">
                                {pendingAction.type === 'single'
                                    ? t('fireAlerts.deleteSingleConfirmTitle', { id: pendingAction.alert.id })
                                    : pendingAction.type === 'selected'
                                      ? t('fireAlerts.deleteSelectedConfirmTitle', { count: pendingAction.ids.length })
                                      : t('fireAlerts.deleteAllConfirmTitle', { count: pendingAction.count })}
                            </h2>
                        </div>

                        <p className="mb-4 text-xs leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                            {t('fireAlerts.deleteConfirmPrefix')} <strong>{t('fireAlerts.auditLogsBtn')}</strong>.
                        </p>

                        <div className="mb-4 flex flex-col gap-1.5">
                            <label htmlFor="deletion_reason" className="text-xs font-medium">
                                {t('fireAlerts.deleteReasonLabel')}
                            </label>
                            <textarea
                                id="deletion_reason"
                                rows={2}
                                value={deletionReason}
                                onChange={(e) => setDeletionReason(e.target.value)}
                                placeholder={t('fireAlerts.deleteReasonPlaceholder')}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-[#0f1115]"
                            />
                        </div>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={closeConfirmModal}
                                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                {t('fireAlerts.cancelBtn')}
                            </button>
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={executeDelete}
                                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                            >
                                {deleting ? t('fireAlerts.deletingBtn') : t('fireAlerts.confirmDeleteBtn')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
