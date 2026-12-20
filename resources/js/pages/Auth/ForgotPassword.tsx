import { Form, Head, Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

import GuestLayout from '../../layouts/GuestLayout';

export default function ForgotPassword() {
    const { t } = useTranslation();

    return (
        <GuestLayout title={t('auth.forgotPassword.title')} subtitle={t('auth.forgotPassword.subtitle')}>
            <Head title={t('auth.forgotPassword.headTitle')} />

            <Form action="/forgot-password" method="post" className="flex flex-col gap-4">
                {({ errors, processing }) => (
                    <>
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {t('auth.forgotPassword.email')}
                            </label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                required
                                autoFocus
                                autoComplete="username"
                                placeholder="nama@perusahaan.co.id"
                                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                            />
                            {errors.email && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.email}</p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="mt-1 inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[#dc2626] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#b91c1c] disabled:opacity-60"
                        >
                            {processing ? t('auth.forgotPassword.submitting') : t('auth.forgotPassword.submit')}
                        </button>

                        <p className="pt-1 text-center text-xs text-slate-600 dark:text-[#A1A09A]">
                            <Link
                                href="/login"
                                className="font-semibold text-slate-900 underline underline-offset-4 hover:text-[#dc2626] dark:text-white dark:hover:text-red-400"
                            >
                                {t('auth.forgotPassword.backToLogin')}
                            </Link>
                        </p>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}
