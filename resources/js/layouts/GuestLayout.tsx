import { Link, usePage } from '@inertiajs/react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FireWatchLogo } from '../components/FireWatchLogo';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { PageContainer } from '../components/PageContainer';
import { translateServerStatus, useSyncLocale } from '../lib/i18n';
import type { SharedPageProps } from '../types/fire';

interface GuestLayoutProps {
    title: string;
    subtitle?: string;
    children: ReactNode;
}

const AUTH_SLIDE_SOURCES = [
    '/images/auth-slide-1.jpg',
    '/images/auth-slide-2.jpg',
    '/images/auth-slide-3.jpg',
    '/images/auth-slide-4.jpg',
];

const SLIDE_INTERVAL_MS = 4_500;

export default function GuestLayout({ title, subtitle, children }: GuestLayoutProps) {
    useSyncLocale();
    const { t } = useTranslation();
    const page = usePage<SharedPageProps>();
    const status = typeof page.props.status === 'string' && page.props.status.trim() !== '' ? page.props.status : null;
    const [activeSlide, setActiveSlide] = useState(0);
    const slideAlts = t('auth.carousel.slides', { returnObjects: true }) as string[];
    const slides = AUTH_SLIDE_SOURCES.map((src, index) => ({
        src,
        alt: slideAlts[index] ?? 'FireWatch AI',
    }));

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setActiveSlide((prev) => (prev + 1) % slides.length);
        }, SLIDE_INTERVAL_MS);

        return () => window.clearTimeout(timer);
    }, [activeSlide, slides.length]);

    const goPrevSlide = () => {
        setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
    };

    const goNextSlide = () => {
        setActiveSlide((prev) => (prev + 1) % slides.length);
    };

    return (
        <div className="relative flex min-h-screen items-center justify-center bg-slate-100 text-slate-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(220,38,38,0.06),transparent_48%)] dark:bg-[radial-gradient(circle_at_30%_20%,rgba(220,38,38,0.12),transparent_48%)]"
            />

            <PageContainer variant="auth" as="main" className="animate-fade-up relative z-10">
                <div className="grid w-full overflow-hidden rounded-2xl bg-white shadow-[0_28px_70px_-20px_rgba(15,23,42,0.24)] ring-1 ring-slate-200/90 sm:rounded-3xl lg:grid-cols-12 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                    {/* Left Visual Auto-Slide Carousel Panel */}
                    <div className="group relative aspect-[4/3] overflow-hidden bg-slate-900 sm:aspect-[16/10] lg:col-span-6 lg:aspect-auto lg:h-full lg:min-h-[550px]">
                        <div
                            className="absolute inset-0 flex h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            style={{ transform: `translateX(-${activeSlide * 100}%)` }}
                        >
                            {slides.map((slide) => (
                                <div key={slide.src} className="relative h-full w-full shrink-0 overflow-hidden">
                                    <img
                                        src={slide.src}
                                        alt={slide.alt}
                                        className="h-full w-full object-cover object-center"
                                    />
                                </div>
                            ))}
                        </div>

                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-slate-950/20"
                        />

                        {/* Left & Right Carousel Navigation Arrows */}
                        <button
                            type="button"
                            onClick={goPrevSlide}
                            aria-label={t('auth.carousel.prevSlide')}
                            className="absolute top-1/2 left-3 z-10 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-white backdrop-blur-md transition hover:border-white/50 hover:bg-slate-950/85 sm:left-4"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                className="h-4 w-4"
                                aria-hidden="true"
                            >
                                <path d="m15 18-6-6 6-6" />
                            </svg>
                        </button>

                        <button
                            type="button"
                            onClick={goNextSlide}
                            aria-label={t('auth.carousel.nextSlide')}
                            className="absolute top-1/2 right-3 z-10 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-slate-950/55 text-white backdrop-blur-md transition hover:border-white/50 hover:bg-slate-950/85 sm:right-4"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                className="h-4 w-4"
                                aria-hidden="true"
                            >
                                <path d="m9 18 6-6-6-6" />
                            </svg>
                        </button>

                        <div className="absolute inset-x-4 bottom-4 z-10 flex items-end justify-between gap-4 text-white sm:inset-x-6 sm:bottom-5">
                            <div className="flex min-w-0 items-center gap-3">
                                <FireWatchLogo className="h-9 w-9 shrink-0 rounded-xl shadow-sm" />
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold tracking-tight text-white">FireWatch AI</p>
                                    <p className="line-clamp-2 text-xs leading-snug text-slate-200">
                                        {t('auth.slideSubtitle')}
                                    </p>
                                </div>
                            </div>

                            <div
                                className="flex shrink-0 items-center gap-1.5"
                                aria-label={t('auth.carousel.slideNav')}
                            >
                                {slides.map((slide, idx) => (
                                    <button
                                        key={slide.src}
                                        type="button"
                                        onClick={() => setActiveSlide(idx)}
                                        aria-label={t('auth.carousel.showSlide', { index: idx + 1 })}
                                        className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                                            activeSlide === idx ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                                        }`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right Form Panel */}
                    <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-6 lg:px-11 lg:py-7">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <Link
                                href="/"
                                className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#dc2626] sm:text-sm dark:text-[#A1A09A] dark:hover:text-red-400"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                >
                                    <path d="M19 12H5" />
                                    <path d="m12 19-7-7 7-7" />
                                </svg>
                                <span>{t('auth.backToHome')}</span>
                            </Link>
                            <LanguageSwitcher />
                        </div>

                        <div className="mb-5">
                            <h1 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                                {title}
                            </h1>
                            {subtitle && (
                                <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#A1A09A]">
                                    {subtitle}
                                </p>
                            )}
                        </div>

                        {status && (
                            <div
                                role="status"
                                className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed font-medium text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200"
                            >
                                {translateServerStatus(t, status)}
                            </div>
                        )}

                        {children}
                    </div>
                </div>
            </PageContainer>
        </div>
    );
}
