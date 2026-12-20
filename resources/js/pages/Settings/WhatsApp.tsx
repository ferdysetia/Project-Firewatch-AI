import { Form, Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import AppLayout from '../../layouts/AppLayout';

type WhatsAppProvider = 'fonnte' | 'waha' | 'webhook';

interface WhatsAppSettingsData {
    whatsapp_enabled: boolean;
    whatsapp_provider: WhatsAppProvider;
    whatsapp_api_url: string;
    has_token: boolean;
    token_preview: string | null;
    whatsapp_target: string;
    whatsapp_session: string;
    whatsapp_notify_on_escalation: boolean;
}

interface WhatsAppSettingsProps {
    settings: WhatsAppSettingsData;
}

export default function WhatsAppSettings({ settings }: WhatsAppSettingsProps) {
    const { t } = useTranslation();
    const [whatsappEnabled, setWhatsappEnabled] = useState(settings.whatsapp_enabled);
    const [provider, setProvider] = useState<WhatsAppProvider>(settings.whatsapp_provider || 'fonnte');
    const [apiUrl, setApiUrl] = useState(settings.whatsapp_api_url ?? '');
    const [apiToken, setApiToken] = useState('');
    const [target, setTarget] = useState(settings.whatsapp_target ?? '');
    const [session, setSession] = useState(settings.whatsapp_session || 'default');
    const [notifyEscalation, setNotifyEscalation] = useState(settings.whatsapp_notify_on_escalation);
    const [testing, setTesting] = useState(false);

    const handleSendTest = () => {
        setTesting(true);
        router.post(
            '/settings/whatsapp/test',
            {
                whatsapp_provider: provider,
                whatsapp_api_url: apiUrl.trim() || undefined,
                whatsapp_api_token: apiToken.trim() || undefined,
                whatsapp_target: target.trim() || undefined,
                whatsapp_session: session.trim() || undefined,
            },
            {
                preserveScroll: true,
                onFinish: () => setTesting(false),
            },
        );
    };

    const providerOptions: Array<{ value: WhatsAppProvider; label: string; summary: string }> = [
        {
            value: 'fonnte',
            label: t('integrations.providers.fonnteLabel'),
            summary: t('integrations.providers.fonnteSummary'),
        },
        {
            value: 'waha',
            label: t('integrations.providers.wahaLabel'),
            summary: t('integrations.providers.wahaSummary'),
        },
        {
            value: 'webhook',
            label: t('integrations.providers.webhookLabel'),
            summary: t('integrations.providers.webhookSummary'),
        },
    ];

    return (
        <AppLayout currentPath="/integrations/whatsapp">
            <Head title={t('integrations.whatsappHeadTitle')} />

            <PageHeader title={t('integrations.whatsappTitle')} subtitle={t('integrations.whatsappSubtitle')} />

            <div className="grid gap-6 lg:grid-cols-3">
                <div className="rounded-lg bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#19140023] lg:col-span-2 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                    <Form action="/settings/whatsapp" method="post" className="flex flex-col gap-5">
                        {({ errors, processing }) => (
                            <>
                                <label className="flex items-center justify-between gap-4 rounded-md border border-[#e3e3e0] p-3.5 dark:border-[#3E3E3A]">
                                    <div>
                                        <span className="block text-sm font-medium">
                                            {t('integrations.whatsappEnableTitle')}
                                        </span>
                                        <span className="text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                            {t('integrations.whatsappEnableDesc')}
                                        </span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        name="whatsapp_enabled"
                                        value="1"
                                        checked={whatsappEnabled}
                                        onChange={(e) => setWhatsappEnabled(e.target.checked)}
                                        className="h-4 w-4 accent-[#F53003]"
                                    />
                                </label>

                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-medium">
                                        {t('integrations.whatsappProviderLabel')}
                                    </label>
                                    <div className="grid gap-2.5 sm:grid-cols-3">
                                        {providerOptions.map((opt) => (
                                            <label
                                                key={opt.value}
                                                className={`flex cursor-pointer flex-col gap-1 rounded-md border p-3 text-xs transition ${
                                                    provider === opt.value
                                                        ? 'border-[#1b1b18] bg-zinc-50 dark:border-[#eeeeec] dark:bg-[#0a0a0a]'
                                                        : 'border-[#e3e3e0] hover:border-[#1915014a] dark:border-[#3E3E3A]'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="radio"
                                                        name="whatsapp_provider"
                                                        value={opt.value}
                                                        checked={provider === opt.value}
                                                        onChange={() => setProvider(opt.value)}
                                                        className="accent-[#F53003]"
                                                    />
                                                    <span className="font-semibold text-[#1b1b18] dark:text-[#EDEDEC]">
                                                        {opt.label}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] leading-relaxed text-[#706f6c] dark:text-[#A1A09A]">
                                                    {opt.summary}
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                {(provider === 'waha' || provider === 'webhook') && (
                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="whatsapp_api_url" className="text-sm font-medium">
                                            {provider === 'waha'
                                                ? t('integrations.wahaUrlLabel')
                                                : t('integrations.webhookUrlLabel')}
                                        </label>
                                        <input
                                            id="whatsapp_api_url"
                                            name="whatsapp_api_url"
                                            type="text"
                                            value={apiUrl}
                                            onChange={(e) => setApiUrl(e.target.value)}
                                            placeholder={
                                                provider === 'waha'
                                                    ? t('integrations.wahaUrlPlaceholder')
                                                    : t('integrations.webhookUrlPlaceholder')
                                            }
                                            className="rounded-md border border-[#e3e3e0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#0a0a0a]"
                                        />
                                        {errors.whatsapp_api_url && (
                                            <p className="text-xs text-red-600">{errors.whatsapp_api_url}</p>
                                        )}
                                    </div>
                                )}

                                {provider === 'fonnte' && (
                                    <input type="hidden" name="whatsapp_api_url" value={apiUrl} />
                                )}

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="whatsapp_api_token" className="text-sm font-medium">
                                        {provider === 'fonnte'
                                            ? t('integrations.fonnteTokenLabel')
                                            : provider === 'waha'
                                              ? t('integrations.wahaTokenLabel')
                                              : t('integrations.webhookTokenLabel')}
                                    </label>
                                    <input
                                        id="whatsapp_api_token"
                                        name="whatsapp_api_token"
                                        type="password"
                                        value={apiToken}
                                        onChange={(e) => setApiToken(e.target.value)}
                                        placeholder={
                                            settings.has_token
                                                ? t('integrations.telegramTokenSavedPlaceholder', {
                                                      preview:
                                                          settings.token_preview ?? t('integrations.configuredToken'),
                                                  })
                                                : provider === 'fonnte'
                                                  ? t('integrations.fonnteTokenPlaceholder')
                                                  : t('integrations.optionalTokenPlaceholder')
                                        }
                                        className="rounded-md border border-[#e3e3e0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#0a0a0a]"
                                    />
                                    {errors.whatsapp_api_token && (
                                        <p className="text-xs text-red-600">{errors.whatsapp_api_token}</p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="whatsapp_target" className="text-sm font-medium">
                                        {provider === 'webhook'
                                            ? t('integrations.targetWebhookLabel')
                                            : t('integrations.targetPhoneLabel')}
                                    </label>
                                    <input
                                        id="whatsapp_target"
                                        name="whatsapp_target"
                                        type="text"
                                        value={target}
                                        onChange={(e) => setTarget(e.target.value)}
                                        placeholder={t('integrations.targetPlaceholder')}
                                        className="rounded-md border border-[#e3e3e0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#0a0a0a]"
                                    />
                                    <span className="text-[11px] text-[#706f6c] dark:text-[#A1A09A]">
                                        {t('integrations.targetHelp')}
                                    </span>
                                    {errors.whatsapp_target && (
                                        <p className="text-xs text-red-600">{errors.whatsapp_target}</p>
                                    )}
                                </div>

                                {provider === 'waha' && (
                                    <div className="flex flex-col gap-1.5">
                                        <label htmlFor="whatsapp_session" className="text-sm font-medium">
                                            {t('integrations.wahaSessionLabel')}
                                        </label>
                                        <input
                                            id="whatsapp_session"
                                            name="whatsapp_session"
                                            type="text"
                                            value={session}
                                            onChange={(e) => setSession(e.target.value)}
                                            placeholder="default"
                                            className="rounded-md border border-[#e3e3e0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#0a0a0a]"
                                        />
                                    </div>
                                )}

                                <label className="flex items-center gap-2.5 text-sm">
                                    <input
                                        type="checkbox"
                                        name="whatsapp_notify_on_escalation"
                                        value="1"
                                        checked={notifyEscalation}
                                        onChange={(e) => setNotifyEscalation(e.target.checked)}
                                        className="h-4 w-4 accent-[#F53003]"
                                    />
                                    <span>{t('integrations.notifyEscalation')}</span>
                                </label>

                                <div className="flex flex-wrap items-center gap-3 pt-2">
                                    <button
                                        type="submit"
                                        disabled={processing}
                                        className="rounded-md bg-[#1b1b18] px-4 py-2 text-sm font-medium text-white transition hover:bg-black disabled:opacity-50 dark:bg-[#eeeeec] dark:text-[#1C1C1A]"
                                    >
                                        {processing ? t('integrations.savingBtn') : t('integrations.saveSettingsBtn')}
                                    </button>

                                    <button
                                        type="button"
                                        disabled={testing}
                                        onClick={handleSendTest}
                                        className="rounded-md border border-[#19140035] px-4 py-2 text-sm font-medium transition hover:border-[#1915014a] disabled:opacity-50 dark:border-[#3E3E3A]"
                                    >
                                        {testing ? t('integrations.testingBtn') : t('integrations.sendTestWaBtn')}
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </div>

                <div className="rounded-lg bg-white p-5 text-sm ring-1 ring-[#19140023] dark:bg-[#161615] dark:ring-[#fffaed2d]">
                    <h2 className="mb-3 text-base font-semibold">{t('integrations.whatsappGuideTitle')}</h2>

                    {provider === 'fonnte' && (
                        <ol className="flex list-decimal flex-col gap-2.5 pl-4 text-xs leading-relaxed text-[#706f6c] dark:text-[#A1A09A]">
                            <li>{t('integrations.fonnteGuide1')}</li>
                            <li>{t('integrations.fonnteGuide2')}</li>
                            <li>{t('integrations.fonnteGuide3')}</li>
                            <li>{t('integrations.fonnteGuide4')}</li>
                        </ol>
                    )}

                    {provider === 'waha' && (
                        <ol className="flex list-decimal flex-col gap-2.5 pl-4 text-xs leading-relaxed text-[#706f6c] dark:text-[#A1A09A]">
                            <li>{t('integrations.wahaGuide1')}</li>
                            <li>{t('integrations.wahaGuide2')}</li>
                            <li>{t('integrations.wahaGuide3')}</li>
                        </ol>
                    )}

                    {provider === 'webhook' && (
                        <div className="flex flex-col gap-2 text-xs leading-relaxed text-[#706f6c] dark:text-[#A1A09A]">
                            <p>{t('integrations.webhookGuideDesc')}</p>
                            <pre className="overflow-x-auto rounded bg-zinc-100 p-2.5 font-mono text-[11px] dark:bg-zinc-900">
                                {`{\n  "event": "fire_alert",\n  "target": "0812...",\n  "message": "...",\n  "has_snapshot": true,\n  "alert": { ... }\n}`}
                            </pre>
                        </div>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
