import { usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_LOCALE_OPTIONS, normalizeSupportedLocale, switchLocale } from '../lib/i18n';
import type { SharedPageProps, SupportedLocale } from '../types/fire';

interface LanguageSwitcherProps {
    variant?: 'navbar' | 'select';
    className?: string;
}

export function LanguageSwitcher({ variant = 'navbar', className = '' }: LanguageSwitcherProps) {
    const { t, i18n } = useTranslation();
    const { props } = usePage<SharedPageProps>();
    const options = props.supportedLocales?.length ? props.supportedLocales : DEFAULT_LOCALE_OPTIONS;
    const currentLocale: SupportedLocale = normalizeSupportedLocale(props.locale ?? i18n.language);

    const [open, setOpen] = useState(false);
    const [updating, setUpdating] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const handleSelect = (next: SupportedLocale) => {
        setOpen(false);
        if (next === currentLocale) {
            return;
        }
        setUpdating(true);
        switchLocale(next, () => setUpdating(false));
    };

    const currentOption = options.find((item) => item.code === currentLocale) ?? options[0];

    if (variant === 'select') {
        return (
            <select
                value={currentLocale}
                disabled={updating}
                onChange={(e) => handleSelect(normalizeSupportedLocale(e.target.value))}
                aria-label={t('common.language')}
                className={
                    className ||
                    'w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:focus:border-slate-400 dark:focus:ring-slate-400/15'
                }
            >
                {options.map((opt) => (
                    <option key={opt.code} value={opt.code} className="dark:bg-[#161615]">
                        {opt.label} ({opt.short})
                    </option>
                ))}
            </select>
        );
    }

    return (
        <div ref={containerRef} className={`relative ${className}`.trim()}>
            <button
                type="button"
                disabled={updating}
                onClick={() => setOpen((prev) => !prev)}
                aria-expanded={open}
                aria-label={t('common.language')}
                title={currentOption.label}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-normal text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span className="font-medium tracking-wide">{currentOption.short}</span>
                <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 text-slate-400" aria-hidden="true">
                    <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06z"
                        clipRule="evenodd"
                    />
                </svg>
            </button>

            {open && (
                <div className="absolute right-0 z-40 mt-2 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-800 dark:bg-[#161920]">
                    {options.map((opt) => {
                        const selected = opt.code === currentLocale;
                        return (
                            <button
                                key={opt.code}
                                type="button"
                                onClick={() => handleSelect(opt.code)}
                                className={`flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 text-xs transition ${
                                    selected
                                        ? 'bg-slate-100 font-medium text-slate-900 dark:bg-slate-800 dark:text-white'
                                        : 'font-normal text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'
                                }`}
                            >
                                <span>{opt.label}</span>
                                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    {opt.short}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
