import type { TFunction } from 'i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getCsrfHeaders } from '../lib/csrf';
import { drawDetectionBoxes, drawEvidenceWatermark, drawRoiZones } from '../lib/detectionCanvas';
import { filterDetectionsByRoi } from '../lib/roiFilter';
import type {
    CameraHealthStatus,
    DetectedFrame,
    FireAlert,
    HardwareLogEntry,
    RoiZone,
    YoloDetection,
} from '../types/fire';

export interface CameraSlotConfig {
    id: string;
    cameraId?: number | null;
    label: string;
    location?: string | null;
    floor?: string | null;
    picName?: string | null;
    nearestApar?: string | null;
    deviceId: string;
    roiZones?: RoiZone[];
    activeCommand: 'idle' | 'start' | 'stop';
    commandSeq: number;
}

interface DetectResponse {
    online: boolean;
    width?: number;
    height?: number;
    detections?: YoloDetection[];
}

interface CameraFeedCardProps {
    slot: CameraSlotConfig;
    devices: MediaDeviceInfo[];
    confidenceThreshold: number;
    canRemove: boolean;
    kioskMode?: boolean;
    savingProfile?: boolean;
    onUpdateSlot: (id: string, patch: Partial<CameraSlotConfig>) => void;
    onSaveProfile?: (slot: CameraSlotConfig) => void;
    onRemove: (id: string) => void;
    onDevicesRefreshed: (cams: MediaDeviceInfo[]) => void;
    onYoloStatus: (online: boolean) => void;
    onAlertCreated: (alert: FireAlert, primary: YoloDetection, cameraLabel: string) => void;
    onHardwareLog: (source: string, level: HardwareLogEntry['level'], message: string) => void;
    onActiveDetectionChange?: (slotId: string, active: boolean) => void;
    onHealthStatusChange?: (slotId: string, status: CameraHealthStatus) => void;
}

const REQUIRED_CONSECUTIVE_FRAMES = 3;
const ALERT_COOLDOWN_MS = 20_000;
const MAX_RECONNECT_ATTEMPTS = 5;

function describeCameraError(err: unknown, t: TFunction): { message: string; fatalPermission: boolean } {
    if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'SecurityError') {
            return {
                message: t('monitor.card.errPermissionDenied'),
                fatalPermission: true,
            };
        }
        if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
            return {
                message: t('monitor.card.errDeviceInUse'),
                fatalPermission: false,
            };
        }
        if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            return {
                message: t('monitor.card.errDeviceNotFound'),
                fatalPermission: false,
            };
        }
        if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
            return {
                message: t('monitor.card.errConstraintMismatch'),
                fatalPermission: false,
            };
        }
        return { message: err.message || err.name, fatalPermission: false };
    }

    return {
        message: err instanceof Error ? err.message : t('monitor.card.errGenericCamera'),
        fatalPermission: false,
    };
}

async function acquireCameraStream(
    preferredDeviceId: string,
    qualityPreset: '1080p' | '720p',
): Promise<{ stream: MediaStream; usedFallback: boolean }> {
    const targetConstraints: MediaTrackConstraints =
        qualityPreset === '720p'
            ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
            : { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };

    if (preferredDeviceId) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { ...targetConstraints, deviceId: { exact: preferredDeviceId } },
                audio: false,
            });
            return { stream, usedFallback: false };
        } catch (err) {
            const isConstraintOrMissing =
                err instanceof DOMException &&
                (err.name === 'OverconstrainedError' ||
                    err.name === 'ConstraintNotSatisfiedError' ||
                    err.name === 'NotFoundError');
            if (!isConstraintOrMissing) {
                throw err;
            }
        }
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: targetConstraints,
            audio: false,
        });
        return { stream, usedFallback: Boolean(preferredDeviceId) };
    } catch (err) {
        const isConstraintError =
            err instanceof DOMException &&
            (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError');
        if (!isConstraintError) {
            throw err;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        return { stream, usedFallback: true };
    }
}

export function CameraFeedCard({
    slot,
    devices,
    confidenceThreshold,
    canRemove,
    kioskMode = false,
    savingProfile = false,
    onUpdateSlot,
    onSaveProfile,
    onRemove,
    onDevicesRefreshed,
    onYoloStatus,
    onAlertCreated,
    onHardwareLog,
    onActiveDetectionChange,
    onHealthStatusChange,
}: CameraFeedCardProps) {
    const { t } = useTranslation();
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const detectCanvasRef = useRef<HTMLCanvasElement | null>(null);

    const streamRef = useRef<MediaStream | null>(null);

    const desiredActiveRef = useRef(false);
    const connectSeqRef = useRef(0);
    const lastExecutedCommandSeqRef = useRef(0);
    const reconnectTimerRef = useRef<number | null>(null);
    const reconnectAttemptRef = useRef(0);
    const inFlightRef = useRef(false);
    const consecutiveHitsRef = useRef(0);
    const detectedFramesRef = useRef<DetectedFrame[]>([]);
    const lastAlertAtRef = useRef(0);
    const hadDetectionsRef = useRef(false);

    const [healthStatus, setHealthStatus] = useState<CameraHealthStatus>('offline');
    const [reconnectAttempt, setReconnectAttempt] = useState(0);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [resolution, setResolution] = useState<{ width: number; height: number } | null>(null);
    const [qualityPreset, setQualityPreset] = useState<'1080p' | '720p'>('720p');
    const [detections, setDetections] = useState<YoloDetection[]>([]);
    const [consecutiveHits, setConsecutiveHits] = useState(0);
    const [roiEditorOpen, setRoiEditorOpen] = useState(false);
    const [roiDrawMode, setRoiDrawMode] = useState<'exclude' | 'include'>('exclude');
    const [roiLabelDraft, setRoiLabelDraft] = useState('');
    const [dragRect, setDragRect] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(
        null,
    );
    const stageContainerRef = useRef<HTMLDivElement | null>(null);

    const clearReconnectTimer = useCallback(() => {
        if (reconnectTimerRef.current !== null) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }
    }, []);

    const releaseStream = useCallback(() => {
        if (streamRef.current) {
            for (const track of streamRef.current.getTracks()) {
                track.onended = null;
                track.stop();
            }
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        const overlay = overlayCanvasRef.current;
        if (overlay) {
            const ctx = overlay.getContext('2d');
            ctx?.clearRect(0, 0, overlay.width, overlay.height);
        }
        consecutiveHitsRef.current = 0;
        detectedFramesRef.current = [];
        setConsecutiveHits(0);
        setDetections([]);
        onActiveDetectionChange?.(slot.id, false);
        setResolution(null);
    }, [onActiveDetectionChange, slot.id]);

    const stopCamera = useCallback(
        (logReason?: string) => {
            desiredActiveRef.current = false;
            connectSeqRef.current += 1;
            clearReconnectTimer();
            reconnectAttemptRef.current = 0;
            setReconnectAttempt(0);
            releaseStream();
            setHealthStatus('offline');
            setErrorMessage(null);
            if (logReason) {
                onHardwareLog(slot.label, 'info', logReason);
            }
        },
        [clearReconnectTimer, onHardwareLog, releaseStream, slot.label],
    );

    const startCameraRef = useRef<(isReconnect?: boolean) => Promise<void>>(async () => {});

    const scheduleReconnect = useCallback(
        (reason: string) => {
            if (!desiredActiveRef.current) {
                return;
            }
            clearReconnectTimer();
            reconnectAttemptRef.current += 1;
            const attempt = reconnectAttemptRef.current;
            setReconnectAttempt(attempt);
            setErrorMessage(reason);

            if (attempt > MAX_RECONNECT_ATTEMPTS) {
                desiredActiveRef.current = false;
                setHealthStatus('error');
                onHardwareLog(
                    slot.label,
                    'error',
                    t('monitor.card.reconnectMaxFailed', { max: MAX_RECONNECT_ATTEMPTS, reason }),
                );
                return;
            }

            setHealthStatus('reconnecting');
            const delayMs = Math.min(10_000, 3_000 + (attempt - 1) * 2_000);
            onHardwareLog(
                slot.label,
                'warning',
                t('monitor.card.reconnectRetrying', {
                    reason,
                    attempt,
                    max: MAX_RECONNECT_ATTEMPTS,
                    seconds: delayMs / 1000,
                }),
            );

            reconnectTimerRef.current = window.setTimeout(() => {
                if (desiredActiveRef.current) {
                    void startCameraRef.current(true);
                }
            }, delayMs);
        },
        [clearReconnectTimer, onHardwareLog, slot.label, t],
    );

    const startCamera = useCallback(
        async (isReconnect = false) => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setHealthStatus('error');
                setErrorMessage(t('monitor.card.errGetUserMediaUnsupported'));
                onHardwareLog(slot.label, 'error', t('monitor.card.logGetUserMediaUnsupported'));
                return;
            }

            const seq = ++connectSeqRef.current;
            desiredActiveRef.current = true;
            clearReconnectTimer();
            setErrorMessage(null);
            if (!isReconnect) {
                setHealthStatus('connecting');
                reconnectAttemptRef.current = 0;
                setReconnectAttempt(0);
            }

            releaseStream();

            try {
                const { stream, usedFallback } = await acquireCameraStream(slot.deviceId, qualityPreset);

                if (!desiredActiveRef.current || connectSeqRef.current !== seq) {
                    for (const t of stream.getTracks()) {
                        t.stop();
                    }
                    return;
                }

                streamRef.current = stream;

                for (const track of stream.getVideoTracks()) {
                    track.onended = () => {
                        if (desiredActiveRef.current && connectSeqRef.current === seq) {
                            releaseStream();
                            scheduleReconnect('Koneksi webcam terputus secara tiba-tiba');
                        }
                    };
                }

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    await videoRef.current.play();
                    if (!desiredActiveRef.current || connectSeqRef.current !== seq) {
                        releaseStream();
                        return;
                    }
                    if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
                        setResolution({
                            width: videoRef.current.videoWidth,
                            height: videoRef.current.videoHeight,
                        });
                    }
                }

                const all = await navigator.mediaDevices.enumerateDevices();
                const videoInputs = all.filter((d) => d.kind === 'videoinput');
                onDevicesRefreshed(videoInputs);

                const activeTrackDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId;
                if (usedFallback && activeTrackDeviceId && activeTrackDeviceId !== slot.deviceId) {
                    onUpdateSlot(slot.id, { deviceId: activeTrackDeviceId });
                    onHardwareLog(slot.label, 'info', t('monitor.card.logDeviceFallback'));
                }

                if ('Notification' in window && Notification.permission === 'default') {
                    void Notification.requestPermission();
                }

                const wasReconnecting = isReconnect && reconnectAttemptRef.current > 0;
                reconnectAttemptRef.current = 0;
                setReconnectAttempt(0);
                setHealthStatus('online');
                onHardwareLog(
                    slot.label,
                    'info',
                    wasReconnecting ? t('monitor.card.logReconnected') : t('monitor.card.logStreamActive'),
                );
            } catch (err) {
                if (!desiredActiveRef.current || connectSeqRef.current !== seq) {
                    return;
                }

                const { message, fatalPermission } = describeCameraError(err, t);

                if (fatalPermission) {
                    desiredActiveRef.current = false;
                    setHealthStatus('error');
                    setErrorMessage(message);
                    onHardwareLog(slot.label, 'error', message);
                    return;
                }

                scheduleReconnect(message);
            }
        },
        [
            clearReconnectTimer,
            onDevicesRefreshed,
            onHardwareLog,
            onUpdateSlot,
            qualityPreset,
            releaseStream,
            scheduleReconnect,
            slot.deviceId,
            slot.id,
            slot.label,
            t,
        ],
    );

    useEffect(() => {
        startCameraRef.current = startCamera;
    }, [startCamera]);

    useEffect(() => {
        if (slot.commandSeq === 0 || slot.commandSeq === lastExecutedCommandSeqRef.current) {
            return;
        }
        lastExecutedCommandSeqRef.current = slot.commandSeq;
        if (slot.activeCommand === 'start') {
            void startCamera(false);
        } else if (slot.activeCommand === 'stop') {
            stopCamera(t('monitor.card.logStreamStopped'));
        }
    }, [slot.activeCommand, slot.commandSeq, startCamera, stopCamera, t]);

    const drawOverlay = useCallback(
        (items: YoloDetection[], frameWidth: number, frameHeight: number) => {
            const canvas = overlayCanvasRef.current;
            if (!canvas) {
                return;
            }
            if (canvas.width !== frameWidth || canvas.height !== frameHeight) {
                canvas.width = frameWidth;
                canvas.height = frameHeight;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return;
            }
            ctx.clearRect(0, 0, frameWidth, frameHeight);
            drawRoiZones(ctx, slot.roiZones ?? [], frameWidth, frameHeight);
            drawDetectionBoxes(ctx, items, frameWidth, frameHeight);
        },
        [slot.roiZones],
    );

    useEffect(() => {
        const w = resolution?.width ?? 640;
        const h = resolution?.height ?? 360;
        drawOverlay(detections, w, h);
    }, [detections, drawOverlay, resolution]);

    const submitAlert = useCallback(
        async (
            blob: Blob,
            primary: YoloDetection,
            frames: DetectedFrame[],
        ): Promise<{ ok: boolean; status?: number }> => {
            const formData = new FormData();
            formData.append('snapshot', blob, `fire-snapshot-${Date.now()}.jpg`);
            formData.append('camera_label', slot.label);
            formData.append('detected_label', primary.label === 'smoke' ? 'smoke' : 'fire');
            formData.append('confidence', primary.confidence.toFixed(2));
            formData.append('bbox_x', primary.bbox.x.toFixed(1));
            formData.append('bbox_y', primary.bbox.y.toFixed(1));
            formData.append('bbox_width', primary.bbox.width.toFixed(1));
            formData.append('bbox_height', primary.bbox.height.toFixed(1));
            if (frames.length > 0) {
                formData.append('detected_frames', JSON.stringify(frames));
            }

            const res = await fetch('/fire-alerts', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    ...getCsrfHeaders(),
                },
                body: formData,
            });

            if (res.ok) {
                const payload = (await res.json()) as { alert?: FireAlert };
                if (payload.alert) {
                    onAlertCreated(payload.alert, primary, slot.label);
                }
                return { ok: true, status: res.status };
            }

            return { ok: false, status: res.status };
        },
        [onAlertCreated, slot.label],
    );

    const analyzeBlob = useCallback(
        async (
            detectBlob: Blob,
            fullWidth: number,
            fullHeight: number,
            immediateAlert = false,
            getFullSnapshot?: (items: YoloDetection[]) => Promise<Blob>,
        ): Promise<{
            ok: boolean;
            online: boolean;
            rawCount: number;
            filteredCount: number;
            primary?: YoloDetection;
            alertSaved?: boolean;
            alertStatus?: number;
            httpStatus?: number;
        }> => {
            const formData = new FormData();
            formData.append('frame', detectBlob, 'frame.jpg');
            formData.append('confidence', confidenceThreshold.toString());

            const res = await fetch('/fire-detections', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    ...getCsrfHeaders(),
                },
                body: formData,
            });

            if (!res.ok) {
                return { ok: false, online: false, rawCount: 0, filteredCount: 0, httpStatus: res.status };
            }

            const data = (await res.json()) as DetectResponse;
            onYoloStatus(data.online);

            if (!data.online) {
                setDetections([]);
                drawOverlay([], fullWidth, fullHeight);
                onActiveDetectionChange?.(slot.id, false);
                return { ok: true, online: false, rawCount: 0, filteredCount: 0 };
            }

            const srcWidth = data.width ?? fullWidth;
            const srcHeight = data.height ?? fullHeight;
            const scaleX = srcWidth > 0 ? fullWidth / srcWidth : 1;
            const scaleY = srcHeight > 0 ? fullHeight / srcHeight : 1;

            const rawItems = (data.detections ?? []).map((det) => ({
                ...det,
                bbox: {
                    x: det.bbox.x * scaleX,
                    y: det.bbox.y * scaleY,
                    width: det.bbox.width * scaleX,
                    height: det.bbox.height * scaleY,
                },
            }));

            const items = filterDetectionsByRoi(rawItems, slot.roiZones ?? [], fullWidth, fullHeight);

            const hasItems = items.length > 0;
            if (hasItems || hadDetectionsRef.current) {
                hadDetectionsRef.current = hasItems;
                setDetections((prev) => (!hasItems && prev.length === 0 ? prev : items));
                drawOverlay(items, fullWidth, fullHeight);
            }

            const fireOrSmoke = items.find((d) => d.label === 'fire') ?? items[0];
            onActiveDetectionChange?.(slot.id, Boolean(fireOrSmoke));

            let alertSaved: boolean | undefined;
            let alertStatus: number | undefined;

            if (fireOrSmoke) {
                consecutiveHitsRef.current += 1;
                setConsecutiveHits(consecutiveHitsRef.current);

                detectedFramesRef.current.push({
                    frame: detectedFramesRef.current.length + 1,
                    detections: items.map((det) => ({
                        label: det.label,
                        confidence: det.confidence,
                        bbox: det.bbox,
                    })),
                });

                const now = Date.now();
                const shouldTrigger =
                    immediateAlert ||
                    (consecutiveHitsRef.current >= REQUIRED_CONSECUTIVE_FRAMES &&
                        now - lastAlertAtRef.current >= ALERT_COOLDOWN_MS);

                if (shouldTrigger) {
                    lastAlertAtRef.current = now;
                    const framesToSave = [...detectedFramesRef.current];
                    detectedFramesRef.current = [];
                    consecutiveHitsRef.current = 0;
                    setConsecutiveHits(0);

                    const snapshotBlob = getFullSnapshot ? await getFullSnapshot(items) : detectBlob;

                    const alertResult = await submitAlert(snapshotBlob, fireOrSmoke, framesToSave);
                    alertSaved = alertResult.ok;
                    alertStatus = alertResult.status;
                }
            } else {
                consecutiveHitsRef.current = 0;
                detectedFramesRef.current = [];
                setConsecutiveHits((prev) => (prev === 0 ? prev : 0));
            }

            return {
                ok: true,
                online: true,
                rawCount: rawItems.length,
                filteredCount: items.length,
                primary: fireOrSmoke,
                alertSaved,
                alertStatus,
            };
        },
        [confidenceThreshold, drawOverlay, onActiveDetectionChange, onYoloStatus, slot.id, submitAlert],
    );

    useEffect(() => {
        if (healthStatus !== 'online') {
            return;
        }

        const interval = window.setInterval(() => {
            if (inFlightRef.current) {
                return;
            }

            const stream = streamRef.current;
            const liveTrack = stream?.getVideoTracks()[0];
            if (!liveTrack || liveTrack.readyState !== 'live') {
                if (desiredActiveRef.current) {
                    releaseStream();
                    scheduleReconnect(t('monitor.card.streamUnresponsive'));
                }
                return;
            }

            const video = videoRef.current;
            const detectCanvas = detectCanvasRef.current;
            const captureCanvas = captureCanvasRef.current;
            if (!video || !detectCanvas || !captureCanvas || video.readyState < 2 || video.videoWidth === 0) {
                return;
            }

            const fullWidth = video.videoWidth;
            const fullHeight = video.videoHeight;

            setResolution((prev) =>
                prev && prev.width === fullWidth && prev.height === fullHeight
                    ? prev
                    : { width: fullWidth, height: fullHeight },
            );

            inFlightRef.current = true;
            const targetWidth = Math.min(512, fullWidth);
            const targetHeight = Math.round((fullHeight / fullWidth) * targetWidth);
            if (detectCanvas.width !== targetWidth || detectCanvas.height !== targetHeight) {
                detectCanvas.width = targetWidth;
                detectCanvas.height = targetHeight;
            }

            const detectCtx = detectCanvas.getContext('2d');
            if (!detectCtx) {
                inFlightRef.current = false;
                return;
            }

            detectCtx.drawImage(video, 0, 0, targetWidth, targetHeight);

            const captureFullSnapshot = (items: YoloDetection[]) =>
                new Promise<Blob>((resolve, reject) => {
                    captureCanvas.width = fullWidth;
                    captureCanvas.height = fullHeight;
                    const captureCtx = captureCanvas.getContext('2d');
                    if (!captureCtx) {
                        reject(new Error('Canvas context unavailable'));
                        return;
                    }
                    captureCtx.drawImage(video, 0, 0, fullWidth, fullHeight);
                    drawDetectionBoxes(captureCtx, items, fullWidth, fullHeight);
                    drawEvidenceWatermark(captureCtx, slot.label, fullWidth, fullHeight, slot.location ?? undefined);
                    captureCanvas.toBlob(
                        (hdBlob) => {
                            if (hdBlob) {
                                resolve(hdBlob);
                            } else {
                                reject(new Error('Failed to encode HD snapshot'));
                            }
                        },
                        'image/jpeg',
                        0.96,
                    );
                });

            detectCanvas.toBlob(
                (blob) => {
                    if (!blob) {
                        inFlightRef.current = false;
                        return;
                    }
                    void analyzeBlob(blob, fullWidth, fullHeight, false, captureFullSnapshot).finally(() => {
                        inFlightRef.current = false;
                    });
                },
                'image/jpeg',
                0.8,
            );
        }, 450);

        return () => {
            window.clearInterval(interval);
        };
    }, [analyzeBlob, healthStatus, releaseStream, scheduleReconnect]);

    useEffect(() => {
        onHealthStatusChange?.(slot.id, healthStatus);
    }, [healthStatus, onHealthStatusChange, slot.id]);

    useEffect(() => {
        return () => {
            desiredActiveRef.current = false;
            clearReconnectTimer();
            releaseStream();
        };
    }, [clearReconnectTimer, releaseStream]);

    const statusBadge = {
        offline: {
            text: t('dashboard.health.offline'),
            classes:
                'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-zinc-800 dark:text-zinc-300',
            dot: 'bg-zinc-500',
        },
        connecting: {
            text: t('monitor.card.connecting'),
            classes:
                'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
            dot: 'bg-blue-500',
        },
        online: {
            text: resolution ? `Online • ${resolution.width}×${resolution.height}` : t('dashboard.health.online'),
            classes:
                'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
            dot: 'bg-emerald-500',
        },
        reconnecting: {
            text: t('monitor.card.reconnectStatus', { attempt: reconnectAttempt }),
            classes:
                'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
            dot: 'bg-amber-500 animate-ping',
        },
        error: {
            text: t('monitor.card.hardwareError'),
            classes: 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300',
            dot: 'bg-red-500',
        },
    }[healthStatus];

    const isRunning = healthStatus === 'online' || healthStatus === 'connecting' || healthStatus === 'reconnecting';
    const roiZones = slot.roiZones ?? [];

    const toRelativeCoords = (clientX: number, clientY: number) => {
        const rect = stageContainerRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) {
            return { x: 0, y: 0 };
        }
        return {
            x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
        };
    };

    const handleRoiMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!roiEditorOpen) return;
        const pos = toRelativeCoords(e.clientX, e.clientY);
        setDragRect({ startX: pos.x, startY: pos.y, curX: pos.x, curY: pos.y });
    };

    const handleRoiMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!roiEditorOpen || !dragRect) return;
        const pos = toRelativeCoords(e.clientX, e.clientY);
        setDragRect((prev) => (prev ? { ...prev, curX: pos.x, curY: pos.y } : null));
    };

    const handleRoiMouseUp = () => {
        if (!roiEditorOpen || !dragRect) return;
        const x = Math.min(dragRect.startX, dragRect.curX);
        const y = Math.min(dragRect.startY, dragRect.curY);
        const width = Math.abs(dragRect.curX - dragRect.startX);
        const height = Math.abs(dragRect.curY - dragRect.startY);
        setDragRect(null);

        if (width < 0.03 || height < 0.03) {
            return;
        }

        const defaultLabel =
            roiLabelDraft.trim() ||
            (roiDrawMode === 'exclude' ? `Area Abaikan ${roiZones.length + 1}` : `Area Pantau ${roiZones.length + 1}`);

        const nextZone: RoiZone = {
            id: `roi-${Date.now()}`,
            label: defaultLabel,
            mode: roiDrawMode,
            x: Number(x.toFixed(4)),
            y: Number(y.toFixed(4)),
            width: Number(width.toFixed(4)),
            height: Number(height.toFixed(4)),
        };
        onUpdateSlot(slot.id, { roiZones: [...roiZones, nextZone] });
        setRoiLabelDraft('');
        onHardwareLog(
            slot.label,
            'info',
            t('monitor.card.roiAddedLog', {
                label: nextZone.label,
                mode:
                    nextZone.mode === 'exclude' ? t('monitor.card.roiExcludeShort') : t('monitor.card.roiIncludeShort'),
            }),
        );
    };

    const handleDeleteRoi = (roiId: string) => {
        onUpdateSlot(slot.id, { roiZones: roiZones.filter((z) => z.id !== roiId) });
    };

    return (
        <div
            className={`rounded-xl p-4 shadow-xs ring-1 ${
                kioskMode
                    ? 'bg-zinc-900 text-white ring-zinc-700'
                    : 'bg-white ring-slate-200 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]'
            }`}
        >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                    {kioskMode ? (
                        <span className="inline-flex h-8.5 items-center text-sm font-semibold">{slot.label}</span>
                    ) : (
                        <input
                            type="text"
                            value={slot.label}
                            onChange={(e) => onUpdateSlot(slot.id, { label: e.target.value })}
                            aria-label={t('monitor.card.cameraNameAria')}
                            className="h-8.5 w-44 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 outline-none transition focus:border-slate-900 dark:border-[#3E3E3A] dark:bg-[#0a0a0a] dark:text-white"
                        />
                    )}
                    <span
                        className={`inline-flex h-8.5 items-center gap-1.5 rounded-md border px-3 text-xs font-medium ${statusBadge.classes}`}
                    >
                        <span className={`h-2 w-2 rounded-xs ${statusBadge.dot}`} />
                        {statusBadge.text}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!kioskMode && (
                        <>
                            <button
                                type="button"
                                onClick={() => setRoiEditorOpen((prev) => !prev)}
                                className={`inline-flex h-8.5 cursor-pointer items-center rounded-md border px-2.5 text-xs font-medium transition ${
                                    roiEditorOpen
                                        ? 'border-amber-500 bg-amber-500 text-white'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#3E3E3A] dark:bg-[#0f1115] dark:text-[#A1A09A]'
                                }`}
                            >
                                {roiEditorOpen
                                    ? t('monitor.card.roiDone')
                                    : t('monitor.card.roiButton', { count: roiZones.length })}
                            </button>

                            {onSaveProfile && (
                                <button
                                    type="button"
                                    disabled={savingProfile}
                                    onClick={() => onSaveProfile(slot)}
                                    className="inline-flex h-8.5 cursor-pointer items-center rounded-md border border-emerald-600/40 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                >
                                    {savingProfile
                                        ? t('monitor.card.saving')
                                        : slot.cameraId
                                          ? t('monitor.card.saveProfile')
                                          : t('monitor.card.saveToDb')}
                                </button>
                            )}
                        </>
                    )}

                    {canRemove && !kioskMode && (
                        <button
                            type="button"
                            onClick={() => {
                                stopCamera();
                                onRemove(slot.id);
                            }}
                            className="inline-flex h-8.5 cursor-pointer items-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:border-red-300 hover:text-red-600 dark:border-[#3E3E3A] dark:bg-[#0f1115] dark:text-[#A1A09A]"
                        >
                            {t('monitor.card.removeSlot')}
                        </button>
                    )}
                </div>
            </div>

            {(slot.location || slot.picName || slot.nearestApar) && (
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-[#706f6c] dark:text-[#A1A09A]">
                    {slot.location && (
                        <span>
                            {t('monitor.card.locationLabel')} <strong>{slot.location}</strong>
                            {slot.floor ? ` (${slot.floor})` : ''}
                        </span>
                    )}
                    {slot.picName && (
                        <span>
                            &bull; {t('monitor.card.picLabel')} <strong>{slot.picName}</strong>
                        </span>
                    )}
                    {slot.nearestApar && (
                        <span>
                            &bull; {t('monitor.card.aparLabel')} <strong>{slot.nearestApar}</strong>
                        </span>
                    )}
                </div>
            )}

            <div
                ref={stageContainerRef}
                className="relative aspect-video w-full overflow-hidden rounded-md bg-zinc-950"
            >
                <video ref={videoRef} playsInline muted className="h-full w-full object-contain" />
                <canvas
                    ref={overlayCanvasRef}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                />
                <canvas ref={captureCanvasRef} className="hidden" />
                <canvas ref={detectCanvasRef} className="hidden" />

                {roiEditorOpen && (
                    <div
                        onMouseDown={handleRoiMouseDown}
                        onMouseMove={handleRoiMouseMove}
                        onMouseUp={handleRoiMouseUp}
                        onMouseLeave={handleRoiMouseUp}
                        className="absolute inset-0 z-20 cursor-crosshair bg-black/15"
                    >
                        <div className="pointer-events-none absolute top-2 left-2 rounded bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white">
                            {t('monitor.card.roiHintDrag')}{' '}
                            {roiDrawMode === 'exclude'
                                ? t('monitor.card.roiExcludeName')
                                : t('monitor.card.roiIncludeName')}
                        </div>
                        {dragRect && (
                            <div
                                style={{
                                    left: `${Math.min(dragRect.startX, dragRect.curX) * 100}%`,
                                    top: `${Math.min(dragRect.startY, dragRect.curY) * 100}%`,
                                    width: `${Math.abs(dragRect.curX - dragRect.startX) * 100}%`,
                                    height: `${Math.abs(dragRect.curY - dragRect.startY) * 100}%`,
                                }}
                                className={`pointer-events-none absolute border-2 border-dashed ${
                                    roiDrawMode === 'exclude'
                                        ? 'border-amber-400 bg-amber-400/20'
                                        : 'border-emerald-400 bg-emerald-400/20'
                                }`}
                            />
                        )}
                    </div>
                )}

                {healthStatus !== 'online' && !roiEditorOpen && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950/90 p-6 text-center text-zinc-300">
                        {healthStatus === 'reconnecting' ? (
                            <>
                                <p className="text-sm font-medium text-amber-300">
                                    {t('monitor.card.reconnectMsg', {
                                        attempt: reconnectAttempt,
                                        max: MAX_RECONNECT_ATTEMPTS,
                                    })}
                                </p>
                                {errorMessage && <p className="max-w-md text-xs text-zinc-300">{errorMessage}</p>}
                                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void startCamera(false)}
                                        className="cursor-pointer rounded-md bg-[#F53003] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#d92800]"
                                    >
                                        {t('monitor.card.tryNow')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => stopCamera(t('monitor.card.reconnectCancelled'))}
                                        className="cursor-pointer rounded-md border border-zinc-600 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
                                    >
                                        {t('monitor.card.cancel')}
                                    </button>
                                </div>
                            </>
                        ) : healthStatus === 'error' ? (
                            <>
                                <p className="text-sm font-semibold text-red-400">{t('monitor.card.cameraFailed')}</p>
                                {errorMessage && <p className="max-w-md text-xs text-zinc-300">{errorMessage}</p>}
                                <button
                                    type="button"
                                    onClick={() => void startCamera(false)}
                                    className="cursor-pointer rounded-md bg-[#F53003] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#d92800]"
                                >
                                    {t('monitor.card.reconnectAgain')}
                                </button>
                            </>
                        ) : healthStatus === 'connecting' ? (
                            <p className="text-sm text-blue-300">{t('monitor.card.connectingDevice')}</p>
                        ) : (
                            <>
                                <p className="text-sm">
                                    {t('monitor.card.inactiveHintPrefix')}{' '}
                                    <strong>{t('monitor.card.activateBtn')}</strong>{' '}
                                    {t('monitor.card.inactiveHintSuffix')}
                                </p>
                                {!isRunning && (
                                    <button
                                        type="button"
                                        onClick={() => void startCamera(false)}
                                        className="cursor-pointer rounded-md bg-[#F53003] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#d92800]"
                                    >
                                        {t('monitor.card.activateCameraBtn')}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>

            {errorMessage && <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">{errorMessage}</p>}

            {roiEditorOpen && !kioskMode && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/90 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5 dark:border-slate-800">
                        <div>
                            <p className="text-xs font-medium text-slate-900 dark:text-white">
                                {t('monitor.card.roiDrawerTitle', { count: roiZones.length })}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {t('monitor.card.roiDrawerDesc')}
                            </p>
                        </div>
                        {roiZones.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onUpdateSlot(slot.id, { roiZones: [] })}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                            >
                                {t('monitor.card.deleteAllRoi')}
                            </button>
                        )}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
                        <div className="grid grid-cols-2 gap-1.5 rounded-md border border-slate-200 bg-white p-1 sm:col-span-7 dark:border-slate-700 dark:bg-[#0f1115]">
                            <button
                                type="button"
                                onClick={() => setRoiDrawMode('exclude')}
                                className={`cursor-pointer rounded px-2.5 py-1.5 text-center text-[11px] font-medium transition ${
                                    roiDrawMode === 'exclude'
                                        ? 'bg-amber-600 text-white shadow-xs'
                                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t('monitor.card.roiModeExclude')}
                            </button>
                            <button
                                type="button"
                                onClick={() => setRoiDrawMode('include')}
                                className={`cursor-pointer rounded px-2.5 py-1.5 text-center text-[11px] font-medium transition ${
                                    roiDrawMode === 'include'
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t('monitor.card.roiModeInclude')}
                            </button>
                        </div>

                        <div className="sm:col-span-5">
                            <input
                                type="text"
                                value={roiLabelDraft}
                                onChange={(e) =>
                                    setRoiLabelDraft(
                                        e.target.value.replace(/(^|[\s(/-])([a-z\u00C0-\u024F])/g, (m) =>
                                            m.toUpperCase(),
                                        ),
                                    )
                                }
                                placeholder={t('monitor.card.roiLabelPlaceholder')}
                                className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder-slate-400 transition outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-400"
                            />
                        </div>
                    </div>

                    <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                        {roiZones.length === 0 ? (
                            <p className="rounded-md border border-dashed border-slate-200 bg-white/70 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-400">
                                {t('monitor.card.roiEmpty')}
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {roiZones.map((zone) => (
                                    <span
                                        key={zone.id}
                                        className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] ${
                                            zone.mode === 'exclude'
                                                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                                                : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                                        }`}
                                    >
                                        <span
                                            className={`h-1.5 w-1.5 rounded-full ${
                                                zone.mode === 'exclude' ? 'bg-amber-500' : 'bg-emerald-500'
                                            }`}
                                        />
                                        <span>
                                            <span className="font-medium">
                                                {zone.mode === 'exclude'
                                                    ? t('monitor.card.roiExcludeShort')
                                                    : t('monitor.card.roiIncludeShort')}
                                                :
                                            </span>{' '}
                                            {zone.label}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteRoi(zone.id)}
                                            className="cursor-pointer rounded px-1 text-slate-500 transition hover:bg-black/5 hover:text-red-600 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-red-400"
                                            aria-label={t('monitor.card.deleteZoneAria', { label: zone.label })}
                                        >
                                            &times;
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {!kioskMode && (
                <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-12 sm:items-center dark:border-[#3E3E3A]">
                    <div className="sm:col-span-3">
                        {isRunning ? (
                            <button
                                type="button"
                                onClick={() => stopCamera(t('monitor.card.manualStopped'))}
                                className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-lg bg-zinc-800 px-3 text-xs font-medium text-white transition hover:bg-zinc-700"
                            >
                                {t('monitor.card.deactivateBtn')}
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => void startCamera(false)}
                                className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-lg bg-[#1b1b18] px-3 text-xs font-medium text-white transition hover:bg-black dark:bg-[#eeeeec] dark:text-[#1C1C1A]"
                            >
                                {t('monitor.card.activateBtn')}
                            </button>
                        )}
                    </div>

                    <div className={devices.length > 0 ? 'sm:col-span-4' : 'sm:col-span-9'}>
                        <select
                            value={qualityPreset}
                            onChange={(e) => {
                                const nextPreset = e.target.value as '1080p' | '720p';
                                setQualityPreset(nextPreset);
                                if (isRunning) {
                                    onUpdateSlot(slot.id, {
                                        activeCommand: 'start',
                                        commandSeq: slot.commandSeq + 1,
                                    });
                                }
                            }}
                            aria-label={t('monitor.card.resolutionAria')}
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition focus:border-slate-900 dark:border-[#3E3E3A] dark:bg-[#0a0a0a] dark:text-slate-200"
                        >
                            <option value="1080p">{t('monitor.card.resolution1080p')}</option>
                            <option value="720p">{t('monitor.card.resolution720p')}</option>
                        </select>
                    </div>

                    {devices.length > 0 && (
                        <div className="sm:col-span-5">
                            <select
                                value={slot.deviceId}
                                onChange={(e) => {
                                    const nextId = e.target.value;
                                    onUpdateSlot(slot.id, {
                                        deviceId: nextId,
                                        ...(isRunning
                                            ? { activeCommand: 'start', commandSeq: slot.commandSeq + 1 }
                                            : {}),
                                    });
                                }}
                                aria-label={t('monitor.card.selectDeviceAria')}
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition focus:border-slate-900 dark:border-[#3E3E3A] dark:bg-[#0a0a0a] dark:text-slate-200"
                            >
                                {devices.map((device, idx) => (
                                    <option key={device.deviceId || idx} value={device.deviceId}>
                                        {device.label || t('common.cameraFallbackName', { index: idx + 1 })}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>
            )}

            <div
                className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    kioskMode
                        ? 'border-zinc-800 bg-zinc-950 text-zinc-300'
                        : 'border-slate-200/80 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-[#0f1115] dark:text-[#A1A09A]'
                }`}
            >
                <span className="inline-flex items-center gap-1.5">
                    <span
                        className={`h-2 w-2 rounded-xs ${detections.length > 0 ? 'bg-red-500' : 'bg-emerald-500'}`}
                        aria-hidden="true"
                    />
                    {detections.length > 0 ? (
                        <strong className="font-semibold text-red-600 dark:text-red-400">
                            {detections.map((d) => `${d.label.toUpperCase()} ${d.confidence.toFixed(1)}%`).join(', ')}
                        </strong>
                    ) : (
                        <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {t('monitor.card.safeStatus')}
                        </strong>
                    )}
                </span>
                <span>
                    {t('monitor.card.confirmSummary', {
                        hits: consecutiveHits,
                        required: REQUIRED_CONSECUTIVE_FRAMES,
                    })}
                </span>
            </div>
        </div>
    );
}
