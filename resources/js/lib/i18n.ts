import { router, usePage } from '@inertiajs/react';
import i18n, { type TFunction } from 'i18next';
import { useEffect } from 'react';
import { initReactI18next } from 'react-i18next';

import { en } from '../locales/en';
import { id } from '../locales/id';
import { ja } from '../locales/ja';
import type { LocaleOption, PermissionDescriptor, SharedPageProps, SupportedLocale } from '../types/fire';

export const LOCALE_STORAGE_KEY = 'firewatch-locale';

export const DEFAULT_LOCALE_OPTIONS: LocaleOption[] = [
    { code: 'id', short: 'ID', label: 'Bahasa Indonesia' },
    { code: 'en', short: 'EN', label: 'English' },
    { code: 'ja', short: 'JA', label: '日本語' },
];

export function normalizeSupportedLocale(value?: string | null): SupportedLocale {
    if (value === 'en' || value === 'ja' || value === 'id') {
        return value;
    }
    return 'id';
}

export function getIntlLocale(locale?: string | null): string {
    switch (normalizeSupportedLocale(locale)) {
        case 'en':
            return 'en-US';
        case 'ja':
            return 'ja-JP';
        default:
            return 'id-ID';
    }
}

function getInitialLocale(): SupportedLocale {
    if (typeof window !== 'undefined') {
        try {
            const pageEl = document.getElementById('app');
            const rawPage = pageEl?.getAttribute('data-page');
            if (rawPage) {
                const parsed = JSON.parse(rawPage) as { props?: { locale?: string } };
                if (parsed.props?.locale) {
                    return normalizeSupportedLocale(parsed.props.locale);
                }
            }
            const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
            if (stored) {
                return normalizeSupportedLocale(stored);
            }
        } catch {
            // Ignore malformed DOM or private storage restrictions
        }
    }
    return 'id';
}

if (!i18n.isInitialized) {
    const initial = getInitialLocale();
    void i18n.use(initReactI18next).init({
        resources: {
            id: { translation: id },
            en: { translation: en },
            ja: { translation: ja },
        },
        lng: initial,
        fallbackLng: 'id',
        interpolation: {
            escapeValue: false,
        },
    });
    if (typeof document !== 'undefined') {
        document.documentElement.lang = initial;
    }
}

export function applyClientLocale(locale: SupportedLocale): void {
    if (i18n.language !== locale) {
        void i18n.changeLanguage(locale);
    }
    if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
    }
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
        } catch {
            // Ignore storage errors
        }
    }
}

export function switchLocale(locale: SupportedLocale, onFinish?: () => void): void {
    applyClientLocale(locale);
    router.post(
        '/locale',
        { locale },
        {
            preserveScroll: true,
            preserveState: true,
            onFinish,
        },
    );
}

export function useSyncLocale(): SupportedLocale {
    const page = usePage<SharedPageProps>();
    const serverLocale = normalizeSupportedLocale(page.props.locale);

    useEffect(() => {
        applyClientLocale(serverLocale);
    }, [serverLocale]);

    return serverLocale;
}

export function translatePermissionGroup(t: TFunction, group: string): string {
    return t(`permissions.groups.${group}`, { defaultValue: group });
}

export function translatePermissionItem(
    t: TFunction,
    perm: Pick<PermissionDescriptor, 'key' | 'label' | 'description'>,
): { label: string; description: string } {
    return {
        label: t(`permissions.items.${perm.key}.label`, { defaultValue: perm.label }),
        description: t(`permissions.items.${perm.key}.description`, { defaultValue: perm.description }),
    };
}

export function translateRoleMeta(
    t: TFunction,
    role: { slug?: string | null; name: string; description?: string | null },
): { name: string; description: string | null } {
    if (!role.slug) {
        return { name: role.name, description: role.description ?? null };
    }
    const baseKey = `roles.system.${role.slug}`;
    const name = t(`${baseKey}.name`, { defaultValue: role.name });
    const description = role.description ? t(`${baseKey}.description`, { defaultValue: role.description }) : null;
    return { name, description };
}

export function translateDeviceLabel(t: TFunction, rawLabel?: string | null): string {
    if (!rawLabel || rawLabel === 'Perangkat Tidak Dikenal') {
        return t('deviceLabels.unknownDevice');
    }
    const parts = rawLabel.split(' di ');
    if (parts.length !== 2) {
        return rawLabel;
    }
    const [rawBrowser, rawOs] = parts;
    const browser = rawBrowser === 'Browser Web' ? t('deviceLabels.webBrowser') : rawBrowser;
    const os = rawOs === 'Perangkat Lain' ? t('deviceLabels.otherDevice') : rawOs;
    return t('deviceLabels.onPlatform', { browser, os });
}

export function translateServerStatus(t: TFunction, rawStatus?: string | null): string {
    if (!rawStatus) {
        return '';
    }
    const exactMatch = t(`serverStatus.exact.${rawStatus}`, { defaultValue: '' });
    if (exactMatch) {
        return exactMatch;
    }
    const bulkMatch = rawStatus.match(/^(\d+)\s+alert berhasil dihapus dan tercatat permanen di Log Penghapusan\.$/);
    if (bulkMatch) {
        return t('serverStatus.bulkAlertsDeleted', { count: Number(bulkMatch[1]) });
    }
    const startedMatch = rawStatus.match(/^YOLO Service berhasil dinyalakan di port (\d+)\.$/);
    if (startedMatch) {
        return t('serverStatus.yoloStartedOnPort', { port: startedMatch[1] });
    }
    const warmingMatch = rawStatus.match(
        /^YOLO Service sedang memuat model di port (\d+), status akan otomatis diperbarui\.$/,
    );
    if (warmingMatch) {
        return t('serverStatus.yoloWarmingOnPort', { port: warmingMatch[1] });
    }
    const exitMatch = rawStatus.match(/^YOLO Service berhenti saat startup \((.+)\)\.$/);
    if (exitMatch) {
        return t('serverStatus.yoloExitedStartup', { detail: exitMatch[1] });
    }
    return rawStatus;
}

export default i18n;
