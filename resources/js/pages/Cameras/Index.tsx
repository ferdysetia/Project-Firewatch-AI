import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '../../components/PageHeader';
import { StatusAlert } from '../../components/StatusAlert';
import AppLayout from '../../layouts/AppLayout';
import type { CameraProfile, RoiZone } from '../../types/fire';

interface CamerasIndexProps {
    cameras: CameraProfile[];
}

interface CameraFormState {
    name: string;
    location: string;
    floor: string;
    pic_name: string;
    nearest_apar: string;
    device_id: string;
    stream_url: string;
    confidence_threshold: number;
    is_active: boolean;
    roi_zones: RoiZone[];
}

const EMPTY_FORM: CameraFormState = {
    name: '',
    location: '',
    floor: '',
    pic_name: '',
    nearest_apar: '',
    device_id: '',
    stream_url: '',
    confidence_threshold: 0.5,
    is_active: true,
    roi_zones: [],
};

function toCapitalizedWords(value: string): string {
    return value.replace(/(^|[\s(/-])([a-z\u00C0-\u024F])/g, (match) => match.toUpperCase());
}

export default function CamerasIndex({ cameras }: CamerasIndexProps) {
    const { t } = useTranslation();
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState<CameraFormState>(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!navigator.mediaDevices?.enumerateDevices) {
            return;
        }
        void navigator.mediaDevices.enumerateDevices().then((all) => {
            setDevices(all.filter((d) => d.kind === 'videoinput'));
        });
    }, []);

    const handleCapitalizedChange = (
        field: 'name' | 'location' | 'floor' | 'pic_name' | 'nearest_apar',
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const input = e.target;
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const nextValue = toCapitalizedWords(input.value);
        setForm((prev) => ({ ...prev, [field]: nextValue }));
        window.requestAnimationFrame(() => {
            if (document.activeElement === input && start !== null && end !== null) {
                input.setSelectionRange(start, end);
            }
        });
    };

    const startEdit = (cam: CameraProfile) => {
        setEditingId(cam.id);
        setForm({
            name: toCapitalizedWords(cam.name),
            location: toCapitalizedWords(cam.location ?? ''),
            floor: toCapitalizedWords(cam.floor ?? ''),
            pic_name: toCapitalizedWords(cam.pic_name ?? ''),
            nearest_apar: toCapitalizedWords(cam.nearest_apar ?? ''),
            device_id: cam.device_id ?? '',
            stream_url: cam.stream_url ?? '',
            confidence_threshold: cam.confidence_threshold ?? 0.5,
            is_active: cam.is_active,
            roi_zones: cam.roi_zones ?? [],
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(EMPTY_FORM);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const normalizedName = toCapitalizedWords(form.name.trim());
        if (!normalizedName) return;

        setSubmitting(true);
        const payload = {
            name: normalizedName,
            location: toCapitalizedWords(form.location.trim()) || null,
            floor: toCapitalizedWords(form.floor.trim()) || null,
            pic_name: toCapitalizedWords(form.pic_name.trim()) || null,
            nearest_apar: toCapitalizedWords(form.nearest_apar.trim()) || null,
            device_id: form.device_id.trim() || null,
            stream_url: form.stream_url.trim() || null,
            confidence_threshold: form.confidence_threshold,
            is_active: form.is_active,
            roi_zones: JSON.stringify(form.roi_zones),
        };

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                cancelEdit();
            },
            onFinish: () => setSubmitting(false),
        };

        if (editingId !== null) {
            router.post(`/cameras/${editingId}`, payload, options);
        } else {
            router.post('/cameras', payload, options);
        }
    };

    const handleToggleActive = (cam: CameraProfile) => {
        router.post(
            `/cameras/${cam.id}`,
            {
                name: cam.name,
                location: cam.location,
                floor: cam.floor,
                pic_name: cam.pic_name,
                nearest_apar: cam.nearest_apar,
                device_id: cam.device_id,
                stream_url: cam.stream_url,
                confidence_threshold: cam.confidence_threshold,
                is_active: !cam.is_active,
                roi_zones: JSON.stringify(cam.roi_zones ?? []),
            },
            { preserveScroll: true },
        );
    };

    const handleDelete = (cam: CameraProfile) => {
        router.delete(`/cameras/${cam.id}`, { preserveScroll: true });
    };

    const inputClassName =
        'h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400';

    return (
        <AppLayout currentPath="/camera-profiles" hideStatusBanner>
            <Head title={t('cameras.headTitle')} />

            {/* Header Halaman */}
            <PageHeader
                title={t('cameras.title')}
                subtitle={t('cameras.subtitle')}
                className="mb-5"
                actions={
                    <Link
                        href="/live-monitor"
                        className="inline-flex h-9 w-fit shrink-0 items-center gap-2 rounded-lg bg-[#dc2626] px-3.5 text-xs font-medium whitespace-nowrap text-white shadow-xs transition hover:bg-[#b91c1c]"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                        >
                            <path d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14v-4z" />
                            <rect x="3" y="6" width="12" height="12" rx="2" />
                        </svg>
                        <span>{t('cameras.openMonitor')}</span>
                    </Link>
                }
            />

            <StatusAlert className="mb-5" />

            {/* Dua Kontainer Utama: Form Tambah Profil Kamera + Daftar Profil Kamera Tersimpan */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
                {/* Kontainer 1: Tambah / Edit Profil Kamera */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-5 dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none">
                    <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                        <h2 className="text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
                            {editingId !== null ? t('cameras.editTitle', { id: editingId }) : t('cameras.addTitle')}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">{t('cameras.formSubtitle')}</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4 p-5 text-sm">
                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="cam_name"
                                className="text-xs font-medium text-slate-700 dark:text-slate-200"
                            >
                                {t('cameras.nameLabel')}
                            </label>
                            <input
                                id="cam_name"
                                type="text"
                                required
                                autoCapitalize="words"
                                value={form.name}
                                onChange={(e) => handleCapitalizedChange('name', e)}
                                placeholder={t('cameras.namePlaceholder')}
                                className={`${inputClassName} capitalize`}
                            />
                        </div>

                        <div className="grid gap-3.5 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="cam_location"
                                    className="text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                    {t('cameras.locationLabel')}
                                </label>
                                <input
                                    id="cam_location"
                                    type="text"
                                    autoCapitalize="words"
                                    value={form.location}
                                    onChange={(e) => handleCapitalizedChange('location', e)}
                                    placeholder={t('cameras.locationPlaceholder')}
                                    className={`${inputClassName} capitalize`}
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="cam_floor"
                                    className="text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                    {t('cameras.floorLabel')}
                                </label>
                                <input
                                    id="cam_floor"
                                    type="text"
                                    autoCapitalize="words"
                                    value={form.floor}
                                    onChange={(e) => handleCapitalizedChange('floor', e)}
                                    placeholder={t('cameras.floorPlaceholder')}
                                    className={`${inputClassName} capitalize`}
                                />
                            </div>
                        </div>

                        <div className="grid gap-3.5 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="cam_pic"
                                    className="text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                    {t('cameras.picLabel')}
                                </label>
                                <input
                                    id="cam_pic"
                                    type="text"
                                    autoCapitalize="words"
                                    value={form.pic_name}
                                    onChange={(e) => handleCapitalizedChange('pic_name', e)}
                                    placeholder={t('cameras.picPlaceholder')}
                                    className={`${inputClassName} capitalize`}
                                />
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="cam_apar"
                                    className="text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                    {t('cameras.aparLabel')}
                                </label>
                                <input
                                    id="cam_apar"
                                    type="text"
                                    autoCapitalize="words"
                                    value={form.nearest_apar}
                                    onChange={(e) => handleCapitalizedChange('nearest_apar', e)}
                                    placeholder={t('cameras.aparPlaceholder')}
                                    className={`${inputClassName} capitalize`}
                                />
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="cam_device"
                                className="text-xs font-medium text-slate-700 dark:text-slate-200"
                            >
                                {t('cameras.deviceLabel')}
                            </label>
                            {devices.length > 0 ? (
                                <select
                                    id="cam_device"
                                    value={form.device_id}
                                    onChange={(e) => setForm((p) => ({ ...p, device_id: e.target.value }))}
                                    className={inputClassName}
                                >
                                    <option value="">{t('cameras.deviceAuto')}</option>
                                    {devices.map((d, idx) => (
                                        <option key={d.deviceId || idx} value={d.deviceId}>
                                            {d.label || t('common.cameraFallbackName', { index: idx + 1 })}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    id="cam_device"
                                    type="text"
                                    value={form.device_id}
                                    onChange={(e) => setForm((p) => ({ ...p, device_id: e.target.value }))}
                                    placeholder={t('cameras.devicePlaceholder')}
                                    className={inputClassName}
                                />
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label
                                htmlFor="cam_stream"
                                className="text-xs font-medium text-slate-700 dark:text-slate-200"
                            >
                                {t('cameras.streamLabel')}
                            </label>
                            <input
                                id="cam_stream"
                                type="text"
                                value={form.stream_url}
                                onChange={(e) => setForm((p) => ({ ...p, stream_url: e.target.value }))}
                                placeholder={t('cameras.streamPlaceholder')}
                                className={inputClassName}
                            />
                        </div>

                        <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#0f1115]">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                    htmlFor="cam_conf"
                                    className="text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                    {t('cameras.thresholdLabel')}
                                </label>
                                <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200">
                                    {Math.round(form.confidence_threshold * 100)}%
                                </span>
                            </div>
                            <input
                                id="cam_conf"
                                type="range"
                                min={0.25}
                                max={0.85}
                                step={0.05}
                                value={form.confidence_threshold}
                                onChange={(e) =>
                                    setForm((p) => ({ ...p, confidence_threshold: Number(e.target.value) }))
                                }
                                className="h-2 w-full cursor-pointer accent-[#dc2626]"
                            />
                        </div>

                        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100/70 dark:border-slate-800 dark:bg-[#0f1115] dark:text-slate-200">
                            <input
                                type="checkbox"
                                checked={form.is_active}
                                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                                className="h-4 w-4 cursor-pointer rounded accent-[#dc2626]"
                            />
                            <span>{t('cameras.showInMonitor')}</span>
                        </label>

                        {form.roi_zones.length > 0 && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-[#0f1115]">
                                <div className="mb-1 flex items-center justify-between">
                                    <span className="font-medium text-slate-800 dark:text-slate-200">
                                        {t('cameras.savedRoiTitle', { count: form.roi_zones.length })}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setForm((p) => ({ ...p, roi_zones: [] }))}
                                        className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                                    >
                                        {t('cameras.clearRoi')}
                                    </button>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-[#A1A09A]">{t('cameras.roiHint')}</p>
                            </div>
                        )}

                        <div className="flex items-center gap-2.5 pt-1">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-50 dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:bg-white"
                            >
                                {submitting
                                    ? t('cameras.savingBtn')
                                    : editingId !== null
                                      ? t('cameras.updateBtn')
                                      : t('cameras.saveBtn')}
                            </button>
                            {editingId !== null && (
                                <button
                                    type="button"
                                    onClick={cancelEdit}
                                    className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    {t('cameras.cancelBtn')}
                                </button>
                            )}
                        </div>
                    </form>
                </section>

                {/* Kontainer 2: Daftar Profil Kamera yang Sudah Dibuat */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-7 dark:border-[#fffaed2d] dark:bg-[#161615] dark:shadow-none">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
                                {t('cameras.listTitle')}
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">
                                {t('cameras.listSubtitle')}
                            </p>
                        </div>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-300">
                            {t('cameras.registeredCount', { count: cameras.length })}
                        </span>
                    </div>

                    <div className="p-5">
                        {cameras.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0f1115] dark:text-[#A1A09A]">
                                {t('cameras.emptyListPrefix')} <strong>{t('cameras.emptyListHighlight')}</strong>{' '}
                                {t('cameras.emptyListSuffix')}
                            </div>
                        ) : (
                            <div className="grid gap-4 sm:grid-cols-2">
                                {cameras.map((cam) => (
                                    <div
                                        key={cam.id}
                                        className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-[#0f1115] dark:hover:border-slate-700"
                                    >
                                        <div>
                                            <div className="flex items-start justify-between gap-2.5">
                                                <div className="min-w-0">
                                                    <h3 className="truncate text-sm font-semibold capitalize text-slate-900 sm:text-base dark:text-white">
                                                        {cam.name}
                                                    </h3>
                                                    <p className="mt-0.5 truncate text-xs capitalize text-slate-500 dark:text-[#A1A09A]">
                                                        {[cam.location, cam.floor].filter(Boolean).join(' • ') ||
                                                            t('cameras.locationUnfilled')}
                                                    </p>
                                                </div>
                                                <span
                                                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                                                        cam.is_active
                                                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                            : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                                    }`}
                                                >
                                                    {cam.is_active
                                                        ? t('cameras.activeOnMonitor')
                                                        : t('cameras.inactiveBadge')}
                                                </span>
                                            </div>

                                            <dl className="mt-3.5 grid grid-cols-2 gap-2.5 rounded-md border border-slate-200/80 bg-white p-3 text-xs dark:border-slate-800 dark:bg-[#161615]">
                                                <div>
                                                    <dt className="text-[11px] text-slate-400">
                                                        {t('cameras.picArea')}
                                                    </dt>
                                                    <dd className="mt-0.5 truncate font-medium capitalize text-slate-800 dark:text-slate-200">
                                                        {cam.pic_name ?? '-'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[11px] text-slate-400">
                                                        {t('cameras.nearestApar')}
                                                    </dt>
                                                    <dd className="mt-0.5 truncate font-medium capitalize text-slate-800 dark:text-slate-200">
                                                        {cam.nearest_apar ?? '-'}
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[11px] text-slate-400">
                                                        {t('cameras.thresholdShort')}
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                                                        {Math.round(cam.confidence_threshold * 100)}%
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt className="text-[11px] text-slate-400">
                                                        {t('cameras.roiZoneLabel')}
                                                    </dt>
                                                    <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                                                        {t('cameras.areaCount', { count: cam.roi_zones?.length ?? 0 })}
                                                    </dd>
                                                </div>
                                            </dl>
                                        </div>

                                        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3 text-xs dark:border-slate-800">
                                            <button
                                                type="button"
                                                onClick={() => startEdit(cam)}
                                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                {t('cameras.editBtn')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(cam)}
                                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                                            >
                                                {cam.is_active ? t('cameras.deactivateBtn') : t('cameras.activateBtn')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(cam)}
                                                className="ml-auto rounded-md border border-red-200 bg-red-50/70 px-2.5 py-1 font-medium text-red-700 transition hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
                                            >
                                                {t('cameras.deleteBtn')}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}
