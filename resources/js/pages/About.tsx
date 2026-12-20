import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    BellRinging,
    ClipboardText,
    Cpu,
    Database,
    Eye,
    Fingerprint,
    Layout,
    Polygon,
    UsersThree,
    VideoCamera,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { CorporateNavbar } from '../components/CorporateNavbar';
import { PageContainer } from '../components/PageContainer';
import { useSyncLocale } from '../lib/i18n';
import type { SharedPageProps } from '../types/fire';

interface FunctionItem {
    title: string;
    desc: string;
}

interface ArchitectureStep {
    step: string;
    title: string;
    detail: string;
}

interface SpecItem {
    label: string;
    value: string;
}

interface SpecCard {
    category: string;
    items: SpecItem[];
}

const FUNCTION_STYLES: { iconBg: string; icon: ReactNode }[] = [
    {
        iconBg: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
        icon: <VideoCamera size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
        icon: <Polygon size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
        icon: <ClipboardText size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
        icon: <Fingerprint size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
        icon: <BellRinging size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
        icon: <UsersThree size={22} weight="duotone" aria-hidden="true" />,
    },
];

const SPEC_STYLES: { accentBg: string; iconBg: string; icon: ReactNode }[] = [
    {
        accentBg: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
        iconBg: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
        icon: <Cpu size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        accentBg: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
        iconBg: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
        icon: <Eye size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        accentBg: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
        iconBg: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
        icon: <Layout size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        accentBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
        iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
        icon: <Database size={22} weight="duotone" aria-hidden="true" />,
    },
];

export default function About() {
    useSyncLocale();
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const user = page.props.auth?.user;

    const functions = t('about.functions', { returnObjects: true }) as FunctionItem[];
    const architectureSteps = t('about.architectureSteps', { returnObjects: true }) as ArchitectureStep[];
    const specCards = t('about.specCards', { returnObjects: true }) as SpecCard[];

    return (
        <>
            <Head title={t('about.pageTitle')} />

            <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#f4f3ef] text-slate-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="sticky top-0 z-30 shrink-0">
                    <CorporateNavbar currentPath="/about" />
                </div>

                <main className="flex-1">
                    <PageContainer variant="default" className="pt-6 pb-12 sm:pt-10 sm:pb-16">
                        {/* Page Header */}
                        <section className="rounded-2xl border border-slate-200/90 bg-white px-6 py-8 shadow-xs sm:px-10 sm:py-11 dark:border-slate-800 dark:bg-[#161615] dark:shadow-none">
                            <div className="mx-auto max-w-3xl text-center">
                                <span className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-100 px-4 py-1.5 text-sm font-medium tracking-wide text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                                    {t('about.badge')}
                                </span>

                                <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                                    {t('about.title')}
                                </h1>

                                <p className="mt-3 text-justify text-sm leading-relaxed text-slate-600 [text-align-last:center] sm:text-base dark:text-[#A1A09A]">
                                    {t('about.subtitle')}
                                </p>

                                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                                    <Link
                                        href="/"
                                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                    >
                                        <ArrowLeft size={16} aria-hidden="true" />
                                        <span>{t('about.backToLanding')}</span>
                                    </Link>

                                    <Link
                                        href={user ? '/dashboard' : '/login'}
                                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#dc2626] px-5 text-sm font-semibold text-white transition hover:bg-[#b91c1c]"
                                    >
                                        <span>{user ? t('about.openDashboard') : t('about.ctaPrimaryGuest')}</span>
                                        <ArrowRight size={16} aria-hidden="true" />
                                    </Link>
                                </div>
                            </div>
                        </section>

                        {/* What Is This Project */}
                        <section className="mt-8 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8 lg:p-10 dark:border-slate-800 dark:bg-[#161615] dark:shadow-none">
                            <div className="mx-auto max-w-4xl">
                                <div className="text-center">
                                    <span className="inline-flex items-center justify-center rounded-md border border-red-200 bg-red-50 px-4 py-1.5 text-sm font-semibold tracking-wide text-red-700 dark:border-red-900/70 dark:bg-red-950/70 dark:text-red-300">
                                        {t('about.overviewBadge')}
                                    </span>
                                    <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                                        {t('about.overviewTitle')}
                                    </h2>
                                </div>
                                <p className="mt-5 text-justify text-sm leading-relaxed text-slate-700 sm:text-base dark:text-slate-300">
                                    {t('about.overviewLead')}
                                </p>
                                <p className="mt-3 text-justify text-sm leading-relaxed text-slate-600 sm:text-base dark:text-[#A1A09A]">
                                    {t('about.overviewBody')}
                                </p>
                            </div>
                        </section>

                        {/* Core Capabilities */}
                        <section className="mt-10">
                            <div className="mx-auto max-w-2xl text-center">
                                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                                    {t('about.keyFunctionsTitle')}
                                </h2>
                                <p className="mt-2 text-justify text-sm leading-relaxed text-slate-600 [text-align-last:center] sm:text-base dark:text-[#A1A09A]">
                                    {t('about.keyFunctionsSubtitle')}
                                </p>
                            </div>

                            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                                {functions.map((item, idx) => {
                                    const style = FUNCTION_STYLES[idx] ?? FUNCTION_STYLES[0];
                                    return (
                                        <article
                                            key={item.title}
                                            className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 dark:border-slate-800 dark:bg-[#161615] dark:shadow-none"
                                        >
                                            <div
                                                className={`flex h-10 w-10 items-center justify-center rounded-lg ${style.iconBg}`}
                                            >
                                                {style.icon}
                                            </div>
                                            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                                                {item.title}
                                            </h3>
                                            <p className="mt-2 text-justify text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                                                {item.desc}
                                            </p>
                                        </article>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Technical Specifications */}
                        <section className="mt-12">
                            <div className="mx-auto max-w-3xl text-center">
                                <span className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-1.5 text-sm font-normal tracking-wide text-slate-900 shadow-xs sm:text-base dark:border-slate-700 dark:bg-[#161615] dark:text-slate-100">
                                    {t('about.techBadge')}
                                </span>
                                <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                                    {t('about.techTitle')}
                                </h2>
                                <p className="mt-2 text-justify text-sm leading-relaxed text-slate-600 [text-align-last:center] sm:text-base dark:text-[#A1A09A]">
                                    {t('about.techSubtitle')}
                                </p>
                            </div>

                            {/* Processing Flow */}
                            <div className="mt-7 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-[#161615] dark:shadow-none">
                                <h3 className="text-center text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
                                    {t('about.architectureFlowTitle')}
                                </h3>
                                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                    {architectureSteps.map((flow) => (
                                        <div
                                            key={flow.step}
                                            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#1b1b1a]"
                                        >
                                            <span className="inline-flex rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white dark:bg-red-950/80 dark:text-red-200">
                                                {flow.step}
                                            </span>
                                            <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                                                {flow.title}
                                            </h4>
                                            <p className="mt-1.5 text-justify text-xs leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                                                {flow.detail}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Detailed Stack Matrix */}
                            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
                                {specCards.map((card, idx) => {
                                    const style = SPEC_STYLES[idx] ?? SPEC_STYLES[0];
                                    return (
                                        <article
                                            key={card.category}
                                            className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#161615] dark:shadow-none"
                                        >
                                            <div className="flex items-center gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                                                <div
                                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.iconBg}`}
                                                >
                                                    {style.icon}
                                                </div>
                                                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                                                    {card.category}
                                                </h3>
                                            </div>

                                            <dl className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
                                                {card.items.map((spec) => (
                                                    <div
                                                        key={spec.label}
                                                        className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                                                    >
                                                        <dt className="text-xs font-medium text-slate-500 sm:text-sm dark:text-slate-400">
                                                            {spec.label}
                                                        </dt>
                                                        <dd className="text-xs font-medium text-slate-900 sm:text-right sm:text-sm dark:text-slate-100">
                                                            {spec.value}
                                                        </dd>
                                                    </div>
                                                ))}
                                            </dl>
                                        </article>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Bottom CTA */}
                        <section className="mt-10 rounded-2xl bg-slate-900 px-6 py-9 text-center text-white sm:px-10 sm:py-11 dark:bg-[#161615] dark:ring-1 dark:ring-slate-800">
                            <div className="mx-auto max-w-xl">
                                <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{t('about.ctaTitle')}</h2>
                                <p className="mt-2.5 text-justify text-sm leading-relaxed text-slate-300 [text-align-last:center] dark:text-[#A1A09A]">
                                    {t('about.ctaDesc')}
                                </p>
                                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                                    <Link
                                        href={user ? '/dashboard' : '/login'}
                                        className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#dc2626] px-6 text-sm font-semibold text-white transition hover:bg-[#b91c1c]"
                                    >
                                        <span>{user ? t('about.ctaPrimaryAuth') : t('about.ctaPrimaryGuest')}</span>
                                        <ArrowRight size={16} aria-hidden="true" />
                                    </Link>
                                    {user && (
                                        <Link
                                            href="/live-monitor"
                                            className="inline-flex h-11 items-center rounded-lg border border-white/25 bg-slate-800/70 px-5 text-sm font-medium text-white transition hover:bg-slate-800"
                                        >
                                            {t('about.openMonitor')}
                                        </Link>
                                    )}
                                    <Link
                                        href="/"
                                        className="inline-flex h-11 items-center rounded-lg border border-white/25 bg-transparent px-5 text-sm font-medium text-slate-200 transition hover:bg-white/10"
                                    >
                                        {t('about.ctaSecondary')}
                                    </Link>
                                </div>
                            </div>
                        </section>
                    </PageContainer>
                </main>

                <footer className="shrink-0 border-t border-slate-200/80 bg-white/80 py-4 text-center text-xs text-slate-500 backdrop-blur-xs dark:border-slate-800/80 dark:bg-[#0a0a0a]/90 dark:text-slate-400">
                    <PageContainer variant="header" className="flex items-center justify-center py-0">
                        <span>{t('welcome.footerText')}</span>
                    </PageContainer>
                </footer>
            </div>
        </>
    );
}
