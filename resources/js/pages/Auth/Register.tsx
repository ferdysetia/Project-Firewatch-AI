import { Form, Head, Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

import { PasswordInput } from '../../components/PasswordInput';
import GuestLayout from '../../layouts/GuestLayout';

export default function Register() {
    const { t } = useTranslation();

    return (
        <GuestLayout title={t('auth.register.title')} subtitle={t('auth.register.subtitle')}>
            <Head title={t('auth.register.headTitle')} />

            <div className="mb-3.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                {t('auth.register.approvalNotice')}
            </div>

            <Form action="/register" method="post" className="flex flex-col gap-3.5">
                {({ errors, processing }) => (
                    <>
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="name" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {t('auth.register.name')}
                            </label>
                            <input
                                id="name"
                                name="name"
                                type="text"
                                required
                                autoFocus
                                autoComplete="name"
                                placeholder="Budi Santoso"
                                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                            />
                            {errors.name && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.name}</p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {t('auth.register.email')}
                            </label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                required
                                autoComplete="username"
                                placeholder="nama@perusahaan.co.id"
                                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                            />
                            {errors.email && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.email}</p>
                            )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="department"
                                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                    {t('auth.register.department')}
                                </label>
                                <input
                                    id="department"
                                    name="department"
                                    type="text"
                                    placeholder={t('auth.register.departmentPlaceholder')}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                                />
                                {errors.department && (
                                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                                        {errors.department}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="job_title"
                                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                                >
                                    {t('auth.register.jobTitle')}
                                </label>
                                <input
                                    id="job_title"
                                    name="job_title"
                                    type="text"
                                    placeholder={t('auth.register.jobTitlePlaceholder')}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400 dark:focus:ring-slate-400/15"
                                />
                                {errors.job_title && (
                                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                                        {errors.job_title}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="password"
                                className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                {t('auth.register.password')}
                            </label>
                            <PasswordInput id="password" name="password" autoComplete="new-password" />
                            {errors.password && (
                                <p className="text-xs font-medium text-red-600 dark:text-red-400">{errors.password}</p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="password_confirmation"
                                className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                {t('auth.register.passwordConfirm')}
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
                            {processing ? t('auth.register.submitting') : t('auth.register.submit')}
                        </button>

                        <p className="pt-1 text-center text-xs text-slate-600 dark:text-[#A1A09A]">
                            {t('auth.register.hasAccount')}{' '}
                            <Link
                                href="/login"
                                className="font-semibold text-slate-900 underline underline-offset-4 hover:text-[#dc2626] dark:text-white dark:hover:text-red-400"
                            >
                                {t('auth.register.loginLink')}
                            </Link>
                        </p>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}
