import { Form, Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import { SopChecklistPanel } from '../../components/SopChecklistPanel';
import { StatusBadge } from '../../components/StatusBadge';
import AppLayout from '../../layouts/AppLayout';
import { getIntlLocale } from '../../lib/i18n';
import type { AlertIntegrityReport, FileIntegrityCheck, FireAlert } from '../../types/fire';

interface FireAlertShowProps {
    alert: FireAlert;
    integrity: AlertIntegrityReport;
}

const INTEGRITY_BADGE_CLASSES: Record<FileIntegrityCheck['status'], string> = {
    verified:
        'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800',
    tampered: 'bg-red-50 text-red-800 ring-1 ring-red-300 dark:bg-red-950/70 dark:text-red-300 dark:ring-red-800',
    missing:
        'bg-amber-50 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800',
    unrecorded:
        'bg-slate-100 text-slate-700 ring-1 ring-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
};

function formatDateTimeWib(iso: string, intlLocale: string): string {
    return new Date(iso).toLocaleString(intlLocale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    });
}

function ChevronIcon({ open }: { open: boolean }) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-[#A1A09A] ${
                open ? 'rotate-180' : ''
            }`}
        >
            <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                clipRule="evenodd"
            />
        </svg>
    );
}

export default function FireAlertShow({ alert: initialAlert, integrity }: FireAlertShowProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);
    const [copiedHash, setCopiedHash] = useState<string | null>(null);
    const [alert, setAlert] = useState<FireAlert>(initialAlert);
    const [selectedStatus, setSelectedStatus] = useState<string>(
        initialAlert.status === 'pending' ? 'confirmed_fire' : initialAlert.status,
    );
    const [showIncidentInfo, setShowIncidentInfo] = useState(true);
    const [showFrameDetails, setShowFrameDetails] = useState(true);
    const [showIntegritySection, setShowIntegritySection] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deletionReason, setDeletionReason] = useState('');
    const [deleting, setDeleting] = useState(false);

    const copyHash = (hash: string) => {
        void navigator.clipboard?.writeText(hash).then(() => {
            setCopiedHash(hash);
            window.setTimeout(() => setCopiedHash((prev) => (prev === hash ? null : prev)), 2000);
        });
    };

    const handleDelete = () => {
        setDeleting(true);
        router.delete(`/fire-alerts/${alert.slug}`, {
            data: { deletion_reason: deletionReason.trim() || undefined },
            onFinish: () => {
                setDeleting(false);
                setShowDeleteModal(false);
            },
        });
    };

    const integrityCopy: Record<FileIntegrityCheck['status'], { label: string; description: string }> = {
        verified: {
            label: t('fireAlerts.integrity.verifiedLabel'),
            description: t('fireAlerts.integrity.verifiedDesc'),
        },
        tampered: {
            label: t('fireAlerts.integrity.tamperedLabel'),
            description: t('fireAlerts.integrity.tamperedDesc'),
        },
        missing: {
            label: t('fireAlerts.integrity.missingLabel'),
            description: t('fireAlerts.integrity.missingDesc'),
        },
        unrecorded: {
            label: t('fireAlerts.integrity.unrecordedLabel'),
            description: t('fireAlerts.integrity.unrecordedDesc'),
        },
    };

    const cardClass =
        'rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 sm:p-5 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]';
    const subBoxClass =
        'rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0f1115]';

    return (
        <AppLayout currentPath="/fire-alerts">
            <Head title={t('fireAlerts.showHeadTitle', { slug: alert.slug })} />

            <PageHeader
                title={t('fireAlerts.showTitle')}
                subtitle={`${t('fireAlerts.timeCode')}: ${alert.slug}`}
                actions={
                    <>
                        <Link
                            href="/fire-alerts"
                            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            &larr; {t('fireAlerts.backBtn')}
                        </Link>
                        {alert.status === 'pending' && (alert.escalation_level ?? 0) > 0 && (
                            <span className="inline-flex h-9 items-center rounded-lg bg-red-600 px-3.5 text-sm font-medium text-white">
                                {t('fireAlerts.criticalEscalationBanner')}
                            </span>
                        )}
                        <StatusBadge status={alert.status} size="md" />
                        <button
                            type="button"
                            onClick={() => setShowDeleteModal(true)}
                            className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-red-300 bg-white px-3.5 text-sm font-medium text-red-700 transition hover:bg-red-50 dark:border-red-800 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-950/50"
                        >
                            {t('fireAlerts.deleteAlert')}
                        </button>
                    </>
                }
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="flex flex-col gap-6 lg:col-span-7 xl:col-span-8">
                    {/* 1. Bukti Visual (Foto) */}
                    <section className={cardClass}>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                {t('fireAlerts.visualEvidence')}
                            </h2>
                            <span className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium capitalize text-red-700 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300">
                                {alert.detected_label} ({alert.confidence.toFixed(1)}%)
                            </span>
                        </div>

                        <div className="overflow-hidden rounded-lg bg-zinc-950 ring-1 ring-slate-200 dark:ring-slate-800">
                            <img
                                src={`/fire-alerts/${alert.slug}/snapshot`}
                                alt={`Snapshot alert ${alert.slug}`}
                                className="max-h-[480px] w-full object-contain"
                            />
                        </div>
                    </section>

                    {/* 2. Informasi Kejadian (Collapsible, default terbuka) */}
                    <section className={cardClass}>
                        <button
                            type="button"
                            onClick={() => setShowIncidentInfo((prev) => !prev)}
                            aria-expanded={showIncidentInfo}
                            className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left ${
                                showIncidentInfo ? 'mb-4 border-b border-slate-100 pb-3 dark:border-slate-800' : ''
                            }`}
                        >
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                {t('fireAlerts.incidentInfo')}
                            </h2>
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#A1A09A]">
                                {showIncidentInfo ? t('fireAlerts.closeSection') : t('fireAlerts.openSection')}
                                <ChevronIcon open={showIncidentInfo} />
                            </span>
                        </button>

                        {showIncidentInfo && (
                            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                                <div className={subBoxClass}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.cameraLocationLabel')}
                                    </dt>
                                    <dd className="mt-1 font-medium capitalize text-slate-900 dark:text-white">
                                        {alert.camera_label}
                                    </dd>
                                </div>

                                <div className={subBoxClass}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.yoloResultLabel')}
                                    </dt>
                                    <dd className="mt-1 font-medium capitalize text-slate-900 dark:text-white">
                                        {alert.detected_label} ({alert.confidence.toFixed(1)}%)
                                    </dd>
                                </div>

                                <div className={subBoxClass}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.detectedTimeLabel')}
                                    </dt>
                                    <dd className="mt-1 font-medium text-slate-900 dark:text-white">
                                        {formatDateTimeWib(alert.detected_at, intlLocale)}
                                    </dd>
                                </div>

                                <div className={subBoxClass}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.cameraOperatorLabel')}
                                    </dt>
                                    <dd className="mt-1 font-medium capitalize text-slate-900 dark:text-white">
                                        {alert.user?.name ?? '-'}
                                    </dd>
                                </div>

                                <div className={`${subBoxClass} sm:col-span-2`}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.savedPhotoLabel')}
                                    </dt>
                                    <dd className="mt-1 break-all font-mono text-slate-800 dark:text-slate-200">
                                        {alert.snapshot_path}
                                    </dd>
                                </div>
                            </dl>
                        )}
                    </section>

                    {/* 3. Rincian Frame Terdeteksi (Collapsible, default terbuka, 3 per baris) */}
                    {alert.detected_frames && alert.detected_frames.length > 0 && (
                        <section className={cardClass}>
                            <button
                                type="button"
                                onClick={() => setShowFrameDetails((prev) => !prev)}
                                aria-expanded={showFrameDetails}
                                className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left ${
                                    showFrameDetails ? 'mb-4 border-b border-slate-100 pb-3 dark:border-slate-800' : ''
                                }`}
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                        {t('fireAlerts.detectedFrames')}
                                    </h2>
                                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200">
                                        {t('fireAlerts.frameCountBadge', { count: alert.detected_frames.length })}
                                    </span>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#A1A09A]">
                                    {showFrameDetails ? t('fireAlerts.closeSection') : t('fireAlerts.openSection')}
                                    <ChevronIcon open={showFrameDetails} />
                                </span>
                            </button>

                            {showFrameDetails && (
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                                    {alert.detected_frames.map((item) => (
                                        <div
                                            key={item.frame}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-sm dark:border-slate-800 dark:bg-[#0f1115]"
                                        >
                                            <span className="font-medium text-slate-900 dark:text-white">
                                                {t('fireAlerts.frameNumber', { frame: item.frame })}
                                            </span>
                                            <div className="flex flex-wrap gap-1.5">
                                                {item.detections.map((d, idx) => (
                                                    <span
                                                        key={idx}
                                                        className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium capitalize text-red-700 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
                                                    >
                                                        {d.label} {d.confidence.toFixed(1)}%
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {/* 4. Keamanan & Integritas Bukti Digital (Paling bawah, collapsible, default tertutup) */}
                    <section className={cardClass}>
                        <button
                            type="button"
                            onClick={() => setShowIntegritySection((prev) => !prev)}
                            aria-expanded={showIntegritySection}
                            className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 text-left ${
                                showIntegritySection ? 'mb-4 border-b border-slate-100 pb-3 dark:border-slate-800' : ''
                            }`}
                        >
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {t('fireAlerts.digitalIntegrity')}
                                </h2>
                                <span
                                    className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ${
                                        INTEGRITY_BADGE_CLASSES[integrity.snapshot.status]
                                    }`}
                                >
                                    {integrityCopy[integrity.snapshot.status].label}
                                </span>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#A1A09A]">
                                {showIntegritySection ? t('fireAlerts.closeSection') : t('fireAlerts.openSection')}
                                <ChevronIcon open={showIntegritySection} />
                            </span>
                        </button>

                        {showIntegritySection && (
                            <>
                                <p className="mb-4 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                                    {integrityCopy[integrity.snapshot.status].description}
                                </p>

                                <div className="flex flex-col gap-3 text-sm">
                                    <div className={subBoxClass}>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-medium text-slate-900 dark:text-white">
                                                {t('fireAlerts.photoShaTitle')}
                                            </span>
                                            {integrity.snapshot.recorded_sha256 && (
                                                <button
                                                    type="button"
                                                    onClick={() => copyHash(integrity.snapshot.recorded_sha256!)}
                                                    className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                                                >
                                                    {copiedHash === integrity.snapshot.recorded_sha256
                                                        ? t('fireAlerts.copiedBtn')
                                                        : t('fireAlerts.copyBtn')}
                                                </button>
                                            )}
                                        </div>
                                        <p className="mt-1.5 break-all font-mono text-slate-600 dark:text-[#A1A09A]">
                                            {integrity.snapshot.recorded_sha256 ?? '-'}
                                        </p>
                                    </div>
                                </div>
                            </>
                        )}
                    </section>
                </div>

                {/* Kolom Kanan: SOP Darurat, Tindak Lanjut, Jejak Tindak Lanjut */}
                <div className="flex flex-col gap-6 lg:col-span-5 xl:col-span-4">
                    {(alert.status === 'confirmed_fire' || (alert.sop_checklist && alert.sop_checklist.length > 0)) && (
                        <SopChecklistPanel
                            alert={alert}
                            onUpdated={(updated) => setAlert(updated)}
                            onResolve={() => router.reload()}
                        />
                    )}

                    <section className={cardClass}>
                        <div className="mb-4 border-b border-slate-100 pb-3 dark:border-slate-800">
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                                {t('fireAlerts.followUp')}
                            </h2>
                            <p className="mt-1 text-sm text-slate-600 dark:text-[#A1A09A]">
                                {t('fireAlerts.followUpSubtitle')}
                            </p>
                        </div>

                        <Form
                            action={`/fire-alerts/${alert.slug}/review`}
                            method="post"
                            className="flex flex-col gap-4"
                        >
                            {({ errors, processing }) => (
                                <>
                                    <div className="flex flex-col gap-2 text-sm">
                                        <span className="font-medium text-slate-900 dark:text-white">
                                            {t('fireAlerts.decisionLabel')}
                                        </span>
                                        <div className="flex flex-col gap-2">
                                            <label
                                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 transition ${
                                                    selectedStatus === 'confirmed_fire'
                                                        ? 'border-red-400 bg-red-50/70 dark:border-red-700 dark:bg-red-950/30'
                                                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#0f1115]'
                                                }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="status"
                                                    value="confirmed_fire"
                                                    checked={selectedStatus === 'confirmed_fire'}
                                                    onChange={(e) => setSelectedStatus(e.target.value)}
                                                    className="h-4 w-4 cursor-pointer accent-red-600"
                                                />
                                                <span className="font-normal text-red-700 dark:text-red-400">
                                                    {t('fireAlerts.decisionConfirmedFire')}
                                                </span>
                                            </label>

                                            <label
                                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 transition ${
                                                    selectedStatus === 'false_alarm'
                                                        ? 'border-slate-400 bg-slate-50 dark:border-slate-600 dark:bg-slate-900/50'
                                                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#0f1115]'
                                                }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="status"
                                                    value="false_alarm"
                                                    checked={selectedStatus === 'false_alarm'}
                                                    onChange={(e) => setSelectedStatus(e.target.value)}
                                                    className="h-4 w-4 cursor-pointer accent-slate-800"
                                                />
                                                <span className="font-normal text-slate-800 dark:text-slate-200">
                                                    {t('fireAlerts.decisionFalseAlarm')}
                                                </span>
                                            </label>

                                            <label
                                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 transition ${
                                                    selectedStatus === 'resolved'
                                                        ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                                                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#0f1115]'
                                                }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="status"
                                                    value="resolved"
                                                    checked={selectedStatus === 'resolved'}
                                                    onChange={(e) => setSelectedStatus(e.target.value)}
                                                    className="h-4 w-4 cursor-pointer accent-emerald-600"
                                                />
                                                <span className="font-normal text-emerald-700 dark:text-emerald-400">
                                                    {t('fireAlerts.decisionResolved')}
                                                </span>
                                            </label>
                                        </div>
                                        {errors.status && <p className="text-sm text-red-600">{errors.status}</p>}
                                    </div>

                                    <div className="flex flex-col gap-1.5 text-sm">
                                        <label
                                            htmlFor="resolution_notes"
                                            className="font-medium text-slate-900 dark:text-white"
                                        >
                                            {t('fireAlerts.resolutionNotesLabel')}
                                        </label>
                                        <textarea
                                            id="resolution_notes"
                                            name="resolution_notes"
                                            rows={3}
                                            defaultValue={alert.resolution_notes ?? ''}
                                            placeholder={t('fireAlerts.resolutionNotesPlaceholder')}
                                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:focus:border-slate-400"
                                        />
                                        {errors.resolution_notes && (
                                            <p className="text-sm text-red-600">{errors.resolution_notes}</p>
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={processing}
                                        className="w-full cursor-pointer rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:bg-white"
                                    >
                                        {processing ? t('fireAlerts.savingFollowUp') : t('fireAlerts.saveFollowUp')}
                                    </button>
                                </>
                            )}
                        </Form>
                    </section>

                    {alert.reviewed_at && (
                        <section className={cardClass}>
                            <h2 className="mb-4 border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-white">
                                {t('fireAlerts.lastTrailTitle')}
                            </h2>

                            <dl className="flex flex-col gap-3 text-sm">
                                <div className={`${subBoxClass} flex items-center justify-between gap-2`}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.reviewedByLabel')}
                                    </dt>
                                    <dd className="font-medium capitalize text-slate-900 dark:text-white">
                                        {alert.reviewer?.name ?? '-'}
                                    </dd>
                                </div>

                                <div className={`${subBoxClass} flex items-center justify-between gap-2`}>
                                    <dt className="text-slate-500 dark:text-[#A1A09A]">
                                        {t('fireAlerts.reviewedAtLabel')}
                                    </dt>
                                    <dd className="font-medium text-slate-900 dark:text-white">
                                        {formatDateTimeWib(alert.reviewed_at, intlLocale)}
                                    </dd>
                                </div>

                                {alert.resolution_notes && (
                                    <div className={subBoxClass}>
                                        <dt className="text-slate-500 dark:text-[#A1A09A]">
                                            {t('fireAlerts.notesLabel')}
                                        </dt>
                                        <dd className="mt-1 leading-relaxed text-slate-800 dark:text-slate-200">
                                            {alert.resolution_notes}
                                        </dd>
                                    </div>
                                )}
                            </dl>
                        </section>
                    )}
                </div>
            </div>

            {showDeleteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl ring-1 ring-slate-200 dark:bg-[#161615] dark:ring-[#fffaed2d]">
                        <h2 className="mb-2 text-sm font-semibold text-red-600 dark:text-red-400">
                            {t('fireAlerts.showDeleteTitle', { slug: alert.slug })}
                        </h2>
                        <p className="mb-4 text-sm leading-relaxed text-slate-600 dark:text-[#A1A09A]">
                            {t('fireAlerts.showDeleteDescPrefix')} <strong>{t('fireAlerts.auditLogsBtn')}</strong>.
                        </p>
                        <div className="mb-5 flex flex-col gap-1.5 text-sm">
                            <label
                                htmlFor="show_deletion_reason"
                                className="font-medium text-slate-900 dark:text-white"
                            >
                                {t('fireAlerts.deleteReasonLabel')}
                            </label>
                            <textarea
                                id="show_deletion_reason"
                                rows={2}
                                value={deletionReason}
                                onChange={(e) => setDeletionReason(e.target.value)}
                                placeholder={t('fireAlerts.showDeletePlaceholder')}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100"
                            />
                        </div>
                        <div className="flex justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setShowDeleteModal(false)}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200"
                            >
                                {t('fireAlerts.cancelBtn')}
                            </button>
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={handleDelete}
                                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                            >
                                {deleting ? t('fireAlerts.deletingBtn') : t('fireAlerts.confirmDeleteBtn')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
