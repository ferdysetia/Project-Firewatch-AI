import { Head, Link } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CameraFeedCard, type CameraSlotConfig } from '../components/CameraFeedCard';
import { ImageDetectionTester } from '../components/ImageDetectionTester';
import { PageHeader } from '../components/PageHeader';
import { SopChecklistPanel } from '../components/SopChecklistPanel';
import { StatusBadge } from '../components/StatusBadge';
import AppLayout from '../layouts/AppLayout';
import { fireAlarmSiren } from '../lib/alarmAudio';
import { getCsrfHeaders } from '../lib/csrf';
import { getIntlLocale, translateServerStatus } from '../lib/i18n';
import type { CameraHealthStatus, CameraProfile, FireAlert, HardwareLogEntry, YoloDetection } from '../types/fire';

interface MonitorProps {
    pending_alerts: FireAlert[];
    cameras: CameraProfile[];
}

interface HealthResponse {
    online: boolean;
    model?: string;
    classes?: string[];
    newly_escalated?: number;
    escalated_count?: number;
    escalated_ids?: number[];
}

interface StartYoloResponse {
    online: boolean;
    already_running?: boolean;
    started?: boolean;
    starting?: boolean;
    model?: string;
    classes?: string[];
    message?: string;
}

export default function Monitor({ pending_alerts, cameras }: MonitorProps) {
    const { t, i18n } = useTranslation();
    const intlLocale = getIntlLocale(i18n.language);
    const kioskContainerRef = useRef<HTMLDivElement | null>(null);

    const [yoloOnline, setYoloOnline] = useState<boolean | null>(null);
    const [yoloModel, setYoloModel] = useState<string>('');
    const [yoloLatencyMs, setYoloLatencyMs] = useState<number | null>(null);
    const [startingYolo, setStartingYolo] = useState(false);
    const [yoloServiceFeedback, setYoloServiceFeedback] = useState<{
        type: 'success' | 'error' | 'info';
        text: string;
    } | null>(null);
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const [savingSlotId, setSavingSlotId] = useState<string | null>(null);
    const [slots, setSlots] = useState<CameraSlotConfig[]>(() => {
        if (cameras && cameras.length > 0) {
            return cameras.map((cam) => ({
                id: `db-cam-${cam.id}`,
                cameraId: cam.id,
                label: cam.name,
                location: cam.location,
                floor: cam.floor,
                picName: cam.pic_name,
                nearestApar: cam.nearest_apar,
                deviceId: cam.device_id ?? '',
                roiZones: cam.roi_zones ?? [],
                activeCommand: 'idle',
                commandSeq: 0,
            }));
        }

        return [
            {
                id: 'cam-1',
                cameraId: null,
                label: t('monitor.defaultCameraLabel'),
                deviceId: '',
                roiZones: [],
                activeCommand: 'idle',
                commandSeq: 0,
            },
        ];
    });
    const [confidenceThreshold, setConfidenceThreshold] = useState(0.5);
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [sirenActive, setSirenActive] = useState(false);
    const [isKioskMode, setIsKioskMode] = useState(false);
    const [clockText, setClockText] = useState(() =>
        new Date().toLocaleTimeString(intlLocale, {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        }),
    );
    const [activeSlotIds, setActiveSlotIds] = useState<Record<string, boolean>>({});
    const [slotHealthMap, setSlotHealthMap] = useState<Record<string, CameraHealthStatus>>({});
    const [activeBanner, setActiveBanner] = useState<string | null>(null);
    const [escalationBanner, setEscalationBanner] = useState<string | null>(null);
    const [pendingAlerts, setPendingAlerts] = useState<FireAlert[]>(pending_alerts);
    const [confirmedSopAlert, setConfirmedSopAlert] = useState<FireAlert | null>(null);
    const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);
    const [submittingReviewId, setSubmittingReviewId] = useState<number | null>(null);
    const [hardwareLogs, setHardwareLogs] = useState<HardwareLogEntry[]>([]);

    useEffect(() => {
        setPendingAlerts(pending_alerts);
    }, [pending_alerts]);

    useEffect(() => {
        const updateClock = () =>
            setClockText(
                new Date().toLocaleTimeString(intlLocale, {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false,
                }),
            );
        updateClock();
        const clockTimer = window.setInterval(updateClock, 1_000);

        const handleFullscreenChange = () => {
            if (!document.fullscreenElement) {
                setIsKioskMode(false);
            }
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);

        return () => {
            window.clearInterval(clockTimer);
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    }, [intlLocale]);

    const addHardwareLog = useCallback(
        (source: string, level: HardwareLogEntry['level'], message: string) => {
            const entry: HardwareLogEntry = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                timestamp: new Date().toLocaleTimeString(intlLocale, {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false,
                }),
                source,
                level,
                message,
            };
            setHardwareLogs((prev) => [entry, ...prev].slice(0, 12));
        },
        [intlLocale],
    );

    const checkYoloHealth = useCallback(async () => {
        const started = performance.now();
        try {
            const res = await fetch('/fire-detections/health', {
                headers: { Accept: 'application/json' },
            });
            const latency = Math.round(performance.now() - started);

            if (!res.ok) {
                setYoloOnline(false);
                setYoloLatencyMs(null);
                return;
            }
            const data = (await res.json()) as HealthResponse;
            setYoloLatencyMs(data.online ? latency : null);

            setYoloOnline((prev) => {
                if (prev !== null && prev !== data.online) {
                    addHardwareLog(
                        'YOLO AI Service',
                        data.online ? 'info' : 'error',
                        data.online
                            ? t('monitor.yoloRecoveredLog', { model: data.model ?? 'YOLOv8', latency })
                            : t('monitor.yoloDisconnectedLog'),
                    );
                }
                return data.online;
            });

            if (data.model) {
                setYoloModel(data.model);
            }
            if (data.online) {
                setYoloServiceFeedback((prev) => (prev?.type === 'success' ? prev : null));
            }

            const escalatedSet = new Set(data.escalated_ids ?? []);
            if (escalatedSet.size > 0) {
                setPendingAlerts((prev) =>
                    prev
                        .map((item) => (escalatedSet.has(item.id) ? { ...item, escalation_level: 1 } : item))
                        .sort((a, b) => (b.escalation_level ?? 0) - (a.escalation_level ?? 0)),
                );
            }

            if ((data.newly_escalated ?? 0) > 0) {
                setEscalationBanner(t('monitor.criticalEscalationBannerNew', { count: data.newly_escalated }));
                addHardwareLog(
                    t('monitor.autoEscalationSource'),
                    'error',
                    t('monitor.criticalEscalationLog', { count: data.newly_escalated }),
                );
                if (soundEnabled) {
                    fireAlarmSiren.start();
                    setSirenActive(true);
                }
            } else if ((data.escalated_count ?? 0) > 0) {
                setEscalationBanner(t('monitor.criticalEscalationBannerActive', { count: data.escalated_count }));
            } else {
                setEscalationBanner(null);
            }
        } catch {
            setYoloOnline(false);
            setYoloLatencyMs(null);
        }
    }, [addHardwareLog, soundEnabled, t]);

    useEffect(() => {
        void checkYoloHealth();
        const timer = window.setInterval(() => {
            void checkYoloHealth();
        }, 10_000);

        return () => {
            window.clearInterval(timer);
            fireAlarmSiren.stop();
        };
    }, [checkYoloHealth]);

    useEffect(() => {
        if (!navigator.mediaDevices?.enumerateDevices) {
            return;
        }
        const refresh = () => {
            void navigator.mediaDevices.enumerateDevices().then((all) => {
                const cams = all.filter((d) => d.kind === 'videoinput');
                setDevices(cams);
                setSlots((prev) =>
                    prev.map((slot, index) =>
                        slot.deviceId || cams.length === 0
                            ? slot
                            : { ...slot, deviceId: cams[index % cams.length].deviceId },
                    ),
                );
            });
        };

        refresh();
        navigator.mediaDevices.addEventListener?.('devicechange', refresh);
        return () => {
            navigator.mediaDevices.removeEventListener?.('devicechange', refresh);
        };
    }, []);

    const handleDevicesRefreshed = useCallback((cams: MediaDeviceInfo[]) => {
        setDevices(cams);
    }, []);

    const handleUpdateSlot = useCallback((id: string, patch: Partial<CameraSlotConfig>) => {
        setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    }, []);

    const handleRemoveSlot = useCallback((id: string) => {
        setSlots((prev) => prev.filter((s) => s.id !== id));
        setActiveSlotIds((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
        });
        setSlotHealthMap((prev) => {
            const next = { ...prev };
            delete next[id];
            return next;
        });
    }, []);

    const handleActiveDetectionChange = useCallback((slotId: string, active: boolean) => {
        setActiveSlotIds((prev) => (prev[slotId] === active ? prev : { ...prev, [slotId]: active }));
    }, []);

    const handleHealthStatusChange = useCallback((slotId: string, status: CameraHealthStatus) => {
        setSlotHealthMap((prev) => (prev[slotId] === status ? prev : { ...prev, [slotId]: status }));
    }, []);

    const handleAddCameraSlot = () => {
        const nextIndex = slots.length + 1;
        const defaultDevice = devices[(nextIndex - 1) % Math.max(1, devices.length)]?.deviceId ?? '';
        setSlots((prev) => [
            ...prev,
            {
                id: `cam-${Date.now()}`,
                cameraId: null,
                label: t('monitor.slotCameraLabel', { index: nextIndex }),
                deviceId: defaultDevice,
                roiZones: [],
                activeCommand: 'idle',
                commandSeq: 0,
            },
        ]);
        addHardwareLog(t('monitor.multiCameraSource'), 'info', t('monitor.slotAddedLog', { index: nextIndex }));
    };

    const handleSaveCameraProfile = async (slot: CameraSlotConfig) => {
        setSavingSlotId(slot.id);
        try {
            const url = slot.cameraId ? `/cameras/${slot.cameraId}` : '/cameras';
            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...getCsrfHeaders(),
                },
                body: JSON.stringify({
                    name: slot.label.trim() || t('monitor.defaultCameraLabel'),
                    location: slot.location ?? null,
                    floor: slot.floor ?? null,
                    pic_name: slot.picName ?? null,
                    nearest_apar: slot.nearestApar ?? null,
                    device_id: slot.deviceId || null,
                    confidence_threshold: confidenceThreshold,
                    roi_zones: JSON.stringify(slot.roiZones ?? []),
                    is_active: true,
                }),
            });

            if (!res.ok) {
                addHardwareLog(slot.label, 'error', t('monitor.profileSaveErrorLog'));
                return;
            }

            const payload = (await res.json()) as { camera?: CameraProfile };
            if (payload.camera) {
                setSlots((prev) =>
                    prev.map((s) =>
                        s.id === slot.id
                            ? {
                                  ...s,
                                  cameraId: payload.camera!.id,
                                  label: payload.camera!.name,
                                  roiZones: payload.camera!.roi_zones ?? s.roiZones,
                              }
                            : s,
                    ),
                );
                addHardwareLog(
                    slot.label,
                    'info',
                    t('monitor.profileSavedLog', { count: slot.roiZones?.length ?? 0, id: payload.camera.id }),
                );
            }
        } catch {
            addHardwareLog(slot.label, 'error', t('monitor.profileSaveNetErrorLog'));
        } finally {
            setSavingSlotId(null);
        }
    };

    const triggerAllCameras = (command: 'start' | 'stop') => {
        if (command === 'start') {
            fireAlarmSiren.prepare();
        }
        setSlots((prev) =>
            prev.map((s) => ({
                ...s,
                activeCommand: command,
                commandSeq: s.commandSeq + 1,
            })),
        );
    };

    const toggleKioskMode = async () => {
        if (!isKioskMode) {
            setIsKioskMode(true);
            try {
                if (kioskContainerRef.current && !document.fullscreenElement) {
                    await kioskContainerRef.current.requestFullscreen();
                }
            } catch {
                // Fullscreen API unavailable or blocked; fixed overlay mode still works
            }
        } else {
            setIsKioskMode(false);
            if (document.fullscreenElement) {
                await document.exitFullscreen().catch(() => {});
            }
        }
    };

    const handleStartYolo = async () => {
        if (startingYolo) {
            return;
        }
        setStartingYolo(true);
        setYoloServiceFeedback({ type: 'info', text: t('monitor.startingYoloInfo') });
        addHardwareLog('YOLO AI Service', 'info', t('monitor.startingYoloInfo'));

        try {
            const res = await fetch('/fire-detections/service', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    ...getCsrfHeaders(),
                },
            });

            if (!res.ok) {
                setYoloServiceFeedback({
                    type: 'error',
                    text: t('monitor.startingYoloHttpError'),
                });
                addHardwareLog('YOLO AI Service', 'error', t('monitor.startingYoloHttpError'));
                return;
            }

            const data = (await res.json()) as StartYoloResponse;

            if (data.online) {
                setYoloOnline(true);
                if (data.model) {
                    setYoloModel(data.model);
                }
                const msg = data.message ? translateServerStatus(t, data.message) : t('monitor.startingYoloSuccess');
                setYoloServiceFeedback({ type: 'success', text: msg });
                addHardwareLog('YOLO AI Service', 'info', msg);
                void checkYoloHealth();
            } else if (data.starting) {
                const msg = data.message ? translateServerStatus(t, data.message) : t('monitor.startingYoloWarming');
                setYoloServiceFeedback({ type: 'info', text: msg });
                addHardwareLog('YOLO AI Service', 'info', msg);
                window.setTimeout(() => void checkYoloHealth(), 2500);
                window.setTimeout(() => void checkYoloHealth(), 5500);
            } else {
                const msg = data.message ? translateServerStatus(t, data.message) : t('monitor.startingYoloFailed');
                setYoloServiceFeedback({ type: 'error', text: msg });
                addHardwareLog('YOLO AI Service', 'error', msg);
            }
        } catch {
            setYoloServiceFeedback({
                type: 'error',
                text: t('monitor.startingYoloNetError'),
            });
            addHardwareLog('YOLO AI Service', 'error', t('monitor.startingYoloNetError'));
        } finally {
            setStartingYolo(false);
        }
    };

    const handleAlertCreated = useCallback(
        (alert: FireAlert, primary: YoloDetection, camLabel: string) => {
            setPendingAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)]);
            setActiveBanner(
                t('monitor.alertCreatedBanner', {
                    label: primary.label.toUpperCase(),
                    confidence: primary.confidence.toFixed(1),
                    camera: camLabel,
                }),
            );
            addHardwareLog(
                camLabel,
                'warning',
                `Alert #${alert.id} (${primary.label.toUpperCase()} ${primary.confidence.toFixed(1)}%).`,
            );

            if (soundEnabled) {
                fireAlarmSiren.start();
                setSirenActive(true);
            }

            if ('Notification' in window && Notification.permission === 'granted') {
                new Notification('FireWatch AI', {
                    body: `${primary.label.toUpperCase()} (${primary.confidence.toFixed(1)}%) - ${camLabel}`,
                });
            }
        },
        [addHardwareLog, soundEnabled, t],
    );

    const handleQuickReview = async (alert: FireAlert, status: 'confirmed_fire' | 'false_alarm') => {
        setSubmittingReviewId(alert.id);
        setReviewFeedback(null);

        try {
            const res = await fetch(`/fire-alerts/${alert.slug}/review`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...getCsrfHeaders(),
                },
                body: JSON.stringify({
                    status,
                    resolution_notes:
                        status === 'confirmed_fire'
                            ? t('monitor.quickReviewConfirmedNote')
                            : t('monitor.quickReviewFalseNote'),
                }),
            });

            if (res.ok) {
                const payload = (await res.json()) as { alert?: FireAlert; message?: string };
                if (status === 'confirmed_fire' && payload.alert) {
                    setConfirmedSopAlert(payload.alert);
                }

                setPendingAlerts((prev) => {
                    const remaining = prev.filter((item) => item.id !== alert.id);
                    if (remaining.length === 0) {
                        fireAlarmSiren.stop();
                        setSirenActive(false);
                        setActiveBanner(null);
                        setEscalationBanner(null);
                    }
                    return remaining;
                });
                setReviewFeedback(
                    payload.message
                        ? translateServerStatus(t, payload.message)
                        : status === 'confirmed_fire'
                          ? t('monitor.quickReviewConfirmedMsg')
                          : t('monitor.quickReviewFalseMsg'),
                );
            }
        } finally {
            setSubmittingReviewId(null);
        }
    };

    const muteSiren = () => {
        fireAlarmSiren.stop();
        setSirenActive(false);
    };

    const hasLiveFire = Object.values(activeSlotIds).some(Boolean);
    const isDangerState = hasLiveFire || pendingAlerts.length > 0 || Boolean(activeBanner || escalationBanner);
    const activeCameraCount = slots.filter((slot) => {
        const status = slotHealthMap[slot.id] ?? 'offline';
        return status === 'online' || status === 'connecting' || status === 'reconnecting';
    }).length;
    const allCamerasOff = activeCameraCount === 0;
    const allCamerasOn = slots.length > 0 && activeCameraCount === slots.length;

    return (
        <AppLayout currentPath="/live-monitor" pendingCount={pendingAlerts.length}>
            <Head title={t('monitor.headTitle')} />

            <div
                ref={kioskContainerRef}
                className={
                    isKioskMode ? 'fixed inset-0 z-50 flex flex-col overflow-y-auto bg-zinc-950 p-6 text-white' : ''
                }
            >
                {isKioskMode ? (
                    <div
                        className={`mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl px-6 py-4 shadow-lg ${
                            isDangerState ? 'animate-pulse bg-red-600 text-white' : 'bg-emerald-600 text-white'
                        }`}
                    >
                        <div className="flex items-center gap-4">
                            <span className="inline-flex h-5 w-5 rounded-full bg-white/90" />
                            <div>
                                <p className="text-2xl font-extrabold tracking-wide uppercase">
                                    {isDangerState ? t('monitor.dangerBanner') : t('monitor.safeBanner')}
                                </p>
                                <p className="text-sm text-white/90">
                                    {pendingAlerts.length > 0
                                        ? t('monitor.kioskPendingCount', { count: pendingAlerts.length })
                                        : t('monitor.kioskConnectedSummary', {
                                              count: slots.length,
                                              status: yoloOnline ? 'Online' : 'Offline',
                                          })}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <span className="rounded-lg bg-black/30 px-4 py-2 font-mono text-xl font-bold">
                                {clockText} WIB
                            </span>
                            {sirenActive && (
                                <button
                                    type="button"
                                    onClick={muteSiren}
                                    className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
                                >
                                    {t('monitor.muteSiren')}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => void toggleKioskMode()}
                                className="rounded-lg border border-white/60 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
                            >
                                {t('monitor.exitKiosk')}
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Header Utama & Status Engine AI */}
                        <div className="mb-4 flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
                            <PageHeader title={t('monitor.title')} subtitle={t('monitor.subtitle')} className="mb-0" />

                            <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                                <div
                                    className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium ${
                                        yoloOnline
                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                                            : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-300'
                                    }`}
                                >
                                    <span
                                        className={`h-2 w-2 shrink-0 rounded-full ${
                                            yoloOnline ? 'bg-emerald-500' : 'animate-ping bg-red-500'
                                        }`}
                                    />
                                    <span className="whitespace-nowrap">
                                        {yoloOnline === null
                                            ? t('monitor.checkingYolo')
                                            : yoloOnline
                                              ? `${t('monitor.yoloOnline')} (${yoloModel || 'YOLOv8'}${yoloLatencyMs !== null ? ` • ${yoloLatencyMs}ms` : ''})`
                                              : t('monitor.yoloOffline')}
                                    </span>
                                </div>

                                {(yoloOnline === false || startingYolo) && (
                                    <button
                                        type="button"
                                        disabled={startingYolo}
                                        onClick={() => void handleStartYolo()}
                                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70"
                                    >
                                        <span
                                            className={`h-2 w-2 rounded-full bg-white ${startingYolo ? 'animate-ping' : ''}`}
                                        />
                                        <span>{startingYolo ? t('monitor.startingYolo') : t('monitor.startYolo')}</span>
                                    </button>
                                )}

                                <Link
                                    href="/camera-profiles"
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
                                        aria-hidden="true"
                                    >
                                        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                                        <circle cx="12" cy="12" r="3" />
                                    </svg>
                                    <span>{t('monitor.cameraProfiles')}</span>
                                </Link>

                                <button
                                    type="button"
                                    onClick={() => void toggleKioskMode()}
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium whitespace-nowrap text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
                                        aria-hidden="true"
                                    >
                                        <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                                    </svg>
                                    <span>{t('monitor.kioskMode')}</span>
                                </button>
                            </div>
                        </div>

                        {/* Bar Kontrol Kamera Terpadu */}
                        <div className="mb-5 flex flex-col gap-3 rounded-xl bg-white px-4 py-3 shadow-xs ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-[#A1A09A]">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {t('monitor.cameraControl')}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                                <span>
                                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                                        {slots.length}
                                    </strong>{' '}
                                    {t('monitor.activeSlots')}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                                <span>
                                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                                        {devices.length}
                                    </strong>{' '}
                                    {t('monitor.detectedDevicesInline')}
                                </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:gap-2">
                                <button
                                    type="button"
                                    onClick={handleAddCameraSlot}
                                    className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium whitespace-nowrap text-slate-700 transition hover:bg-slate-100 sm:px-3 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-hidden="true"
                                    >
                                        <line x1="12" y1="5" x2="12" y2="19" />
                                        <line x1="5" y1="12" x2="19" y2="12" />
                                    </svg>
                                    <span className="truncate">{t('monitor.addCamera')}</span>
                                </button>

                                <button
                                    type="button"
                                    disabled={allCamerasOn}
                                    onClick={() => triggerAllCameras('start')}
                                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition sm:px-3.5 ${
                                        allCamerasOn
                                            ? 'cursor-not-allowed bg-emerald-600/90 text-white opacity-90'
                                            : 'cursor-pointer bg-slate-900 text-white shadow-xs hover:bg-slate-800 dark:bg-[#eeeeec] dark:text-[#1C1C1A] dark:hover:bg-white'
                                    }`}
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                        className="h-3 w-3 shrink-0"
                                        aria-hidden="true"
                                    >
                                        <polygon points="5 3 19 12 5 21 5 3" />
                                    </svg>
                                    <span className="truncate">
                                        {allCamerasOn ? t('monitor.allCamerasOn') : t('monitor.activateAll')}
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    disabled={allCamerasOff}
                                    onClick={() => triggerAllCameras('stop')}
                                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition sm:px-3 ${
                                        allCamerasOff
                                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-[#0f1115] dark:text-slate-500'
                                            : 'cursor-pointer border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100/80 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60'
                                    }`}
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="currentColor"
                                        className="h-3 w-3 shrink-0"
                                        aria-hidden="true"
                                    >
                                        <rect x="5" y="5" width="14" height="14" rx="2" />
                                    </svg>
                                    <span className="truncate">
                                        {allCamerasOff ? t('monitor.allCamerasOff') : t('monitor.deactivateAll')}
                                    </span>
                                </button>
                            </div>
                        </div>

                        {yoloServiceFeedback && (
                            <div
                                className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium ${
                                    yoloServiceFeedback.type === 'success'
                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                                        : yoloServiceFeedback.type === 'error'
                                          ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
                                          : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                                }`}
                            >
                                <span>{yoloServiceFeedback.text}</span>
                                <button
                                    type="button"
                                    onClick={() => setYoloServiceFeedback(null)}
                                    className="rounded px-2 py-0.5 text-[11px] hover:bg-black/5 dark:hover:bg-white/10"
                                >
                                    {t('monitor.closeBtn')}
                                </button>
                            </div>
                        )}

                        {escalationBanner && (
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-amber-300 bg-red-700 px-4 py-3 text-white shadow-md">
                                <div className="flex items-center gap-3">
                                    <span className="inline-flex h-3 w-3 animate-ping rounded-full bg-amber-300" />
                                    <span className="text-sm font-semibold">{escalationBanner}</span>
                                </div>
                                {sirenActive && (
                                    <button
                                        type="button"
                                        onClick={muteSiren}
                                        className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                    >
                                        {t('monitor.muteSiren')}
                                    </button>
                                )}
                            </div>
                        )}

                        {activeBanner && (
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-red-400 bg-red-600 px-4 py-3 text-white shadow-sm">
                                <div className="flex items-center gap-3">
                                    <span className="inline-flex h-3 w-3 animate-ping rounded-full bg-white" />
                                    <span className="text-sm font-medium">{activeBanner}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    {sirenActive && (
                                        <button
                                            type="button"
                                            onClick={muteSiren}
                                            className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                        >
                                            {t('monitor.muteSiren')}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setActiveBanner(null)}
                                        className="rounded-md border border-white/50 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
                                    >
                                        {t('monitor.closeBanner')}
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}

                <div className={`grid gap-6 ${isKioskMode ? 'grid-cols-1' : 'lg:grid-cols-3'}`}>
                    <div className={`flex flex-col gap-5 ${isKioskMode ? '' : 'lg:col-span-2'}`}>
                        <div className={`grid gap-4 ${slots.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1'}`}>
                            {slots.map((slot) => (
                                <CameraFeedCard
                                    key={slot.id}
                                    slot={slot}
                                    devices={devices}
                                    confidenceThreshold={confidenceThreshold}
                                    canRemove={slots.length > 1}
                                    kioskMode={isKioskMode}
                                    savingProfile={savingSlotId === slot.id}
                                    onUpdateSlot={handleUpdateSlot}
                                    onSaveProfile={(s) => void handleSaveCameraProfile(s)}
                                    onRemove={handleRemoveSlot}
                                    onDevicesRefreshed={handleDevicesRefreshed}
                                    onYoloStatus={setYoloOnline}
                                    onAlertCreated={handleAlertCreated}
                                    onHardwareLog={addHardwareLog}
                                    onActiveDetectionChange={handleActiveDetectionChange}
                                    onHealthStatusChange={handleHealthStatusChange}
                                />
                            ))}
                        </div>

                        {!isKioskMode && (
                            <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-stretch">
                                    <div className="flex flex-col justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 p-3.5 md:col-span-7 dark:border-slate-800 dark:bg-[#0f1115]">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <label
                                                htmlFor="confidence"
                                                className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                                            >
                                                {t('monitor.confidenceTitle')}
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <span className="inline-flex h-6 items-center rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-300">
                                                    {confidenceThreshold < 0.45
                                                        ? t('monitor.modeSensitive')
                                                        : confidenceThreshold <= 0.65
                                                          ? t('monitor.modeBalanced')
                                                          : t('monitor.modeStrict')}
                                                </span>
                                                <span className="inline-flex h-6 items-center rounded-md border border-red-200 bg-red-50 px-2 font-mono text-xs font-semibold text-red-700 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300">
                                                    {Math.round(confidenceThreshold * 100)}%
                                                </span>
                                            </div>
                                        </div>

                                        <div className="my-3">
                                            <input
                                                id="confidence"
                                                type="range"
                                                min={0.25}
                                                max={0.85}
                                                step={0.05}
                                                value={confidenceThreshold}
                                                onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                                                className="h-2 w-full cursor-pointer accent-[#dc2626]"
                                            />
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 text-xs">
                                            <button
                                                type="button"
                                                onClick={() => setConfidenceThreshold(0.35)}
                                                className={`h-7 cursor-pointer rounded-md border px-2 font-medium transition ${
                                                    confidenceThreshold === 0.35
                                                        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161615] dark:text-[#A1A09A]'
                                                }`}
                                            >
                                                {t('monitor.preset35')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfidenceThreshold(0.5)}
                                                className={`h-7 cursor-pointer rounded-md border px-2 font-medium transition ${
                                                    confidenceThreshold === 0.5
                                                        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161615] dark:text-[#A1A09A]'
                                                }`}
                                            >
                                                {t('monitor.preset50')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfidenceThreshold(0.75)}
                                                className={`h-7 cursor-pointer rounded-md border px-2 font-medium transition ${
                                                    confidenceThreshold === 0.75
                                                        ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161615] dark:text-[#A1A09A]'
                                                }`}
                                            >
                                                {t('monitor.preset75')}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-col justify-between gap-2.5 md:col-span-5">
                                        <label className="flex h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 text-xs transition hover:bg-slate-100/70 dark:border-slate-800 dark:bg-[#0f1115] dark:hover:bg-slate-800/50">
                                            <span className="font-medium text-slate-700 dark:text-slate-200">
                                                {t('monitor.autoSiren')}
                                            </span>
                                            <input
                                                type="checkbox"
                                                checked={soundEnabled}
                                                onChange={(e) => {
                                                    setSoundEnabled(e.target.checked);
                                                    if (!e.target.checked) {
                                                        muteSiren();
                                                    }
                                                }}
                                                className="h-4 w-4 cursor-pointer rounded accent-[#dc2626]"
                                            />
                                        </label>

                                        <div className="flex h-11 items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 text-xs dark:border-slate-800 dark:bg-[#0f1115]">
                                            <span className="text-slate-500 dark:text-[#A1A09A]">
                                                {t('monitor.detectedDevices')}
                                            </span>
                                            <span className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 font-semibold text-slate-800 dark:border-slate-700 dark:bg-[#161615] dark:text-slate-200">
                                                {devices.length} {t('monitor.cameraUnit')}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {!isKioskMode && (
                            <ImageDetectionTester
                                slots={slots}
                                confidenceThreshold={confidenceThreshold}
                                onYoloStatus={setYoloOnline}
                                onAlertCreated={handleAlertCreated}
                                onHardwareLog={addHardwareLog}
                            />
                        )}

                        {!isKioskMode && (
                            <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                                <div className="mb-2 flex items-center justify-between">
                                    <h2 className="text-sm font-semibold">{t('monitor.hardwareLogTitle')}</h2>
                                    <span className="text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                        {t('monitor.activeCameraSlotsCount', { count: slots.length })}
                                    </span>
                                </div>
                                {hardwareLogs.length === 0 ? (
                                    <p className="text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                        {t('monitor.hardwareLogEmpty')}
                                    </p>
                                ) : (
                                    <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto text-xs">
                                        {hardwareLogs.map((log) => (
                                            <li
                                                key={log.id}
                                                className="flex items-start justify-between gap-2 rounded bg-zinc-50 px-2.5 py-1.5 dark:bg-[#0a0a0a]"
                                            >
                                                <span>
                                                    <span className="font-mono text-[11px] text-[#706f6c] dark:text-[#A1A09A]">
                                                        [{log.timestamp}]
                                                    </span>{' '}
                                                    <strong
                                                        className={
                                                            log.level === 'error'
                                                                ? 'text-red-600 dark:text-red-400'
                                                                : log.level === 'warning'
                                                                  ? 'text-amber-600 dark:text-amber-400'
                                                                  : 'text-emerald-700 dark:text-emerald-400'
                                                        }
                                                    >
                                                        {log.source}:
                                                    </strong>{' '}
                                                    {log.message}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}
                    </div>

                    {!isKioskMode && (
                        <div className="flex flex-col gap-4">
                            {confirmedSopAlert && (
                                <div className="flex flex-col gap-2">
                                    <SopChecklistPanel
                                        alert={confirmedSopAlert}
                                        compact
                                        onUpdated={(updated) => setConfirmedSopAlert(updated)}
                                        onResolve={() => {
                                            setConfirmedSopAlert(null);
                                            setReviewFeedback(t('monitor.quickReviewResolvedFeedback'));
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setConfirmedSopAlert(null)}
                                        className="self-end text-xs text-[#706f6c] underline underline-offset-4 dark:text-[#A1A09A]"
                                    >
                                        {t('monitor.closeSopPanel')}
                                    </button>
                                </div>
                            )}

                            <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
                                <div className="mb-3 flex items-center justify-between">
                                    <h2 className="text-base font-semibold">{t('monitor.pendingQueueTitle')}</h2>
                                    <Link
                                        href="/fire-alerts"
                                        className="text-xs font-medium underline underline-offset-4"
                                    >
                                        {t('monitor.allAlertsLink')}
                                    </Link>
                                </div>

                                {reviewFeedback && (
                                    <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                                        {reviewFeedback}
                                    </div>
                                )}

                                {pendingAlerts.length === 0 ? (
                                    <p className="py-8 text-center text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                        {t('monitor.pendingQueueEmpty')}
                                    </p>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        {pendingAlerts.map((alert) => {
                                            const isEscalated = (alert.escalation_level ?? 0) > 0;
                                            return (
                                                <div
                                                    key={alert.id}
                                                    className={`rounded-md border p-3 ${
                                                        isEscalated
                                                            ? 'border-red-500 bg-red-50/60 dark:border-red-700 dark:bg-red-950/30'
                                                            : 'border-[#e3e3e0] dark:border-[#3E3E3A]'
                                                    }`}
                                                >
                                                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                        <span className="text-xs font-semibold uppercase text-red-600 dark:text-red-400">
                                                            {alert.detected_label} ({alert.confidence.toFixed(1)}%)
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            {isEscalated && (
                                                                <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                                                    {t('monitor.criticalEscalation')}
                                                                </span>
                                                            )}
                                                            <StatusBadge status={alert.status} />
                                                        </div>
                                                    </div>

                                                    <Link href={`/fire-alerts/${alert.slug}`} className="block">
                                                        <img
                                                            src={`/fire-alerts/${alert.slug}/snapshot`}
                                                            alt={`Snapshot ${alert.slug}`}
                                                            className="mb-2 h-32 w-full rounded object-cover"
                                                        />
                                                    </Link>

                                                    <p className="mb-2 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                                        {alert.camera_label} &bull;{' '}
                                                        {new Date(alert.detected_at).toLocaleString(intlLocale)}
                                                    </p>

                                                    <div className="grid grid-cols-2 gap-2">
                                                        <button
                                                            type="button"
                                                            disabled={submittingReviewId === alert.id}
                                                            onClick={() =>
                                                                void handleQuickReview(alert, 'confirmed_fire')
                                                            }
                                                            className="rounded bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                                                        >
                                                            {t('monitor.confirmFireBtn')}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={submittingReviewId === alert.id}
                                                            onClick={() => void handleQuickReview(alert, 'false_alarm')}
                                                            className="rounded border border-[#19140035] px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-[#3E3E3A] dark:hover:bg-zinc-800"
                                                        >
                                                            {t('monitor.falseAlarmBtn')}
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </AppLayout>
    );
}
