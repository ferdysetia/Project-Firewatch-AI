import { Form, Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import AppLayout from '../../layouts/AppLayout';

interface TelegramSettingsData {
    telegram_enabled: boolean;
    has_token: boolean;
    token_preview: string | null;
    telegram_chat_id: string;
    notify_on_escalation: boolean;
}

interface TelegramSettingsProps {
    settings: TelegramSettingsData;
}

export default function TelegramSettings({ settings }: TelegramSettingsProps) {
    const { t } = useTranslation();
    const [telegramEnabled, setTelegramEnabled] = useState(settings.telegram_enabled);
    const [botToken, setBotToken] = useState('');
    const [chatId, setChatId] = useState(settings.telegram_chat_id ?? '');
    const [notifyEscalation, setNotifyEscalation] = useState(settings.notify_on_escalation);
    const [testing, setTesting] = useState(false);

    const handleSendTest = () => {
        setTesting(true);
        router.post(
            '/settings/telegram/test',
            {
                telegram_bot_token: botToken.trim() || undefined,
                telegram_chat_id: chatId.trim() || undefined,
            },
            {
                preserveScroll: true,
                onFinish: () => setTesting(false),
            },
        );
    };

    return (
        <AppLayout currentPath="/integrations/telegram">
            <Head title={t('integrations.telegramHeadTitle')} />

            <PageHeader title={t('integrations.telegramTitle')} subtitle={t('integrations.telegramSubtitle')} />

            <div className="grid gap-6 lg:grid-cols-3">
                <div className="rounded-lg bg-white p-6 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[#19140023] lg:col-span-2 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                    <Form action="/settings/telegram" method="post" className="flex flex-col gap-5">
                        {({ errors, processing }) => (
                            <>
                                <label className="flex items-center justify-between gap-4 rounded-md border border-[#e3e3e0] p-3.5 dark:border-[#3E3E3A]">
                                    <div>
                                        <span className="block text-sm font-medium">
                                            {t('integrations.telegramEnableTitle')}
                                        </span>
                                        <span className="text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                            {t('integrations.telegramEnableDesc')}
                                        </span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        name="telegram_enabled"
                                        value="1"
                                        checked={telegramEnabled}
                                        onChange={(e) => setTelegramEnabled(e.target.checked)}
                                        className="h-4 w-4 accent-[#F53003]"
                                    />
                                </label>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="telegram_bot_token" className="text-sm font-medium">
                                        {t('integrations.telegramTokenLabel')}
                                    </label>
                                    <input
                                        id="telegram_bot_token"
                                        name="telegram_bot_token"
                                        type="password"
                                        value={botToken}
                                        onChange={(e) => setBotToken(e.target.value)}
                                        placeholder={
                                            settings.has_token
                                                ? t('integrations.telegramTokenSavedPlaceholder', {
                                                      preview:
                                                          settings.token_preview ?? t('integrations.configuredToken'),
                                                  })
                                                : t('integrations.telegramTokenEmptyPlaceholder')
                                        }
                                        className="rounded-md border border-[#e3e3e0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#0a0a0a]"
                                    />
                                    {errors.telegram_bot_token && (
                                        <p className="text-xs text-red-600">{errors.telegram_bot_token}</p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <label htmlFor="telegram_chat_id" className="text-sm font-medium">
                                        {t('integrations.telegramChatIdLabel')}
                                    </label>
                                    <input
                                        id="telegram_chat_id"
                                        name="telegram_chat_id"
                                        type="text"
                                        value={chatId}
                                        onChange={(e) => setChatId(e.target.value)}
                                        placeholder={t('integrations.telegramChatIdPlaceholder')}
                                        className="rounded-md border border-[#e3e3e0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#0a0a0a]"
                                    />
                                    {errors.telegram_chat_id && (
                                        <p className="text-xs text-red-600">{errors.telegram_chat_id}</p>
                                    )}
                                </div>

                                <label className="flex items-center gap-2.5 text-sm">
                                    <input
                                        type="checkbox"
                                        name="notify_on_escalation"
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
                                        {testing ? t('integrations.testingBtn') : t('integrations.sendTestBtn')}
                                    </button>
                                </div>
                            </>
                        )}
                    </Form>
                </div>

                <div className="rounded-lg bg-white p-5 text-sm ring-1 ring-[#19140023] dark:bg-[#161615] dark:ring-[#fffaed2d]">
                    <h2 className="mb-3 text-base font-semibold">{t('integrations.telegramGuideTitle')}</h2>
                    <ol className="flex list-decimal flex-col gap-2.5 pl-4 text-xs leading-relaxed text-[#706f6c] dark:text-[#A1A09A]">
                        <li>{t('integrations.telegramGuideStep1')}</li>
                        <li>{t('integrations.telegramGuideStep2')}</li>
                        <li>{t('integrations.telegramGuideStep3')}</li>
                        <li>{t('integrations.telegramGuideStep4')}</li>
                    </ol>
                </div>
            </div>
        </AppLayout>
    );
}
