import { Form, Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { translateRoleMeta } from '../lib/i18n';
import type { SharedPageProps } from '../types/fire';
import { FireWatchLogo } from './FireWatchLogo';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PageContainer } from './PageContainer';

interface CorporateNavbarProps {
    currentPath?: string;
    pendingCount?: number;
    onToggleSidebar?: () => void;
    desktopSidebarOpen?: boolean;
    mobileSidebarOpen?: boolean;
}

function getInitials(name?: string | null): string {
    if (!name) return 'OP';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function toCapitalizedWords(value: string): string {
    return value.replace(/(^|[\s(/-])([a-z\u00C0-\u024F])/g, (match) => match.toUpperCase());
}

export function CorporateNavbar({
    currentPath,
    onToggleSidebar,
    desktopSidebarOpen = true,
    mobileSidebarOpen = false,
}: CorporateNavbarProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const { auth } = page.props;
    const user = auth?.user;
    const permissions = auth?.permissions;
    const hasPermission = (perm: string) => !permissions || permissions.includes(perm);
    const activeRoleName = auth?.role ? translateRoleMeta(t, auth.role).name : t('common.defaultOperatorRole');
    const resolvedPath = currentPath ?? (page.url ? page.url.split('?')[0] : '/');

    const [userDropdownOpen, setUserDropdownOpen] = useState(false);
    const [isDark, setIsDark] = useState<boolean>(() => {
        if (typeof document !== 'undefined') {
            return document.documentElement.classList.contains('dark');
        }
        return false;
    });

    const navContainerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setUserDropdownOpen(false);
    }, [resolvedPath]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (navContainerRef.current && !navContainerRef.current.contains(event.target as Node)) {
                setUserDropdownOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setUserDropdownOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const toggleTheme = () => {
        const nextDark = !isDark;
        setIsDark(nextDark);
        if (typeof document !== 'undefined') {
            document.documentElement.classList.toggle('dark', nextDark);
        }
        try {
            localStorage.setItem('firewatch-theme', nextDark ? 'dark' : 'light');
        } catch {
            // Ignore storage errors in private mode
        }
    };

    const isPathActive = (href: string) =>
        resolvedPath === href || (href !== '/' && resolvedPath.startsWith(`${href}/`));

    const hasSidebarShell = Boolean(user && onToggleSidebar);
    const isLandingPage = resolvedPath === '/';
    const isAboutPage = resolvedPath === '/about';
    const isPublicShowcasePage = isLandingPage || isAboutPage;

    const showcaseNavItems = (
        <>
            {isAboutPage && (
                <Link
                    href="/"
                    className={`inline-flex items-center rounded-lg px-3 py-2 text-sm font-normal whitespace-nowrap transition ${
                        isLandingPage
                            ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                >
                    <span>{t('nav.items.home')}</span>
                </Link>
            )}
            {user && hasPermission('view_dashboard') && (
                <Link
                    href="/dashboard"
                    className={`inline-flex items-center rounded-lg px-3 py-2 text-sm font-normal whitespace-nowrap transition ${
                        isPathActive('/dashboard')
                            ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                >
                    <span>{t('nav.items.dashboard')}</span>
                </Link>
            )}
            {user && hasPermission('view_monitor') && (
                <Link
                    href="/live-monitor"
                    className={`inline-flex items-center rounded-lg px-3 py-2 text-sm font-normal whitespace-nowrap transition ${
                        isPathActive('/live-monitor')
                            ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                >
                    <span>{t('nav.items.liveMonitor')}</span>
                </Link>
            )}
            <Link
                href="/about"
                className={`inline-flex items-center rounded-lg px-3 py-2 text-sm font-normal whitespace-nowrap transition ${
                    isPathActive('/about')
                        ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                }`}
            >
                <span>{t('nav.items.aboutProject')}</span>
            </Link>
        </>
    );

    const quickNavLinks = isPublicShowcasePage ? (
        <nav
            aria-label="Pintasan utama"
            className="hidden items-center justify-center gap-1 lg:absolute lg:left-1/2 lg:flex lg:-translate-x-1/2"
        >
            {showcaseNavItems}
        </nav>
    ) : user ? (
        <nav aria-label="Pintasan utama" className="hidden items-center gap-1 md:flex">
            {hasPermission('view_dashboard') && (
                <Link
                    href="/dashboard"
                    className={`inline-flex items-center rounded-lg px-3 py-2 text-sm font-normal whitespace-nowrap transition ${
                        isPathActive('/dashboard')
                            ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                >
                    <span>{t('nav.items.dashboard')}</span>
                </Link>
            )}

            {hasPermission('view_monitor') && (
                <Link
                    href="/live-monitor"
                    className={`inline-flex items-center rounded-lg px-3 py-2 text-sm font-normal whitespace-nowrap transition ${
                        isPathActive('/live-monitor')
                            ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                >
                    <span>{t('nav.items.liveMonitor')}</span>
                </Link>
            )}
        </nav>
    ) : null;

    return (
        <header
            ref={navContainerRef}
            className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0f1115]"
        >
            {/* Aligned pixel-for-pixel with main content PageContainer */}
            <PageContainer
                variant="header"
                className="relative flex h-14 items-center justify-between gap-3 sm:h-16 sm:gap-4"
            >
                {/* Left: Sidebar Toggle + Brand (on mobile/public) + 2 Essential Shortcuts */}
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                    {hasSidebarShell && (
                        <button
                            type="button"
                            onClick={onToggleSidebar}
                            aria-expanded={desktopSidebarOpen || mobileSidebarOpen}
                            aria-label={desktopSidebarOpen ? t('nav.collapseSidebar') : t('nav.expandSidebar')}
                            title={desktopSidebarOpen ? t('nav.collapseSidebar') : t('nav.expandSidebar')}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            {/* Mobile/Tablet menu icon */}
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                className="h-4.5 w-4.5 lg:hidden"
                                aria-hidden="true"
                            >
                                <line x1="4" y1="7" x2="20" y2="7" />
                                <line x1="4" y1="12" x2="20" y2="12" />
                                <line x1="4" y1="17" x2="20" y2="17" />
                            </svg>

                            {/* Desktop collapse/expand chevron arrows */}
                            {desktopSidebarOpen ? (
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="hidden h-4.5 w-4.5 lg:block"
                                    aria-hidden="true"
                                >
                                    <path d="m11 17-5-5 5-5" />
                                    <path d="m18 17-5-5 5-5" />
                                </svg>
                            ) : (
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="hidden h-4.5 w-4.5 lg:block"
                                    aria-hidden="true"
                                >
                                    <path d="m13 17 5-5-5-5" />
                                    <path d="m6 17 5-5-5-5" />
                                </svg>
                            )}
                        </button>
                    )}

                    {/* Brand visible on mobile/tablet and public landing page (desktop shows logo inside persistent sidebar) */}
                    <Link
                        href={user ? '/dashboard' : '/'}
                        className={`group shrink-0 items-center gap-3 focus:outline-none ${
                            hasSidebarShell ? 'flex lg:hidden' : 'flex'
                        }`}
                    >
                        <FireWatchLogo className="h-9 w-9 shrink-0 rounded-lg shadow-xs ring-1 ring-black/10 transition group-hover:scale-[1.03] dark:ring-white/15" />
                        <div className="flex flex-col leading-tight">
                            <span className="text-sm font-normal tracking-tight text-slate-900 capitalize dark:text-white">
                                FireWatch <span className="text-[#dc2626] dark:text-[#f87171]">AI</span>
                            </span>
                            <span className="text-[11px] font-normal text-slate-500 capitalize dark:text-slate-400">
                                Industrial EHS &amp; Safety
                            </span>
                        </div>
                    </Link>

                    {/* Essential Quick Links; centered on landing/about pages, left-aligned on app shell */}
                    {!isPublicShowcasePage && quickNavLinks}
                </div>

                {isPublicShowcasePage && quickNavLinks}

                {/* Right: Language Switcher + Theme Toggle + User Profile / Guest Actions */}
                <div className="flex shrink-0 items-center gap-2">
                    <LanguageSwitcher />

                    <button
                        type="button"
                        onClick={toggleTheme}
                        aria-label={isDark ? t('common.themeLight') : t('common.themeDark')}
                        title={isDark ? t('common.themeLight') : t('common.themeDark')}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        {isDark ? (
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                className="h-4 w-4 text-amber-400"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="4" />
                                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                            </svg>
                        ) : (
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                className="h-4 w-4 text-slate-700"
                                aria-hidden="true"
                            >
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                            </svg>
                        )}
                    </button>

                    {user ? (
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setUserDropdownOpen((prev) => !prev)}
                                aria-expanded={userDropdownOpen}
                                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pr-2.5 pl-1.5 text-left transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                            >
                                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-xs font-normal text-white dark:bg-slate-100 dark:text-slate-900">
                                    {getInitials(user.name)}
                                </span>
                                <div className="hidden flex-col leading-tight sm:flex">
                                    <span className="max-w-32 truncate text-xs font-normal text-slate-900 dark:text-white">
                                        {toCapitalizedWords(user.name)}
                                    </span>
                                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                        {activeRoleName}
                                    </span>
                                </div>
                                <svg
                                    viewBox="0 0 20 20"
                                    fill="currentColor"
                                    className="h-4 w-4 text-slate-400"
                                    aria-hidden="true"
                                >
                                    <path
                                        fillRule="evenodd"
                                        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </button>

                            {userDropdownOpen && (
                                <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-[#161920]">
                                    <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/40">
                                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                                            {toCapitalizedWords(user.name)}
                                        </p>
                                        <p className="mt-0.5 truncate text-xs font-normal text-slate-500 dark:text-slate-400">
                                            {toCapitalizedWords(user.email)}
                                        </p>
                                        <span className="mt-2 inline-flex rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-normal text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                            {activeRoleName}
                                        </span>
                                    </div>
                                    <div className="p-1.5">
                                        <Link
                                            href="/profile"
                                            className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-normal transition ${
                                                isPathActive('/profile')
                                                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                                                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60'
                                            }`}
                                        >
                                            <svg
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.8"
                                                className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                                                aria-hidden="true"
                                            >
                                                <circle cx="12" cy="8" r="4" />
                                                <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
                                            </svg>
                                            <span>{t('nav.items.profile')}</span>
                                        </Link>
                                    </div>
                                    <div className="border-t border-slate-100 p-1.5 dark:border-slate-800">
                                        <Form action="/logout" method="post">
                                            {({ processing }) => (
                                                <button
                                                    type="submit"
                                                    disabled={processing}
                                                    className="flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 text-xs font-normal text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
                                                >
                                                    <span className="flex items-center gap-2.5">
                                                        <svg
                                                            viewBox="0 0 24 24"
                                                            fill="none"
                                                            stroke="currentColor"
                                                            strokeWidth="1.8"
                                                            className="h-4 w-4 shrink-0"
                                                            aria-hidden="true"
                                                        >
                                                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                                            <polyline points="16 17 21 12 16 7" />
                                                            <line x1="21" y1="12" x2="9" y2="12" />
                                                        </svg>
                                                        <span>
                                                            {processing ? t('nav.loggingOut') : t('nav.logout')}
                                                        </span>
                                                    </span>
                                                </button>
                                            )}
                                        </Form>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <nav aria-label="Navigasi tamu" className="flex items-center gap-2">
                            <Link
                                href="/login"
                                className={`rounded-lg px-3.5 py-1.5 text-sm font-normal transition ${
                                    isPathActive('/login')
                                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t('nav.login')}
                            </Link>
                            <Link
                                href="/register"
                                className={`rounded-lg px-3.5 py-1.5 text-sm font-normal transition ${
                                    isPathActive('/register')
                                        ? 'bg-[#dc2626] text-white'
                                        : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200'
                                }`}
                            >
                                {t('nav.register')}
                            </Link>
                        </nav>
                    )}
                </div>
            </PageContainer>

            {isPublicShowcasePage && (
                <div className="border-t border-slate-100 bg-slate-50/70 lg:hidden dark:border-slate-800/80 dark:bg-[#0b0d11]">
                    <PageContainer variant="header" className="flex flex-wrap items-center justify-center gap-1 py-1.5">
                        {showcaseNavItems}
                    </PageContainer>
                </div>
            )}
        </header>
    );
}
