import { Form, Link, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import type { SharedPageProps } from '../types/fire';
import { FireWatchLogo } from './FireWatchLogo';

interface AppSidebarProps {
    currentPath?: string;
    pendingCount?: number;
    desktopOpen: boolean;
    mobileOpen: boolean;
    onCloseMobile: () => void;
}

export function AppSidebar({ currentPath, pendingCount, desktopOpen, mobileOpen, onCloseMobile }: AppSidebarProps) {
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const { auth, pendingAlertsCount = 0, pendingApprovalsCount = 0 } = page.props;
    const user = auth?.user;
    const permissions = auth?.permissions;
    const hasPermission = (perm?: string) => !perm || !permissions || permissions.includes(perm);
    const activePendingCount = pendingCount ?? pendingAlertsCount;
    const resolvedPath = currentPath ?? (page.url ? page.url.split('?')[0] : '/');

    useEffect(() => {
        onCloseMobile();
    }, [resolvedPath, onCloseMobile]);

    useEffect(() => {
        if (!mobileOpen) {
            return;
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onCloseMobile();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [mobileOpen, onCloseMobile]);

    if (!user) {
        return null;
    }

    const isPathActive = (href: string) =>
        resolvedPath === href || (href !== '/' && resolvedPath.startsWith(`${href}/`));

    const rawSections = [
        {
            title: t('nav.sections.operations'),
            items: [
                {
                    href: '/dashboard',
                    label: t('nav.items.dashboard'),
                    permission: 'view_dashboard',
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <rect x="3" y="3" width="7" height="7" rx="1.5" />
                            <rect x="14" y="3" width="7" height="7" rx="1.5" />
                            <rect x="3" y="14" width="7" height="7" rx="1.5" />
                            <rect x="14" y="14" width="7" height="7" rx="1.5" />
                        </svg>
                    ),
                },
                {
                    href: '/live-monitor',
                    label: t('nav.items.liveMonitor'),
                    permission: 'view_monitor',
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4z" />
                            <rect x="3" y="6" width="12" height="12" rx="2" />
                        </svg>
                    ),
                },
                {
                    href: '/fire-alerts',
                    label: t('nav.items.fireAlerts'),
                    permission: 'view_alerts',
                    badge: activePendingCount,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                            <line x1="12" y1="9" x2="12" y2="13" />
                            <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                    ),
                },
            ],
        },
        {
            title: t('nav.sections.infrastructure'),
            items: [
                {
                    href: '/camera-profiles',
                    label: t('nav.items.cameraProfiles'),
                    permission: 'manage_cameras',
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                            <circle cx="12" cy="12" r="3" />
                        </svg>
                    ),
                },
                {
                    href: '/audit-logs',
                    label: t('nav.items.auditLogs'),
                    permission: 'view_deletion_logs',
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                            <line x1="16" y1="13" x2="8" y2="13" />
                            <line x1="16" y1="17" x2="8" y2="17" />
                        </svg>
                    ),
                },
            ],
        },
        {
            title: t('nav.sections.integrations'),
            items: [
                {
                    href: '/integrations/telegram',
                    label: t('nav.items.telegramBot'),
                    permission: 'manage_notifications',
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="m22 2-7 20-4-9-9-4Z" />
                            <path d="M22 2 11 13" />
                        </svg>
                    ),
                },
                {
                    href: '/integrations/whatsapp',
                    label: t('nav.items.whatsappBot'),
                    permission: 'manage_notifications',
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                        </svg>
                    ),
                },
            ],
        },
        {
            title: t('nav.sections.admin'),
            items: [
                {
                    href: '/access-control',
                    label: t('nav.items.accessControl'),
                    permission: 'manage_users',
                    badge: pendingApprovalsCount,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                    ),
                },
            ],
        },
        {
            title: t('nav.sections.account'),
            items: [
                {
                    href: '/profile',
                    label: t('nav.items.profile'),
                    badge: 0,
                    icon: (
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            className="h-4.5 w-4.5 shrink-0"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="8" r="4" />
                            <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
                        </svg>
                    ),
                },
            ],
        },
    ];

    const navSections = rawSections
        .map((section) => ({
            ...section,
            items: section.items.filter((item) => hasPermission((item as { permission?: string }).permission)),
        }))
        .filter((section) => section.items.length > 0);

    const renderSidebarInner = (isCollapsed: boolean, isMobileDrawer: boolean) => (
        <div className="flex h-full flex-col justify-between">
            {/* Brand Header aligned with top navbar height without bottom divider line */}
            <div
                className={`flex h-14 shrink-0 items-center sm:h-16 ${
                    isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
                }`}
            >
                <Link
                    href="/dashboard"
                    title="FireWatch AI - Dashboard"
                    onClick={isMobileDrawer ? onCloseMobile : undefined}
                    className={`group flex min-w-0 items-center focus:outline-none ${
                        isCollapsed ? 'justify-center' : 'gap-2.5'
                    }`}
                >
                    <FireWatchLogo className="h-8 w-8 shrink-0 rounded-lg shadow-xs ring-1 ring-black/10 transition group-hover:scale-[1.03] dark:ring-white/15" />
                    {!isCollapsed && (
                        <div className="flex min-w-0 flex-col leading-tight">
                            <span className="truncate text-sm font-normal tracking-tight text-slate-900 capitalize dark:text-white">
                                FireWatch <span className="text-[#dc2626] dark:text-[#f87171]">AI</span>
                            </span>
                            <span className="truncate text-[11px] font-normal text-slate-500 capitalize dark:text-slate-400">
                                Industrial EHS &amp; Safety
                            </span>
                        </div>
                    )}
                </Link>

                {isMobileDrawer && (
                    <button
                        type="button"
                        onClick={onCloseMobile}
                        aria-label={t('common.closeSidebar')}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            className="h-4 w-4"
                            aria-hidden="true"
                        >
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                )}
            </div>

            {/* Navigation Sections */}
            <div className={`flex-1 overflow-y-auto py-4 ${isCollapsed ? 'px-2' : 'px-3'}`}>
                <nav aria-label="Menu sidebar" className={`flex flex-col ${isCollapsed ? 'gap-3' : 'gap-5'}`}>
                    {navSections.map((section, sectionIndex) => (
                        <div key={section.title}>
                            {isCollapsed ? (
                                sectionIndex > 0 && (
                                    <div className="mx-2 my-1.5 border-t border-slate-200/80 dark:border-slate-800" />
                                )
                            ) : (
                                <p className="mb-1.5 px-2.5 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                                    {section.title}
                                </p>
                            )}

                            <div className="flex flex-col gap-1">
                                {section.items.map((item) => {
                                    const active = isPathActive(item.href);
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            title={item.label}
                                            aria-label={item.label}
                                            onClick={isMobileDrawer ? onCloseMobile : undefined}
                                            className={`relative flex items-center rounded-lg py-2 text-sm font-normal transition ${
                                                isCollapsed ? 'justify-center px-2' : 'justify-between gap-2 px-2.5'
                                            } ${
                                                active
                                                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                                            }`}
                                        >
                                            {isCollapsed ? (
                                                <>
                                                    <span
                                                        className={
                                                            active
                                                                ? 'opacity-100'
                                                                : 'text-slate-500 dark:text-slate-400'
                                                        }
                                                    >
                                                        {item.icon}
                                                    </span>
                                                    {item.badge > 0 && (
                                                        <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#dc2626] ring-2 ring-white dark:ring-[#0f1115]" />
                                                    )}
                                                </>
                                            ) : (
                                                <>
                                                    <span className="flex min-w-0 items-center gap-2.5">
                                                        <span
                                                            className={
                                                                active
                                                                    ? 'opacity-100'
                                                                    : 'text-slate-500 dark:text-slate-400'
                                                            }
                                                        >
                                                            {item.icon}
                                                        </span>
                                                        <span className="truncate font-normal">{item.label}</span>
                                                    </span>
                                                    {item.badge > 0 && (
                                                        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#dc2626] px-1.5 py-0.5 text-[11px] leading-none font-normal text-white">
                                                            {item.badge}
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>
            </div>

            {/* Sidebar Footer: Logout Action Only */}
            <div
                className={`shrink-0 border-t border-slate-200/80 dark:border-slate-800 ${isCollapsed ? 'p-2' : 'p-3'}`}
            >
                <Form action="/logout" method="post">
                    {({ processing }) => (
                        <button
                            type="submit"
                            disabled={processing}
                            title={t('nav.sidebarLogout')}
                            aria-label={t('nav.sidebarLogout')}
                            className={`flex w-full items-center rounded-lg border border-red-200/80 bg-red-50/70 py-2 text-xs font-normal text-red-700 transition hover:bg-red-100/80 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60 ${
                                isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                            }`}
                        >
                            {isCollapsed ? (
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    className="h-4.5 w-4.5"
                                    aria-hidden="true"
                                >
                                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                    <polyline points="16 17 21 12 16 7" />
                                    <line x1="21" y1="12" x2="9" y2="12" />
                                </svg>
                            ) : (
                                <>
                                    <span className="flex items-center gap-2">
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
                                        <span>{processing ? t('nav.loggingOut') : t('nav.sidebarLogout')}</span>
                                    </span>
                                    <span aria-hidden="true">&rarr;</span>
                                </>
                            )}
                        </button>
                    )}
                </Form>
            </div>
        </div>
    );

    return (
        <>
            {/* Desktop Full-Height Collapsible Rail / Expanded Sidebar (lg+) */}
            <aside
                aria-label="Sidebar navigasi desktop"
                className={`hidden shrink-0 border-r border-slate-200 bg-white transition-[width] duration-300 ease-in-out lg:sticky lg:top-0 lg:block lg:h-screen dark:border-slate-800 dark:bg-[#0f1115] ${
                    desktopOpen ? 'lg:w-64' : 'lg:w-[68px]'
                }`}
            >
                {renderSidebarInner(!desktopOpen, false)}
            </aside>

            {/* Mobile & Tablet Slide-Over Drawer (< lg) */}
            <div
                className={`fixed inset-0 z-50 lg:hidden ${mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
                aria-hidden={!mobileOpen}
            >
                <div
                    onClick={onCloseMobile}
                    className={`fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity duration-300 ${
                        mobileOpen ? 'opacity-100' : 'opacity-0'
                    }`}
                />
                <aside
                    aria-label="Sidebar navigasi mobile"
                    className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-2xl transition-transform duration-300 ease-out dark:border-slate-800 dark:bg-[#0f1115] ${
                        mobileOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                >
                    {renderSidebarInner(false, true)}
                </aside>
            </div>
        </>
    );
}
