import { useTranslation } from 'react-i18next';

import type { AlertStatus } from '../types/fire';

const STATUS_CLASSES: Record<AlertStatus, string> = {
    pending:
        'bg-amber-100 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800',
    confirmed_fire:
        'bg-red-100 text-red-800 ring-1 ring-red-300 dark:bg-red-950/70 dark:text-red-300 dark:ring-red-800',
    false_alarm:
        'bg-zinc-100 text-zinc-700 ring-1 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
    resolved:
        'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800',
};

interface StatusBadgeProps {
    status: AlertStatus;
    size?: 'sm' | 'md';
    className?: string;
}

export function StatusBadge({ status, size = 'sm', className = '' }: StatusBadgeProps) {
    const { t } = useTranslation();
    const classes = STATUS_CLASSES[status] ?? STATUS_CLASSES.pending;
    const label = t(`common.statusLabels.${status}`, { defaultValue: status });
    const sizeClasses =
        size === 'md' ? 'h-9 rounded-lg px-3.5 text-sm font-medium' : 'rounded-md px-2.5 py-0.5 text-xs font-medium';

    return <span className={`inline-flex items-center ${sizeClasses} ${classes} ${className}`.trim()}>{label}</span>;
}
