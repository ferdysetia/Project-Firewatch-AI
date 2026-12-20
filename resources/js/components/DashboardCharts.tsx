import {
    ArcElement,
    BarController,
    BarElement,
    CategoryScale,
    Chart,
    type ChartConfiguration,
    DoughnutController,
    Filler,
    Legend,
    LinearScale,
    LineController,
    LineElement,
    PointElement,
    Tooltip,
} from 'chart.js';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getIntlLocale } from '../lib/i18n';
import type { DailyTrendPoint, DetectionBreakdownStats, HourlyFalseAlarmPoint } from '../types/fire';

Chart.register(
    ArcElement,
    BarController,
    BarElement,
    CategoryScale,
    DoughnutController,
    Filler,
    Legend,
    LinearScale,
    LineController,
    LineElement,
    PointElement,
    Tooltip,
);

function useDarkModeObserver(): boolean {
    const [isDark, setIsDark] = useState<boolean>(() => {
        if (typeof document !== 'undefined') {
            return document.documentElement.classList.contains('dark');
        }
        return false;
    });

    useEffect(() => {
        if (typeof document === 'undefined') return;
        const target = document.documentElement;
        const observer = new MutationObserver(() => {
            setIsDark(target.classList.contains('dark'));
        });
        observer.observe(target, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);

    return isDark;
}

function getThemeTokens(isDark: boolean) {
    return {
        text: isDark ? '#94a3b8' : '#64748b',
        grid: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.07)',
        tooltipBg: isDark ? '#0f172a' : '#1e293b',
        tooltipBorder: isDark ? '#334155' : '#0f172a',
        surfaceBorder: isDark ? '#161615' : '#ffffff',
        fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif",
    };
}

interface DailyTrendChartProps {
    data: DailyTrendPoint[];
}

export function DailyTrendChart({ data }: DailyTrendChartProps) {
    const { t, i18n } = useTranslation();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartRef = useRef<Chart | null>(null);
    const isDark = useDarkModeObserver();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const tokens = getThemeTokens(isDark);

        chartRef.current?.destroy();

        const dateFormatter = new Intl.DateTimeFormat(getIntlLocale(i18n.language), {
            day: '2-digit',
            month: 'short',
        });

        const config: ChartConfiguration<'bar'> = {
            type: 'bar',
            data: {
                labels: data.map((d) => {
                    const parsed = new Date(`${d.date}T00:00:00`);
                    return Number.isNaN(parsed.getTime()) ? d.label : dateFormatter.format(parsed);
                }),
                datasets: [
                    {
                        label: t('dashboard.charts.trendConfirmedLabel'),
                        data: data.map((d) => d.confirmed_fire),
                        backgroundColor: '#ef4444',
                        hoverBackgroundColor: '#dc2626',
                        borderRadius: 5,
                        borderSkipped: false,
                        barPercentage: 0.62,
                        categoryPercentage: 0.72,
                    },
                    {
                        label: t('dashboard.charts.trendFalseAlarmLabel'),
                        data: data.map((d) => d.false_alarm),
                        backgroundColor: isDark ? '#64748b' : '#94a3b8',
                        hoverBackgroundColor: isDark ? '#94a3b8' : '#64748b',
                        borderRadius: 5,
                        borderSkipped: false,
                        barPercentage: 0.62,
                        categoryPercentage: 0.72,
                    },
                    {
                        label: t('dashboard.charts.trendPendingLabel'),
                        data: data.map((d) => d.pending),
                        backgroundColor: '#f59e0b',
                        hoverBackgroundColor: '#d97706',
                        borderRadius: 5,
                        borderSkipped: false,
                        barPercentage: 0.62,
                        categoryPercentage: 0.72,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: tokens.text,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            boxWidth: 8,
                            boxHeight: 8,
                            padding: 16,
                            font: {
                                family: tokens.fontFamily,
                                size: 11,
                                weight: 500,
                            },
                        },
                    },
                    tooltip: {
                        backgroundColor: tokens.tooltipBg,
                        borderColor: tokens.tooltipBorder,
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 8,
                        titleFont: { family: tokens.fontFamily, size: 12, weight: 600 },
                        bodyFont: { family: tokens.fontFamily, size: 11 },
                    },
                },
                scales: {
                    x: {
                        stacked: true,
                        grid: { display: false },
                        border: { display: false },
                        ticks: {
                            color: tokens.text,
                            font: { family: tokens.fontFamily, size: 11 },
                        },
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        border: { display: false, dash: [4, 4] },
                        grid: { color: tokens.grid },
                        ticks: {
                            color: tokens.text,
                            precision: 0,
                            font: { family: tokens.fontFamily, size: 11 },
                        },
                    },
                },
            },
        };

        chartRef.current = new Chart(canvas, config);
        return () => {
            chartRef.current?.destroy();
            chartRef.current = null;
        };
    }, [data, isDark, i18n.language, t]);

    return (
        <div className="relative h-52 w-full sm:h-56 lg:h-64">
            <canvas ref={canvasRef} />
        </div>
    );
}

interface HourlyFalseAlarmChartProps {
    data: HourlyFalseAlarmPoint[];
    peakHour: number | null;
}

export function HourlyFalseAlarmChart({ data, peakHour }: HourlyFalseAlarmChartProps) {
    const { t, i18n } = useTranslation();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartRef = useRef<Chart | null>(null);
    const isDark = useDarkModeObserver();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const tokens = getThemeTokens(isDark);

        chartRef.current?.destroy();

        const gradient = ctx.createLinearGradient(0, 0, 0, 230);
        gradient.addColorStop(0, isDark ? 'rgba(245, 48, 3, 0.38)' : 'rgba(245, 48, 3, 0.24)');
        gradient.addColorStop(1, 'rgba(245, 48, 3, 0.0)');

        const pointRadii = data.map((_, idx) => (peakHour === idx ? 5.5 : 2.5));
        const pointColors = data.map((_, idx) => (peakHour === idx ? '#dc2626' : '#f97316'));

        const config: ChartConfiguration<'line'> = {
            type: 'line',
            data: {
                labels: data.map((slot) => slot.hour),
                datasets: [
                    {
                        label: t('dashboard.charts.hourlySeriesLabel'),
                        data: data.map((slot) => slot.count),
                        borderColor: '#f53003',
                        borderWidth: 2.2,
                        backgroundColor: gradient,
                        fill: true,
                        tension: 0.35,
                        pointRadius: pointRadii,
                        pointHoverRadius: 6,
                        pointBackgroundColor: pointColors,
                        pointBorderColor: tokens.surfaceBorder,
                        pointBorderWidth: 1.5,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: tokens.tooltipBg,
                        borderColor: tokens.tooltipBorder,
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 8,
                        titleFont: { family: tokens.fontFamily, size: 12, weight: 600 },
                        bodyFont: { family: tokens.fontFamily, size: 11 },
                        callbacks: {
                            label: (item) => {
                                const suffix =
                                    peakHour === item.dataIndex ? t('dashboard.charts.hourlyPeakSuffix') : '';
                                return ` ${item.parsed.y ?? 0} ${t('dashboard.charts.hourlyTooltipUnit')}${suffix}`;
                            },
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: {
                            color: tokens.text,
                            maxRotation: 0,
                            autoSkip: false,
                            callback: (_val, index) => (index % 4 === 0 ? String(index).padStart(2, '0') : ''),
                            font: { family: tokens.fontFamily, size: 11 },
                        },
                    },
                    y: {
                        beginAtZero: true,
                        grace: '15%',
                        border: { display: false },
                        grid: { color: tokens.grid },
                        ticks: {
                            color: tokens.text,
                            precision: 0,
                            font: { family: tokens.fontFamily, size: 11 },
                        },
                    },
                },
            },
        };

        chartRef.current = new Chart(canvas, config);
        return () => {
            chartRef.current?.destroy();
            chartRef.current = null;
        };
    }, [data, peakHour, isDark, i18n.language, t]);

    return (
        <div className="relative h-56 w-full sm:h-60 lg:h-64">
            <canvas ref={canvasRef} />
        </div>
    );
}

interface AlertStatusDoughnutChartProps {
    total: number;
    pending: number;
    confirmedFire: number;
    falseAlarm: number;
    resolved: number;
}

export function AlertStatusDoughnutChart({
    total,
    pending,
    confirmedFire,
    falseAlarm,
    resolved,
}: AlertStatusDoughnutChartProps) {
    const { t, i18n } = useTranslation();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartRef = useRef<Chart | null>(null);
    const isDark = useDarkModeObserver();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const tokens = getThemeTokens(isDark);

        chartRef.current?.destroy();

        const hasData = total > 0;
        const values = hasData ? [pending, confirmedFire, falseAlarm, resolved] : [1];
        const colors = hasData
            ? ['#f59e0b', '#ef4444', isDark ? '#64748b' : '#94a3b8', '#10b981']
            : [isDark ? '#27272a' : '#e2e8f0'];

        const config: ChartConfiguration<'doughnut'> = {
            type: 'doughnut',
            data: {
                labels: hasData
                    ? [
                          t('dashboard.charts.doughnutPending'),
                          t('dashboard.charts.doughnutConfirmed'),
                          t('dashboard.charts.doughnutFalseAlarm'),
                          t('dashboard.charts.doughnutResolved'),
                      ]
                    : [t('dashboard.charts.doughnutNoData')],
                datasets: [
                    {
                        data: values,
                        backgroundColor: colors,
                        borderColor: tokens.surfaceBorder,
                        borderWidth: 2.5,
                        hoverOffset: hasData ? 5 : 0,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '70%',
                plugins: {
                    legend: {
                        display: hasData,
                        position: 'bottom',
                        labels: {
                            color: tokens.text,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            boxWidth: 8,
                            boxHeight: 8,
                            padding: 12,
                            font: {
                                family: tokens.fontFamily,
                                size: 11,
                                weight: 500,
                            },
                        },
                    },
                    tooltip: {
                        enabled: hasData,
                        backgroundColor: tokens.tooltipBg,
                        borderColor: tokens.tooltipBorder,
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 8,
                        titleFont: { family: tokens.fontFamily, size: 12, weight: 600 },
                        bodyFont: { family: tokens.fontFamily, size: 11 },
                    },
                },
            },
        };

        chartRef.current = new Chart(canvas, config);
        return () => {
            chartRef.current?.destroy();
            chartRef.current = null;
        };
    }, [total, pending, confirmedFire, falseAlarm, resolved, isDark, i18n.language, t]);

    return (
        <div className="relative h-52 w-full sm:h-56 lg:h-64">
            <canvas ref={canvasRef} />
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-10 flex flex-col items-center justify-center">
                <span className="text-xl font-bold tracking-tight sm:text-2xl">{total}</span>
                <span className="text-[11px] font-medium text-[#706f6c] dark:text-[#A1A09A]">
                    {t('dashboard.charts.doughnutTotalLabel')}
                </span>
            </div>
        </div>
    );
}

interface DetectionBreakdownChartProps {
    breakdown: DetectionBreakdownStats;
}

export function DetectionBreakdownChart({ breakdown }: DetectionBreakdownChartProps) {
    const { t, i18n } = useTranslation();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartRef = useRef<Chart | null>(null);
    const isDark = useDarkModeObserver();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const tokens = getThemeTokens(isDark);

        chartRef.current?.destroy();

        const config: ChartConfiguration<'bar'> = {
            type: 'bar',
            data: {
                labels: [t('dashboard.charts.fireLabel'), t('dashboard.charts.smokeLabel')],
                datasets: [
                    {
                        label: t('dashboard.charts.detectionCountLabel'),
                        data: [breakdown.fire_count, breakdown.smoke_count],
                        backgroundColor: ['#ef4444', '#f59e0b'],
                        hoverBackgroundColor: ['#dc2626', '#d97706'],
                        borderRadius: 6,
                        borderSkipped: false,
                        barPercentage: 0.48,
                        categoryPercentage: 0.62,
                        yAxisID: 'y',
                    },
                    {
                        label: t('dashboard.charts.avgConfidenceLabel'),
                        data: [breakdown.fire_avg_confidence ?? 0, breakdown.smoke_avg_confidence ?? 0],
                        backgroundColor: isDark ? 'rgba(59, 130, 246, 0.78)' : 'rgba(37, 99, 235, 0.8)',
                        hoverBackgroundColor: '#2563eb',
                        borderRadius: 6,
                        borderSkipped: false,
                        barPercentage: 0.48,
                        categoryPercentage: 0.62,
                        yAxisID: 'y1',
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: tokens.text,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            boxWidth: 8,
                            boxHeight: 8,
                            padding: 14,
                            font: {
                                family: tokens.fontFamily,
                                size: 11,
                                weight: 500,
                            },
                        },
                    },
                    tooltip: {
                        backgroundColor: tokens.tooltipBg,
                        borderColor: tokens.tooltipBorder,
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 8,
                        titleFont: { family: tokens.fontFamily, size: 12, weight: 600 },
                        bodyFont: { family: tokens.fontFamily, size: 11 },
                        callbacks: {
                            label: (item) => {
                                const val = item.parsed.y ?? 0;
                                return item.datasetIndex === 1
                                    ? ` ${t('dashboard.charts.avgConfidenceTooltip', { value: val.toFixed(1) })}`
                                    : ` ${t('dashboard.charts.detectionCountTooltip', { count: val })}`;
                            },
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: {
                            color: tokens.text,
                            font: { family: tokens.fontFamily, size: 11, weight: 600 },
                        },
                    },
                    y: {
                        type: 'linear',
                        position: 'left',
                        beginAtZero: true,
                        grace: '15%',
                        border: { display: false },
                        grid: { color: tokens.grid },
                        ticks: {
                            color: tokens.text,
                            precision: 0,
                            font: { family: tokens.fontFamily, size: 11 },
                        },
                    },
                    y1: {
                        type: 'linear',
                        position: 'right',
                        min: 0,
                        max: 100,
                        border: { display: false },
                        grid: { drawOnChartArea: false },
                        ticks: {
                            color: tokens.text,
                            callback: (value) => `${value}%`,
                            font: { family: tokens.fontFamily, size: 11 },
                        },
                    },
                },
            },
        };

        chartRef.current = new Chart(canvas, config);
        return () => {
            chartRef.current?.destroy();
            chartRef.current = null;
        };
    }, [breakdown, isDark, i18n.language, t]);

    return (
        <div className="relative h-56 w-full sm:h-60 lg:h-64">
            <canvas ref={canvasRef} />
        </div>
    );
}
