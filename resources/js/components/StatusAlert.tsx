import { usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { translateServerStatus } from '../lib/i18n';
import type { SharedPageProps } from '../types/fire';

interface StatusAlertProps {
    autoHideMs?: number;
    className?: string;
}

export function StatusAlert({ autoHideMs = 2_800, className = '' }: StatusAlertProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const status = page.props.status;
    const [visibleMessage, setVisibleMessage] = useState<string | null>(null);

    useEffect(() => {
        if (typeof status !== 'string' || status.trim().length === 0) {
            setVisibleMessage(null);
            return;
        }

        setVisibleMessage(status);

        const timer = window.setTimeout(() => {
            setVisibleMessage(null);
        }, autoHideMs);

        return () => window.clearTimeout(timer);
    }, [autoHideMs, page.props, status]);

    if (!visibleMessage) {
        return null;
    }

    return (
        <div
            role="status"
            className={`relative flex items-start justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 pr-10 text-xs text-emerald-900 shadow-xs sm:text-sm dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 ${className}`.trim()}
        >
            <span>{translateServerStatus(t, visibleMessage)}</span>
            <button
                type="button"
                onClick={() => setVisibleMessage(null)}
                aria-label={t('common.closeNotification')}
                title={t('common.close')}
                className="absolute top-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-emerald-700 transition hover:bg-emerald-200/70 hover:text-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900/70 dark:hover:text-white"
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
            </button>
        </div>
    );
}
