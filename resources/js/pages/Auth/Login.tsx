import { Form, Head, Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

import { PasswordInput } from '../../components/PasswordInput';
import GuestLayout from '../../layouts/GuestLayout';

export default function Login() {
    const { t } = useTranslation();

    return (
        <GuestLayout title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}>
            <Head title={t('auth.login.headTitle')} />

            <Form action="/login" method="post" className="flex flex-col gap-4">
                {({ errors, processing }) => (
                    <>
                        {errors.approval && (
                            <div
                                role="alert"
                                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200"
                            >
                                {errors.approval}
                            </div>
                        )}

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {t('auth.login.email')}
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

                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label
                                    htmlFor="password"
                                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                    {t('auth.login.password')}
                                </label>
                                <Link
                                    href="/forgot-password"
                                    className="text-xs font-medium text-[#dc2626] underline-offset-4 transition hover:underline dark:text-red-400"
                                >
                                    {t('auth.login.forgot')}
                                </Link>
                            </div>
                            <PasswordInput id="password" name="password" autoComplete="current-password" />
                            {errors.password && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.password}</p>
                            )}
                        </div>

                        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-[#A1A09A]">
                            <input
                                type="checkbox"
                                name="remember"
                                value="1"
                                className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-[#dc2626] dark:border-slate-700"
                            />
                            <span>{t('auth.login.remember')}</span>
                        </label>

                        <button
                            type="submit"
                            disabled={processing}
                            className="mt-1 inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[#dc2626] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#b91c1c] disabled:opacity-60"
                        >
                            {processing ? t('auth.login.submitting') : t('auth.login.submit')}
                        </button>

                        <p className="pt-1 text-center text-xs text-slate-600 dark:text-[#A1A09A]">
                            {t('auth.login.noAccount')}{' '}
                            <Link
                                href="/register"
                                className="font-semibold text-slate-900 underline underline-offset-4 hover:text-[#dc2626] dark:text-white dark:hover:text-red-400"
                            >
                                {t('auth.login.registerLink')}
                            </Link>
                        </p>

                        <p className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-center text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-[#0f1115] dark:text-[#A1A09A]">
                            {t('auth.login.supportHint')}
                        </p>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}
