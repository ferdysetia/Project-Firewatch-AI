import { Head, Link, router } from '@inertiajs/react';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    AlertStatusDoughnutChart,
    DailyTrendChart,
    DetectionBreakdownChart,
    HourlyFalseAlarmChart,
} from '../components/DashboardCharts';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import AppLayout from '../layouts/AppLayout';
import { getIntlLocale } from '../lib/i18n';
import type { CameraProfile, DashboardAnalytics, FireAlert, SystemHealthReport, UserSummary } from '../types/fire';

interface DashboardStats {
    total: number;
    pending: number;
    escalated: number;
    confirmed_fire: number;
    false_alarm: number;
    resolved: number;
}

interface DashboardFiltersState {
    period: 'today' | '7d' | '30d' | 'custom';
    date_from: string;
    date_to: string;
}

interface DashboardProps {
    user: UserSummary;
    stats: DashboardStats;
    pending_alerts: FireAlert[];
    analytics: DashboardAnalytics;
    cameras: CameraProfile[];
    system_health: SystemHealthReport;
    filters: DashboardFiltersState;
}

function formatDuration(seconds: number | null, t: TFunction): string {
    if (seconds === null) {
        return '-';
    }
    if (seconds < 60) {
        return t('dashboard.duration.sec', { count: seconds });
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins < 60) {
        return secs > 0 ? t('dashboard.duration.minSec', { mins, secs }) : t('dashboard.duration.min', { mins });
    }
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return t('dashboard.duration.hourMin', { hours, mins: remMins });
}

export default function Dashboard({
    user,
    stats,
    pending_alerts,
    analytics,
    cameras,
    system_health,
    filters,
}: DashboardProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);
    const [period, setPeriod] = useState<DashboardFiltersState['period']>(filters.period ?? '7d');
    const [dateFrom, setDateFrom] = useState(filters.date_from ?? '');
    const [dateTo, setDateTo] = useState(filters.date_to ?? '');
    const [refreshingHealth, setRefreshingHealth] = useState(false);

    const applyPeriodFilter = (nextPeriod: DashboardFiltersState['period'], from = dateFrom, to = dateTo) => {
        setPeriod(nextPeriod);
        if (nextPeriod === 'custom' && (!from || !to)) {
            return;
        }
        const params: Record<string, string> = { period: nextPeriod };
        if (nextPeriod === 'custom') {
            params.date_from = from;
            params.date_to = to;
        }
        router.get('/dashboard', params, { preserveState: true, preserveScroll: true });
    };

    const handleCustomDateSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!dateFrom || !dateTo) return;
        applyPeriodFilter('custom', dateFrom, dateTo);
    };

    const handleRefreshHealth = () => {
        setRefreshingHealth(true);
        router.reload({
            only: ['system_health'],
            onFinish: () => setRefreshingHealth(false),
        });
    };

    const periodLabels: Record<DashboardFiltersState['period'], string> = {
        today: t('dashboard.periods.today'),
        '7d': t('dashboard.periods.7d'),
        '30d': t('dashboard.periods.30d'),
        custom: t('dashboard.periods.custom'),
    };

    const cards = [
        { label: t('dashboard.cards.pending'), value: stats.pending, accent: 'text-amber-600 dark:text-amber-400' },
        {
            label: t('dashboard.cards.confirmedFire'),
            value: stats.confirmed_fire,
            accent: 'text-red-600 dark:text-red-400',
        },
        {
            label: t('dashboard.cards.falseAlarm'),
            value: stats.false_alarm,
            accent: 'text-slate-700 dark:text-slate-300',
        },
        {
            label: t('dashboard.cards.resolved'),
            value: stats.resolved,
            accent: 'text-emerald-600 dark:text-emerald-400',
        },
    ];

    const healthItems = [
        {
            name: t('dashboard.health.yoloName'),
            ok: system_health.yolo.status === 'online',
            warn: false,
            detail:
                system_health.yolo.status === 'online'
                    ? `${t('dashboard.health.online')}${system_health.yolo.model ? ` (${system_health.yolo.model})` : ''}`
                    : t('dashboard.health.offline'),
            href: '/live-monitor',
        },
        {
            name: t('dashboard.health.databaseName'),
            ok: system_health.database.status === 'online',
            warn: false,
            detail:
                system_health.database.status === 'online'
                    ? t('dashboard.health.connected')
                    : t('dashboard.health.disconnected'),
            href: null,
        },
        {
            name: t('dashboard.health.queueName'),
            ok: system_health.queue.status === 'online',
            warn: system_health.queue.status === 'stalled',
            detail:
                system_health.queue.status === 'online'
                    ? t('dashboard.health.queueActive', { count: system_health.queue.pending_jobs })
                    : t('dashboard.health.queueStalled', { count: system_health.queue.stale_jobs }),
            href: null,
        },
        {
            name: t('dashboard.health.telegramName'),
            ok: system_health.telegram.status === 'online',
            warn: system_health.telegram.status === 'disabled',
            detail:
                system_health.telegram.status === 'online'
                    ? t('dashboard.health.active')
                    : system_health.telegram.status === 'disabled'
                      ? t('dashboard.health.disabled')
                      : t('dashboard.health.unconfigured'),
            href: '/integrations/telegram',
        },
        {
            name: t('dashboard.health.whatsappName'),
            ok: system_health.whatsapp.status === 'online',
            warn: system_health.whatsapp.status === 'disabled',
            detail:
                system_health.whatsapp.status === 'online'
                    ? `${t('dashboard.health.active')} (${(system_health.whatsapp.provider ?? 'fonnte').toUpperCase()})`
                    : system_health.whatsapp.status === 'disabled'
                      ? t('dashboard.health.disabled')
                      : t('dashboard.health.unconfigured'),
            href: '/integrations/whatsapp',
        },
    ];

    const breakdown = analytics.detection_breakdown;
    const totalFalseAlarmsInPeriod = analytics.false_alarm_by_hour.reduce((sum, item) => sum + item.count, 0);
    const affectedFalseAlarmHours = analytics.false_alarm_by_hour.filter((item) => item.count > 0).length;
    const peakFalseAlarmCount =
        analytics.peak_false_alarm_hour !== null
            ? (analytics.false_alarm_by_hour[analytics.peak_false_alarm_hour]?.count ?? 0)
            : 0;

    return (
        <AppLayout currentPath="/dashboard">
            <Head title={t('dashboard.headTitle')} />

            {/* Executive Header & Primary Action */}
            <PageHeader
                title={t('dashboard.title')}
                subtitle={
                    <>
                        {t('dashboard.subtitlePrefix')}{' '}
                        <span className="font-semibold text-slate-900 dark:text-[#EDEDEC]">{user.name}</span>.{' '}
                        {t('dashboard.subtitleSuffix')}
                    </>
                }
                actions={
                    <Link
                        href="/live-monitor"
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-3.5 text-[13px] font-medium whitespace-nowrap text-white shadow-xs transition hover:bg-[#b91c1c]"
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
                        <span>{t('dashboard.openLiveMonitor')}</span>
                    </Link>
                }
            />

            {stats.escalated > 0 && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-red-400 bg-red-600 px-3.5 py-2.5 text-white shadow-sm sm:mb-8 sm:gap-4 sm:px-4 sm:py-3">
                    <span className="text-xs font-semibold sm:text-sm">
                        {t('dashboard.escalationBanner', { count: stats.escalated })}
                    </span>
                    <Link
                        href="/fire-alerts?status=pending"
                        className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                        {t('dashboard.verifyNow')}
                    </Link>
                </div>
            )}

            {/* Section 1: KPI & Response Performance */}
            <section className="mb-5 space-y-3 sm:mb-6 sm:space-y-4 lg:mb-8">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {t('dashboard.kpiTitle')}
                    </h2>

                    <div className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 shadow-xs sm:px-3 dark:border-slate-700 dark:bg-[#161615]">
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                        >
                            <rect x="3" y="4" width="18" height="18" rx="2" />
                            <line x1="16" y1="2" x2="16" y2="6" />
                            <line x1="8" y1="2" x2="8" y2="6" />
                            <line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                        <label
                            htmlFor="dashboard_period"
                            className="text-[13px] leading-none font-normal whitespace-nowrap text-slate-500 dark:text-slate-400"
                        >
                            {t('dashboard.periodLabel')}
                        </label>
                        <select
                            id="dashboard_period"
                            value={period}
                            onChange={(e) => applyPeriodFilter(e.target.value as DashboardFiltersState['period'])}
                            className="cursor-pointer bg-transparent py-0 pr-1 text-[13px] leading-none font-normal text-slate-900 outline-none dark:text-slate-100"
                        >
                            <option value="today" className="font-normal dark:bg-[#161615]">
                                {t('dashboard.periods.today')}
                            </option>
                            <option value="7d" className="font-normal dark:bg-[#161615]">
                                {t('dashboard.periods.7d')}
                            </option>
                            <option value="30d" className="font-normal dark:bg-[#161615]">
                                {t('dashboard.periods.30d')}
                            </option>
                            <option value="custom" className="font-normal dark:bg-[#161615]">
                                {t('dashboard.periods.custom')}
                            </option>
                        </select>
                    </div>
                </div>

                {period === 'custom' && (
                    <form
                        onSubmit={handleCustomDateSubmit}
                        className="flex flex-wrap items-center justify-end gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs dark:border-slate-800 dark:bg-[#161615]"
                    >
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {t('dashboard.customRangeTitle')}
                        </span>
                        <input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            aria-label={t('dashboard.customFromLabel')}
                            required
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-[#0f1115]"
                        />
                        <span className="text-xs text-slate-400">&ndash;</span>
                        <input
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            aria-label={t('dashboard.customToLabel')}
                            required
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-[#0f1115]"
                        />
                        <button
                            type="submit"
                            className="cursor-pointer rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                        >
                            {t('dashboard.applyBtn')}
                        </button>
                    </form>
                )}

                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
                    {cards.map((card) => (
                        <div
                            key={card.label}
                            className="rounded-xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200 sm:p-4 lg:p-5 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]"
                        >
                            <p className="text-[11px] font-medium text-slate-500 sm:text-xs dark:text-[#A1A09A]">
                                {card.label}
                            </p>
                            <p
                                className={`mt-1.5 text-2xl font-bold tracking-tight sm:mt-2 sm:text-3xl ${card.accent}`}
                            >
                                {card.value}
                            </p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
                    <div className="rounded-xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200 sm:p-4 lg:p-5 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <p className="text-[11px] font-medium text-slate-500 sm:text-xs dark:text-[#A1A09A]">
                            {t('dashboard.cards.mttaTitle')}
                        </p>
                        <p className="mt-1.5 text-xl font-bold text-blue-600 sm:mt-2 sm:text-2xl dark:text-blue-400">
                            {formatDuration(analytics.response_stats.average_seconds, t)}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-[#A1A09A]">
                            {t('dashboard.cards.mttaDesc', { count: analytics.response_stats.reviewed_count })}
                        </p>
                    </div>

                    <div className="rounded-xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200 sm:p-4 lg:p-5 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <p className="text-[11px] font-medium text-slate-500 sm:text-xs dark:text-[#A1A09A]">
                            {t('dashboard.cards.speedTitle')}
                        </p>
                        <p className="mt-1.5 text-xl font-bold sm:mt-2 sm:text-2xl">
                            <span className="text-emerald-600 dark:text-emerald-400">
                                {formatDuration(analytics.response_stats.fastest_seconds, t)}
                            </span>{' '}
                            <span className="text-base font-normal text-slate-400 sm:text-lg">/</span>{' '}
                            <span className="text-amber-600 dark:text-amber-400">
                                {formatDuration(analytics.response_stats.slowest_seconds, t)}
                            </span>
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-[#A1A09A]">
                            {t('dashboard.cards.speedDesc')}
                        </p>
                    </div>

                    <div className="col-span-2 rounded-xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200 sm:col-span-1 sm:p-4 lg:p-5 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <p className="text-[11px] font-medium text-slate-500 sm:text-xs dark:text-[#A1A09A]">
                            {t('dashboard.cards.peakHourTitle')}
                        </p>
                        <p className="mt-1.5 text-xl font-bold text-amber-600 sm:mt-2 sm:text-2xl dark:text-amber-400">
                            {analytics.peak_false_alarm_hour !== null
                                ? `${String(analytics.peak_false_alarm_hour).padStart(2, '0')}:00 WIB`
                                : t('dashboard.cards.noData')}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-[#A1A09A]">
                            {t('dashboard.cards.peakHourDesc')}
                        </p>
                    </div>
                </div>
            </section>

            {/* Section 2: Chart.js Executive Visual Analytics (Responsive Tablet 7+5/6+6 & Desktop 8+4/5+7 Grid) */}
            <section className="mb-5 space-y-3 sm:mb-6 sm:space-y-4 lg:mb-8">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t('dashboard.charts.sectionTitle')}
                </h2>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5 lg:gap-6">
                    <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 md:col-span-7 lg:col-span-8 lg:p-6 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <div className="mb-3 sm:mb-4">
                            <h3 className="text-sm font-semibold sm:text-base">
                                {t('dashboard.charts.trendTitle')} ({periodLabels[filters.period] ?? periodLabels['7d']}
                                )
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                {t('dashboard.charts.trendSubtitle')}
                            </p>
                        </div>

                        <DailyTrendChart data={analytics.daily_trend} />
                    </div>

                    <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 md:col-span-5 lg:col-span-4 lg:p-6 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <div className="mb-3 sm:mb-4">
                            <h3 className="text-sm font-semibold sm:text-base">
                                {t('dashboard.charts.doughnutTitle')}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                {t('dashboard.charts.doughnutSubtitle')}
                            </p>
                        </div>

                        <AlertStatusDoughnutChart
                            total={stats.total}
                            pending={stats.pending}
                            confirmedFire={stats.confirmed_fire}
                            falseAlarm={stats.false_alarm}
                            resolved={stats.resolved}
                        />
                    </div>

                    <div className="flex flex-col rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 md:col-span-6 lg:col-span-5 lg:p-6 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <div className="mb-4 flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                                <h3 className="text-sm font-semibold sm:text-base">
                                    {t('dashboard.charts.breakdownTitle')}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                    {t('dashboard.charts.breakdownSubtitle')}
                                </p>
                            </div>
                            {breakdown.overall_avg_confidence !== null && (
                                <span className="shrink-0 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300">
                                    {t('dashboard.charts.avgBadge', {
                                        value: breakdown.overall_avg_confidence.toFixed(1),
                                    })}
                                </span>
                            )}
                        </div>

                        <div className="flex-1">
                            <DetectionBreakdownChart breakdown={breakdown} />
                        </div>

                        <div className="mt-4 grid w-full grid-cols-2 gap-3 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                            <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800/80 dark:bg-[#0f1115]">
                                <span className="text-slate-500 dark:text-slate-400">
                                    {t('dashboard.charts.fireLabel')}
                                </span>
                                <p className="mt-0.5 font-semibold text-red-600 dark:text-red-400">
                                    {breakdown.fire_count} {t('dashboard.charts.detectionsSuffix')} &bull;{' '}
                                    {breakdown.fire_avg_confidence !== null
                                        ? `${breakdown.fire_avg_confidence.toFixed(1)}%`
                                        : '-'}
                                </p>
                            </div>
                            <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800/80 dark:bg-[#0f1115]">
                                <span className="text-slate-500 dark:text-slate-400">
                                    {t('dashboard.charts.smokeLabel')}
                                </span>
                                <p className="mt-0.5 font-semibold text-amber-600 dark:text-amber-400">
                                    {breakdown.smoke_count} {t('dashboard.charts.detectionsSuffix')} &bull;{' '}
                                    {breakdown.smoke_avg_confidence !== null
                                        ? `${breakdown.smoke_avg_confidence.toFixed(1)}%`
                                        : '-'}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 md:col-span-6 lg:col-span-7 lg:p-6 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <div className="mb-4 flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                                <h3 className="text-sm font-semibold sm:text-base">
                                    {t('dashboard.charts.hourlyTitle')}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                    {t('dashboard.charts.hourlySubtitle')}
                                </p>
                            </div>
                            <span className="shrink-0 rounded-md border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/50 dark:text-orange-300">
                                {t('dashboard.charts.totalBadge', { count: totalFalseAlarmsInPeriod })}
                            </span>
                        </div>

                        <div className="flex-1">
                            <HourlyFalseAlarmChart
                                data={analytics.false_alarm_by_hour}
                                peakHour={analytics.peak_false_alarm_hour}
                            />
                        </div>

                        <div className="mt-4 grid w-full grid-cols-2 gap-3 border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                            <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800/80 dark:bg-[#0f1115]">
                                <span className="text-slate-500 dark:text-slate-400">
                                    {t('dashboard.charts.highestHourLabel')}
                                </span>
                                <p className="mt-0.5 font-semibold text-orange-600 dark:text-orange-400">
                                    {analytics.peak_false_alarm_hour !== null
                                        ? `${String(analytics.peak_false_alarm_hour).padStart(2, '0')}:00 WIB (${peakFalseAlarmCount}x)`
                                        : t('dashboard.cards.noData')}
                                </p>
                            </div>
                            <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800/80 dark:bg-[#0f1115]">
                                <span className="text-slate-500 dark:text-slate-400">
                                    {t('dashboard.charts.affectedHoursLabel')}
                                </span>
                                <p className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                                    {t('dashboard.charts.affectedHoursValue', { count: affectedFalseAlarmHours })}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Section 3 (Second from Bottom): Actionable Queue & Active Camera Roster */}
            <section className="mb-5 space-y-3 sm:mb-6 sm:space-y-4 lg:mb-8">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t('dashboard.operations.sectionTitle')}
                </h2>

                <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12 lg:gap-6">
                    <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 lg:col-span-7 lg:p-6 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
                            <div>
                                <h3 className="text-sm font-semibold sm:text-base">
                                    {t('dashboard.operations.queueTitle')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                    {t('dashboard.operations.queueSubtitle')}
                                </p>
                            </div>
                            <Link
                                href="/fire-alerts"
                                className="text-xs font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                            >
                                {t('dashboard.operations.viewAll', { count: stats.total })}
                            </Link>
                        </div>

                        {pending_alerts.length === 0 ? (
                            <div className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 sm:py-8 dark:bg-[#0f1115] dark:text-[#A1A09A]">
                                {t('dashboard.operations.queueEmpty')}
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100 dark:divide-[#3E3E3A]">
                                {pending_alerts.map((alert) => (
                                    <div
                                        key={alert.id}
                                        className="flex flex-col items-stretch justify-between gap-2.5 py-3 sm:flex-row sm:items-center sm:gap-4"
                                    >
                                        <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
                                            <img
                                                src={`/fire-alerts/${alert.slug}/snapshot`}
                                                alt={t('dashboard.operations.evidenceAlt', { slug: alert.slug })}
                                                className="h-12 w-20 shrink-0 rounded-md object-cover ring-1 ring-slate-200 sm:h-14 sm:w-24 dark:ring-slate-800"
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                                    <span className="truncate text-sm font-semibold">
                                                        {alert.camera_label}
                                                    </span>
                                                    <span className="text-xs font-semibold uppercase text-red-600 dark:text-red-400">
                                                        {alert.detected_label} ({alert.confidence.toFixed(1)}%)
                                                    </span>
                                                </div>
                                                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                                    {new Date(alert.detected_at).toLocaleString(intlLocale)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-2.5">
                                            {(alert.escalation_level ?? 0) > 0 && (
                                                <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                                    {t('dashboard.operations.priorityEscalation')}
                                                </span>
                                            )}
                                            <StatusBadge status={alert.status} />
                                            <Link
                                                href={`/fire-alerts/${alert.slug}`}
                                                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-[#eeeeec] dark:text-[#1C1C1A]"
                                            >
                                                {t('dashboard.operations.reviewBtn')}
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 lg:col-span-5 lg:p-6 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
                            <div>
                                <h3 className="text-sm font-semibold sm:text-base">
                                    {t('dashboard.operations.camerasTitle')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-[#A1A09A]">
                                    {t('dashboard.operations.camerasSubtitle')}
                                </p>
                            </div>
                            <Link
                                href="/camera-profiles"
                                className="text-xs font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                            >
                                {t('dashboard.operations.manageCameras')}
                            </Link>
                        </div>

                        {cameras.length === 0 ? (
                            <div className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 sm:py-8 dark:bg-[#0f1115] dark:text-[#A1A09A]">
                                {t('dashboard.operations.camerasEmpty')}{' '}
                                <Link href="/camera-profiles" className="font-semibold underline underline-offset-2">
                                    {t('dashboard.operations.addCameraProfile')}
                                </Link>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-1">
                                {cameras.map((cam) => (
                                    <div
                                        key={cam.id}
                                        className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 sm:p-3.5 dark:border-slate-800 dark:bg-[#0f1115]"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h4 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                                    {cam.name}
                                                </h4>
                                                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {[cam.location, cam.floor].filter(Boolean).join(' • ') ||
                                                        t('dashboard.operations.locationUnset')}
                                                </p>
                                            </div>
                                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                                {t('dashboard.operations.aiBadge', {
                                                    pct: Math.round(cam.confidence_threshold * 100),
                                                })}
                                            </span>
                                        </div>

                                        <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-200/70 pt-2 text-[11px] dark:border-slate-800">
                                            <div>
                                                <span className="block text-slate-400">
                                                    {t('dashboard.operations.picArea')}
                                                </span>
                                                <span className="font-medium text-slate-700 dark:text-slate-200">
                                                    {cam.pic_name ?? '-'}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="block text-slate-400">
                                                    {t('dashboard.operations.nearestApar')}
                                                </span>
                                                <span className="font-medium text-slate-700 dark:text-slate-200">
                                                    {cam.nearest_apar ?? '-'}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="block text-slate-400">
                                                    {t('dashboard.operations.roiZones')}
                                                </span>
                                                <span className="font-medium text-slate-700 dark:text-slate-200">
                                                    {t('dashboard.operations.areaCount', {
                                                        count: cam.roi_zones?.length ?? 0,
                                                    })}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* Section 4 (Bottom): Real-Time System Health Strip (Color-coded cards without dot indicators) */}
            <section className="rounded-xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200 sm:p-4 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-slate-700 capitalize dark:text-slate-200">
                        {t('dashboard.health.sectionTitle')}
                    </h2>
                    <button
                        type="button"
                        disabled={refreshingHealth}
                        onClick={handleRefreshHealth}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                        {refreshingHealth ? t('dashboard.health.refreshingBtn') : t('dashboard.health.refreshBtn')}
                    </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 lg:grid-cols-5">
                    {healthItems.map((item, idx) => {
                        const cardSurfaceClass = item.ok
                            ? 'border-emerald-200 bg-emerald-50 hover:border-emerald-300 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:hover:border-emerald-700'
                            : item.warn
                              ? 'border-amber-200 bg-amber-50 hover:border-amber-300 dark:border-amber-800/80 dark:bg-amber-950/50 dark:hover:border-amber-700'
                              : 'border-red-200 bg-red-50 hover:border-red-300 dark:border-red-800/80 dark:bg-red-950/50 dark:hover:border-red-700';
                        const labelTextClass = item.ok
                            ? 'text-emerald-800/80 dark:text-emerald-300/80'
                            : item.warn
                              ? 'text-amber-800/80 dark:text-amber-300/80'
                              : 'text-red-800/80 dark:text-red-300/80';
                        const valueTextClass = item.ok
                            ? 'text-emerald-900 dark:text-emerald-200'
                            : item.warn
                              ? 'text-amber-900 dark:text-amber-200'
                              : 'text-red-900 dark:text-red-200';
                        const spanClass = idx === healthItems.length - 1 ? 'col-span-2 sm:col-span-1' : '';

                        const inner = (
                            <div
                                className={`rounded-lg border px-3 py-2 transition sm:px-3.5 sm:py-2.5 ${cardSurfaceClass}`}
                            >
                                <p className={`truncate text-[11px] font-medium ${labelTextClass}`}>{item.name}</p>
                                <p className={`mt-0.5 truncate text-xs font-semibold ${valueTextClass}`}>
                                    {item.detail}
                                </p>
                            </div>
                        );

                        return item.href ? (
                            <Link key={item.name} href={item.href} className={spanClass}>
                                {inner}
                            </Link>
                        ) : (
                            <div key={item.name} className={spanClass}>
                                {inner}
                            </div>
                        );
                    })}
                </div>
            </section>
        </AppLayout>
    );
}
