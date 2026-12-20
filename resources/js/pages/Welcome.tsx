import { Head, Link, usePage } from '@inertiajs/react';
import {
    BellRinging,
    CaretLeft,
    CaretRight,
    Factory,
    Fire,
    Lightning,
    ShieldCheck,
    Warehouse,
} from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CorporateNavbar } from '../components/CorporateNavbar';
import { PageContainer } from '../components/PageContainer';
import { useSyncLocale } from '../lib/i18n';
import type { SharedPageProps } from '../types/fire';

type StoryStepId = 'monitor' | 'detect' | 'alert' | 'sop';

interface StoryStepMeta {
    id: StoryStepId;
    number: string;
    image: string;
    imageAlt: string;
    showBoundingBox?: boolean;
    showNotificationMock?: boolean;
    showSopMock?: boolean;
}

const STORY_STEP_META: StoryStepMeta[] = [
    {
        id: 'monitor',
        number: '01',
        image: '/images/auth-slide-1.jpg',
        imageAlt: 'SMT reflow solder line in a manufacturing facility',
    },
    {
        id: 'detect',
        number: '02',
        image: '/images/auth-slide-2.jpg',
        imageAlt: 'Micro-welding station with spark detection bounding box',
        showBoundingBox: true,
    },
    {
        id: 'alert',
        number: '03',
        image: '/images/auth-slide-3.jpg',
        imageAlt: 'PCB burn-in and battery test room with fire safety gear',
        showNotificationMock: true,
    },
    {
        id: 'sop',
        number: '04',
        image: '/images/auth-slide-4.jpg',
        imageAlt: 'High-voltage switchgear room with smoke sensors and CCTV',
        showSopMock: true,
    },
];

const HIGHLIGHT_STYLES: { iconBg: string; icon: ReactNode }[] = [
    {
        iconBg: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
        icon: <Fire size={20} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
        icon: <ShieldCheck size={20} weight="duotone" aria-hidden="true" />,
    },
    {
        iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
        icon: <BellRinging size={20} weight="duotone" aria-hidden="true" />,
    },
];

const ZONE_STYLES: { accentBg: string; iconBg: string; icon: ReactNode }[] = [
    {
        accentBg: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
        iconBg: 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300',
        icon: <Factory size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        accentBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
        iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
        icon: <Warehouse size={22} weight="duotone" aria-hidden="true" />,
    },
    {
        accentBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
        iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
        icon: <Lightning size={22} weight="duotone" aria-hidden="true" />,
    },
];

export default function Welcome() {
    useSyncLocale();
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const user = page.props.auth?.user;
    const [activeStepIndex, setActiveStepIndex] = useState(0);

    const translatedSteps = t('welcome.steps', { returnObjects: true }) as {
        tabLabel: string;
        title: string;
        desc: string;
        zoneLabel: string;
        statusChip: string;
    }[];
    const translatedHighlights = t('welcome.highlights', { returnObjects: true }) as {
        title: string;
        desc: string;
    }[];
    const translatedZones = t('welcome.zones', { returnObjects: true }) as {
        tag: string;
        title: string;
        desc: string;
    }[];

    const activeMeta = STORY_STEP_META[activeStepIndex];
    const activeCopy = translatedSteps[activeStepIndex] ?? translatedSteps[0];

    const goPrevStep = () => {
        setActiveStepIndex((prev) => (prev - 1 + STORY_STEP_META.length) % STORY_STEP_META.length);
    };

    const goNextStep = () => {
        setActiveStepIndex((prev) => (prev + 1) % STORY_STEP_META.length);
    };

    return (
        <>
            <Head title={t('welcome.pageTitle')} />

            <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#f4f3ef] text-slate-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="sticky top-0 z-30 shrink-0">
                    <CorporateNavbar currentPath="/" />
                </div>

                <main className="flex-1">
                    {/* Hero Section */}
                    <PageContainer variant="default" className="pt-4 pb-8 sm:pt-6 sm:pb-12 lg:pt-8">
                        <section className="animate-fade-up relative flex min-h-[460px] w-full items-center overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-900 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.28)] sm:h-[520px] lg:h-[560px] dark:border-slate-800 dark:shadow-none">
                            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                                <img
                                    src="/images/japan-factory-fire-safety.jpg"
                                    alt="Automated manufacturing plant fire safety infrastructure"
                                    className="animate-ken-burns h-full w-full object-cover object-right sm:object-center"
                                />

                                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/68 to-slate-950/15 lg:from-slate-950/90 lg:via-slate-950/50 lg:to-transparent" />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/20" />
                            </div>

                            <div className="relative z-10 w-full px-6 py-10 sm:px-10 sm:py-12 lg:px-14">
                                <div className="max-w-lg">
                                    <h1 className="animate-fade-up-delay-1 text-2xl leading-[1.15] font-bold tracking-tight text-white sm:text-4xl lg:text-[42px]">
                                        {t('welcome.heroTitle')}
                                    </h1>

                                    <p className="animate-fade-up-delay-2 mt-3.5 max-w-md text-xs leading-relaxed text-slate-200 sm:mt-4 sm:text-sm lg:text-[15px]">
                                        {t('welcome.heroSubtitle')}
                                    </p>

                                    <div className="animate-fade-up-delay-3 mt-6 flex flex-wrap items-center gap-3 sm:mt-8">
                                        <Link
                                            href={user ? '/dashboard' : '/login'}
                                            className="group inline-flex h-11 items-center gap-2 rounded-lg bg-[#dc2626] px-6 text-sm font-semibold text-white shadow-lg shadow-red-950/40 transition hover:bg-[#b91c1c]"
                                        >
                                            <span>{user ? t('welcome.ctaDashboard') : t('welcome.ctaLogin')}</span>
                                            <svg
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2"
                                                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                                                aria-hidden="true"
                                            >
                                                <path d="M5 12h14" />
                                                <path d="m12 5 7 7-7 7" />
                                            </svg>
                                        </Link>

                                        <a
                                            href="#tentang-sistem"
                                            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-white/25 bg-slate-950/55 px-5 text-sm font-medium text-slate-100 backdrop-blur-md transition hover:border-white/50 hover:bg-slate-900/75"
                                        >
                                            <span>{t('welcome.learnMore')}</span>
                                            <svg
                                                viewBox="0 0 20 20"
                                                fill="currentColor"
                                                className="h-4 w-4"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    fillRule="evenodd"
                                                    d="M10 3a.75.75 0 0 1 .75.75v10.638l3.96-4.158a.75.75 0 1 1 1.08 1.04l-5.25 5.5a.75.75 0 0 1-1.08 0l-5.25-5.5a.75.75 0 1 1 1.08-1.04l3.96 4.158V3.75A.75.75 0 0 1 10 3Z"
                                                    clipRule="evenodd"
                                                />
                                            </svg>
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Apa Itu FireWatch AI */}
                        <section id="tentang-sistem" className="scroll-mt-20 pt-14 pb-6 sm:pt-20">
                            {/* Centered Heading & Executive Summary */}
                            <div className="mx-auto max-w-3xl text-center">
                                <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                                    {t('welcome.whatIsTitle')}
                                </h2>
                                <p className="mt-3.5 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-[#A1A09A]">
                                    {t('welcome.whatIsDesc')}
                                </p>
                            </div>

                            {/* Single-Row 4-Column Step Selector */}
                            <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-2 rounded-xl bg-white p-1.5 shadow-xs ring-1 ring-slate-200/80 sm:grid-cols-2 lg:grid-cols-4 dark:bg-[#161615] dark:shadow-none dark:ring-slate-800">
                                {STORY_STEP_META.map((meta, index) => {
                                    const isActive = index === activeStepIndex;
                                    const stepCopy = translatedSteps[index];
                                    return (
                                        <button
                                            key={meta.id}
                                            type="button"
                                            onClick={() => setActiveStepIndex(index)}
                                            className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium whitespace-nowrap transition-all duration-200 sm:text-sm ${
                                                isActive
                                                    ? 'bg-slate-900 text-white shadow-xs dark:bg-[#eeeeec] dark:text-[#1C1C1A]'
                                                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A09A] dark:hover:bg-slate-800/70 dark:hover:text-white'
                                            }`}
                                        >
                                            <span
                                                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                                                    isActive
                                                        ? 'bg-red-600 text-white'
                                                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                                }`}
                                            >
                                                {meta.number}
                                            </span>
                                            <span>{stepCopy?.tabLabel}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* 12-Column M3 Expressive Bento Grid */}
                            <div className="mt-7 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
                                {/* Row 1 Left: Interactive Visual Stage (7 cols) */}
                                <article className="group flex flex-col justify-between overflow-hidden rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80 transition duration-300 sm:p-5 lg:col-span-7 dark:bg-[#161615] dark:shadow-none dark:ring-slate-800">
                                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-950">
                                        <img
                                            src={activeMeta.image}
                                            alt={activeMeta.imageAlt}
                                            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-slate-950/35" />

                                        {/* Top Camera Overlay Chips */}
                                        <div className="absolute inset-x-3.5 top-3.5 flex flex-wrap items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-950/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                                                <span className="h-2 w-2 rounded-xs bg-emerald-400" />
                                                {activeCopy?.zoneLabel}
                                            </span>
                                            <span
                                                className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium backdrop-blur-md ${
                                                    activeMeta.id === 'detect'
                                                        ? 'bg-red-600/95 text-white'
                                                        : 'bg-white/95 text-slate-900'
                                                }`}
                                            >
                                                {activeCopy?.statusChip}
                                            </span>
                                        </div>

                                        {/* Contextual Visual Overlays per Step */}
                                        {activeMeta.showBoundingBox && (
                                            <div
                                                aria-hidden="true"
                                                className="pointer-events-none absolute top-[44%] left-[42%] h-24 w-28 rounded-md border-2 border-red-500 bg-red-500/10 shadow-[0_0_24px_rgba(239,68,68,0.45)] sm:h-28 sm:w-32"
                                            >
                                                <span className="absolute -top-7 left-0 rounded-md bg-red-600 px-2 py-0.5 text-xs font-semibold text-white shadow-xs">
                                                    {t('welcome.boundingBoxLabel')}
                                                </span>
                                            </div>
                                        )}

                                        {activeMeta.showNotificationMock && (
                                            <div className="absolute right-3.5 bottom-3.5 left-3.5 mx-auto max-w-sm rounded-xl border border-white/20 bg-slate-950/85 p-3 text-center text-white shadow-lg backdrop-blur-md">
                                                <p className="text-xs font-semibold text-amber-300">
                                                    {t('welcome.notifOverlayTitle')}
                                                </p>
                                                <p className="mt-0.5 text-xs text-slate-200">
                                                    {t('welcome.notifOverlayDesc')}
                                                </p>
                                            </div>
                                        )}

                                        {activeMeta.showSopMock && (
                                            <div className="absolute right-3.5 bottom-3.5 left-3.5 mx-auto max-w-sm rounded-xl border border-emerald-400/30 bg-slate-950/85 p-3 text-center text-white shadow-lg backdrop-blur-md">
                                                <p className="text-xs font-semibold text-emerald-300">
                                                    {t('welcome.sopOverlayTitle')}
                                                </p>
                                                <p className="mt-0.5 text-xs text-slate-200">
                                                    {t('welcome.sopOverlayDesc')}
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="mx-auto max-w-xl px-2 pt-5 text-center">
                                        <span className="text-xs font-medium text-red-600 dark:text-red-400">
                                            {t('welcome.stagePrefix')} {activeMeta.number} - {activeCopy?.tabLabel}
                                        </span>
                                        <h3 className="mt-1.5 text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
                                            {activeCopy?.title}
                                        </h3>
                                        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                                            {activeCopy?.desc}
                                        </p>
                                    </div>

                                    <div className="mt-5 flex items-center justify-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={goPrevStep}
                                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            <CaretLeft size={14} weight="bold" aria-hidden="true" />
                                            <span>{t('welcome.prevBtn')}</span>
                                        </button>
                                        <span className="font-mono text-xs text-slate-500 dark:text-[#A1A09A]">
                                            {activeStepIndex + 1} / {STORY_STEP_META.length}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={goNextStep}
                                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                                        >
                                            <span>{t('welcome.nextBtn')}</span>
                                            <CaretRight size={14} weight="bold" aria-hidden="true" />
                                        </button>
                                    </div>
                                </article>

                                {/* Row 1 Right: 3 Balanced Horizontal Cards in Tonal Container (5 cols) */}
                                <aside className="flex flex-col justify-between rounded-2xl bg-[#eceae4] p-5 ring-1 ring-slate-200/80 sm:p-6 lg:col-span-5 dark:bg-[#141413] dark:ring-slate-800">
                                    <div className="text-center">
                                        <span className="inline-flex rounded-md bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs dark:bg-[#1d1d1b] dark:text-slate-300">
                                            {t('welcome.whyTag')}
                                        </span>
                                        <h3 className="mt-3 text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
                                            {t('welcome.whyTitle')}
                                        </h3>
                                    </div>

                                    <div className="mt-5 flex flex-1 flex-col justify-center gap-3.5">
                                        {translatedHighlights.map((item, idx) => {
                                            const style = HIGHLIGHT_STYLES[idx] ?? HIGHLIGHT_STYLES[0];
                                            return (
                                                <div
                                                    key={item.title}
                                                    className="flex items-start gap-3.5 rounded-xl bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 dark:bg-[#1b1b19]"
                                                >
                                                    <div
                                                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.iconBg}`}
                                                    >
                                                        {style.icon}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                                                            {item.title}
                                                        </h4>
                                                        <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#A1A09A]">
                                                            {item.desc}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </aside>

                                {/* Row 2: 3 Uniform Cards Highlighting Factory Deployment Zones */}
                                {translatedZones.map((zone, idx) => {
                                    const style = ZONE_STYLES[idx] ?? ZONE_STYLES[0];
                                    return (
                                        <article
                                            key={zone.title}
                                            className="flex flex-col items-center rounded-2xl bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/80 transition duration-300 hover:-translate-y-0.5 lg:col-span-4 dark:bg-[#161615] dark:shadow-none dark:ring-slate-800"
                                        >
                                            <span
                                                className={`inline-flex rounded-md px-3 py-1 text-xs font-medium ${style.accentBg}`}
                                            >
                                                {zone.tag}
                                            </span>
                                            <div
                                                className={`mt-4 flex h-11 w-11 items-center justify-center rounded-lg ${style.iconBg}`}
                                            >
                                                {style.icon}
                                            </div>
                                            <h3 className="mt-3.5 text-base font-semibold text-slate-900 dark:text-white">
                                                {zone.title}
                                            </h3>
                                            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                                                {zone.desc}
                                            </p>
                                        </article>
                                    );
                                })}

                                {/* Row 3: Centered Bottom CTA Container (12 cols) */}
                                <div className="rounded-2xl bg-slate-900 px-6 py-9 text-center text-white sm:px-10 sm:py-11 lg:col-span-12 dark:bg-[#161615] dark:ring-1 dark:ring-slate-800">
                                    <div className="mx-auto max-w-xl">
                                        <h3 className="text-xl font-bold tracking-tight sm:text-2xl">
                                            {t('welcome.bottomTitle')}
                                        </h3>
                                        <p className="mt-2.5 text-sm leading-relaxed text-slate-300 dark:text-[#A1A09A]">
                                            {t('welcome.bottomDesc')}
                                        </p>
                                        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                                            <Link
                                                href={user ? '/live-monitor' : '/register'}
                                                className="inline-flex h-11 items-center rounded-lg bg-[#dc2626] px-6 text-sm font-semibold text-white transition hover:bg-[#b91c1c]"
                                            >
                                                {user ? t('welcome.bottomCtaAuth') : t('welcome.bottomCtaGuest')}
                                            </Link>
                                        </div>
                                    </div>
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
