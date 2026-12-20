import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getCsrfHeaders } from '../lib/csrf';
import { getIntlLocale } from '../lib/i18n';
import type { FireAlert, SopStep } from '../types/fire';

interface SopChecklistPanelProps {
    alert: FireAlert;
    onUpdated?: (updatedAlert: FireAlert) => void;
    onResolve?: (alertId: number) => void;
    compact?: boolean;
}

const FALLBACK_STEPS: SopStep[] = [
    {
        id: 'power_off',
        label: 'Matikan MCB / sumber listrik di area terdampak',
        completed: false,
        completed_at: null,
        completed_by: null,
    },
    {
        id: 'evacuate',
        label: 'Evakuasi penghuni dan amankan jarak aman dari titik api',
        completed: false,
        completed_at: null,
        completed_by: null,
    },
    {
        id: 'use_apar',
        label: 'Gunakan APAR atau pemadam terdekat jika situasi masih aman',
        completed: false,
        completed_at: null,
        completed_by: null,
    },
    {
        id: 'call_firefighters',
        label: 'Hubungi Pemadam Kebakaran (113) / tim keamanan gedung',
        completed: false,
        completed_at: null,
        completed_by: null,
    },
];

export function SopChecklistPanel({ alert, onUpdated, onResolve, compact = false }: SopChecklistPanelProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);
    const [savingStepId, setSavingStepId] = useState<string | null>(null);
    const [resolving, setResolving] = useState(false);

    const steps = alert.sop_checklist && alert.sop_checklist.length > 0 ? alert.sop_checklist : FALLBACK_STEPS;
    const completedCount = steps.filter((s) => s.completed).length;
    const progressPct = Math.round((completedCount / steps.length) * 100);

    const handleToggleStep = async (step: SopStep) => {
        setSavingStepId(step.id);

        try {
            const res = await fetch(`/fire-alerts/${alert.slug}/sop`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...getCsrfHeaders(),
                },
                body: JSON.stringify({
                    step_id: step.id,
                    completed: !step.completed,
                }),
            });

            if (res.ok) {
                const payload = (await res.json()) as { alert?: FireAlert };
                if (payload.alert && onUpdated) {
                    onUpdated(payload.alert);
                }
            }
        } finally {
            setSavingStepId(null);
        }
    };

    const handleMarkResolved = async () => {
        setResolving(true);
        try {
            const res = await fetch(`/fire-alerts/${alert.slug}/review`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...getCsrfHeaders(),
                },
                body: JSON.stringify({
                    status: 'resolved',
                    resolution_notes: `SOP darurat dijalankan (${completedCount}/${steps.length} langkah selesai).`,
                }),
            });

            if (res.ok) {
                const payload = (await res.json()) as { alert?: FireAlert };
                if (payload.alert && onUpdated) {
                    onUpdated(payload.alert);
                }
                if (onResolve) {
                    onResolve(alert.id);
                }
            }
        } finally {
            setResolving(false);
        }
    };

    return (
        <div
            className={`rounded-xl border border-red-200 bg-red-50/60 shadow-xs dark:border-red-900/70 dark:bg-red-950/25 dark:shadow-none ${
                compact ? 'p-4' : 'p-5'
            }`}
        >
            <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
                        {t('fireAlerts.sopChecklist')}
                    </h3>
                    <p className="mt-0.5 truncate text-xs capitalize text-red-700/90 dark:text-red-300/80">
                        {alert.camera_label} &bull; {alert.slug}
                    </p>
                </div>
                <span className="shrink-0 rounded-md bg-red-600 px-2.5 py-0.5 text-xs font-medium text-white">
                    {completedCount}/{steps.length}
                </span>
            </div>

            <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-red-200 dark:bg-red-950">
                <div className="h-full bg-red-600 transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>

            <div className="flex flex-col gap-2">
                {steps.map((step) => (
                    <label
                        key={step.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition ${
                            step.completed
                                ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100'
                                : 'border-red-200/80 bg-white text-slate-900 hover:border-red-300 dark:border-red-900/60 dark:bg-[#161615] dark:text-[#EDEDEC]'
                        }`}
                    >
                        <input
                            type="checkbox"
                            checked={step.completed}
                            disabled={savingStepId === step.id}
                            onChange={() => void handleToggleStep(step)}
                            className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                        />
                        <div className="min-w-0 flex-1">
                            <span className={step.completed ? 'line-through opacity-80' : 'font-normal'}>
                                {t(`fireAlerts.sopSteps.${step.id}`, { defaultValue: step.label })}
                            </span>
                            {step.completed && step.completed_by && (
                                <p className="mt-1 text-xs capitalize text-emerald-700 dark:text-emerald-300">
                                    {t('fireAlerts.sopCompletedBy', { name: step.completed_by })}
                                    {step.completed_at
                                        ? ` (${new Date(step.completed_at).toLocaleTimeString(intlLocale)})`
                                        : ''}
                                </p>
                            )}
                        </div>
                    </label>
                ))}
            </div>

            {alert.status === 'confirmed_fire' && onResolve && (
                <button
                    type="button"
                    disabled={resolving}
                    onClick={() => void handleMarkResolved()}
                    className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                    {resolving ? t('fireAlerts.sopResolvingBtn') : t('fireAlerts.sopResolveBtn')}
                </button>
            )}
        </div>
    );
}
