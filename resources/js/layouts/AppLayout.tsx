import { usePage } from '@inertiajs/react';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppSidebar } from '../components/AppSidebar';
import { CorporateNavbar } from '../components/CorporateNavbar';
import { PageContainer } from '../components/PageContainer';
import { StatusAlert } from '../components/StatusAlert';
import { useSyncLocale } from '../lib/i18n';
import type { SharedPageProps } from '../types/fire';

interface AppLayoutProps {
    currentPath?: string;
    pendingCount?: number;
    hideStatusBanner?: boolean;
    children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'firewatch-sidebar-open';

export default function AppLayout({ currentPath, pendingCount, hideStatusBanner = false, children }: AppLayoutProps) {
    useSyncLocale();
    const { t } = useTranslation();
    const { auth } = usePage<SharedPageProps>().props;
    const isAuthenticated = Boolean(auth?.user);

    const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
        if (typeof window === 'undefined') {
            return true;
        }
        try {
            const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
            return saved === null ? true : saved === 'true';
        } catch {
            return true;
        }
    });
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

    useEffect(() => {
        try {
            window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(desktopSidebarOpen));
        } catch {
            // Ignore storage errors in private mode
        }
    }, [desktopSidebarOpen]);

    const handleToggleSidebar = useCallback(() => {
        if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setDesktopSidebarOpen((prev) => !prev);
        } else {
            setMobileSidebarOpen((prev) => !prev);
        }
    }, []);

    const handleCloseMobile = useCallback(() => {
        setMobileSidebarOpen(false);
    }, []);

    return (
        <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
            {isAuthenticated && (
                <AppSidebar
                    currentPath={currentPath}
                    pendingCount={pendingCount}
                    desktopOpen={desktopSidebarOpen}
                    mobileOpen={mobileSidebarOpen}
                    onCloseMobile={handleCloseMobile}
                />
            )}

            <div className="flex min-w-0 flex-1 flex-col">
                <CorporateNavbar
                    currentPath={currentPath}
                    pendingCount={pendingCount}
                    onToggleSidebar={isAuthenticated ? handleToggleSidebar : undefined}
                    desktopSidebarOpen={desktopSidebarOpen}
                    mobileSidebarOpen={mobileSidebarOpen}
                />

                <PageContainer as="main" variant="default" className="flex-1">
                    {!hideStatusBanner && <StatusAlert className="mb-5 sm:mb-6" />}

                    {children}
                </PageContainer>

                <footer className="shrink-0 border-t border-slate-200/80 bg-white/80 py-3.5 text-center text-xs text-slate-500 dark:border-slate-800/80 dark:bg-[#0f1115] dark:text-slate-400">
                    <PageContainer variant="header" className="flex items-center justify-center py-0">
                        <span>{t('welcome.footerText')}</span>
                    </PageContainer>
                </footer>
            </div>
        </div>
    );
}
