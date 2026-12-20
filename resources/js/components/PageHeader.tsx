import type { ReactNode } from 'react';

interface PageHeaderProps {
    title: string;
    subtitle?: ReactNode;
    actions?: ReactNode;
    className?: string;
}

export function PageHeader({ title, subtitle, actions, className = 'mb-6' }: PageHeaderProps) {
    return (
        <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}>
            <div className="min-w-0">
                <h1 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                    {title}
                </h1>
                {subtitle && (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#A1A09A]">
                        {subtitle}
                    </p>
                )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">{actions}</div>}
        </div>
    );
}
