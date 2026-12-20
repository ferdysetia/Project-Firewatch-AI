import { Form, Head, Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

import { PasswordInput } from '../../components/PasswordInput';
import GuestLayout from '../../layouts/GuestLayout';

interface ResetPasswordProps {
    token: string;
    email: string;
    tokenValid?: boolean;
}

export default function ResetPassword({ token, email, tokenValid = true }: ResetPasswordProps) {
    const { t } = useTranslation();

    if (!tokenValid) {
        return (
            <GuestLayout title={t('auth.resetPassword.title')} subtitle={t('auth.resetPassword.invalidToken')}>
                <Head title={t('auth.resetPassword.headTitle')} />

                <div className="flex flex-col gap-4 text-center">
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200">
                        {t('auth.resetPassword.invalidToken')}
                    </div>

                    <Link
                        href="/forgot-password"
                        className="inline-flex h-10 items-center justify-center rounded-lg bg-[#dc2626] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#b91c1c]"
                    >
                        {t('auth.forgotPassword.submit')}
                    </Link>

                    <Link
                        href="/login"
                        className="text-xs font-semibold text-slate-600 underline underline-offset-4 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    >
                        {t('auth.forgotPassword.backToLogin')}
                    </Link>
                </div>
            </GuestLayout>
        );
    }

    return (
        <GuestLayout title={t('auth.resetPassword.title')} subtitle={t('auth.resetPassword.subtitle')}>
            <Head title={t('auth.resetPassword.headTitle')} />

            <Form action="/reset-password" method="post" className="flex flex-col gap-4">
                {({ errors, processing }) => (
                    <>
                        <input type="hidden" name="token" value={token} />

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {t('auth.resetPassword.email')}
                            </label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                value={email}
                                readOnly
                                required
                                autoComplete="username"
                                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 outline-none dark:border-slate-800 dark:bg-[#0f1115] dark:text-slate-300"
                            />
                            {errors.email && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.email}</p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="password"
                                className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                {t('auth.resetPassword.password')}
                            </label>
                            <PasswordInput id="password" name="password" autoFocus autoComplete="new-password" />
                            {errors.password && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.password}</p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="password_confirmation"
                                className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                {t('auth.resetPassword.passwordConfirm')}
                            </label>
                            <PasswordInput
                                id="password_confirmation"
                                name="password_confirmation"
                                autoComplete="new-password"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="mt-1 inline-flex h-10 cursor-pointer items-center justify-center rounded-lg bg-[#dc2626] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#b91c1c] disabled:opacity-60"
                        >
                            {processing ? t('auth.resetPassword.submitting') : t('auth.resetPassword.submit')}
                        </button>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}
