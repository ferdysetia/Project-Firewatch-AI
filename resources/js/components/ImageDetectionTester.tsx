import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getCsrfHeaders } from '../lib/csrf';
import { drawDetectionBoxes, drawEvidenceWatermark, drawRoiZones } from '../lib/detectionCanvas';
import { filterDetectionsByRoi } from '../lib/roiFilter';
import type { DetectedFrame, FireAlert, HardwareLogEntry, YoloDetection } from '../types/fire';
import type { CameraSlotConfig } from './CameraFeedCard';

interface DetectResponse {
    online: boolean;
    width?: number;
    height?: number;
    detections?: YoloDetection[];
}

interface ImageDetectionTesterProps {
    slots: CameraSlotConfig[];
    confidenceThreshold: number;
    onYoloStatus: (online: boolean) => void;
    onAlertCreated: (alert: FireAlert, primary: YoloDetection, cameraLabel: string) => void;
    onHardwareLog: (source: string, level: HardwareLogEntry['level'], message: string) => void;
}

export function ImageDetectionTester({
    slots,
    confidenceThreshold,
    onYoloStatus,
    onAlertCreated,
    onHardwareLog,
}: ImageDetectionTesterProps) {
    const { t } = useTranslation();
    const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const detectCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const previewUrlRef = useRef<string | null>(null);
    const loadedImageRef = useRef<HTMLImageElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [selectedSlotId, setSelectedSlotId] = useState<string>('standalone');
    const [createAlertOnMatch, setCreateAlertOnMatch] = useState(true);
    const [isDragging, setIsDragging] = useState(false);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
    const [detections, setDetections] = useState<YoloDetection[]>([]);
    const [analyzing, setAnalyzing] = useState(false);
    const [feedback, setFeedback] = useState<{
        type: 'info' | 'success' | 'warning' | 'error';
        text: string;
    } | null>(null);

    const selectedSlot = slots.find((s) => s.id === selectedSlotId) ?? null;

    const drawPreviewOverlay = useCallback(
        (items: YoloDetection[], width: number, height: number) => {
            const canvas = overlayCanvasRef.current;
            if (!canvas) {
                return;
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return;
            }
            ctx.clearRect(0, 0, width, height);
            if (selectedSlot?.roiZones?.length) {
                drawRoiZones(ctx, selectedSlot.roiZones, width, height);
            }
            drawDetectionBoxes(ctx, items, width, height);
        },
        [selectedSlot?.roiZones],
    );

    useEffect(() => {
        if (naturalSize) {
            drawPreviewOverlay(detections, naturalSize.width, naturalSize.height);
        }
    }, [detections, drawPreviewOverlay, naturalSize]);

    const clearPreview = useCallback(() => {
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }
        loadedImageRef.current = null;
        setPreviewUrl(null);
        setFileName('');
        setNaturalSize(null);
        setDetections([]);
        setFeedback(null);
        const canvas = overlayCanvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }
    }, []);

    useEffect(() => {
        return () => {
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
        };
    }, []);

    const runDetectionOnImage = useCallback(
        async (img: HTMLImageElement, sourceFile: File) => {
            const fullWidth = img.naturalWidth;
            const fullHeight = img.naturalHeight;
            const targetLabel = selectedSlot ? selectedSlot.label : t('monitor.tester.standaloneLabel');
            const targetLocation = selectedSlot?.location ?? undefined;
            const targetRois = selectedSlot?.roiZones ?? [];

            setAnalyzing(true);
            setDetections([]);
            setFeedback({
                type: 'info',
                text: t('monitor.tester.analyzingMsg', { confidence: Math.round(confidenceThreshold * 100) }),
            });

            try {
                const detectBlob = await new Promise<Blob>((resolve) => {
                    const detectCanvas = detectCanvasRef.current;
                    if (!detectCanvas) {
                        resolve(sourceFile);
                        return;
                    }
                    const targetWidth = Math.min(960, fullWidth);
                    const targetHeight = Math.max(1, Math.round((fullHeight / fullWidth) * targetWidth));
                    detectCanvas.width = targetWidth;
                    detectCanvas.height = targetHeight;
                    const ctx = detectCanvas.getContext('2d');
                    if (!ctx) {
                        resolve(sourceFile);
                        return;
                    }
                    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
                    detectCanvas.toBlob((blob) => resolve(blob ?? sourceFile), 'image/jpeg', 0.9);
                });

                const formData = new FormData();
                formData.append('frame', detectBlob, 'test-image.jpg');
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
                    const errText = t('monitor.tester.sendError', { status: res.status });
                    setFeedback({ type: 'error', text: errText });
                    onHardwareLog('Uji Gambar', 'error', errText);
                    return;
                }

                const data = (await res.json()) as DetectResponse;
                onYoloStatus(data.online);

                if (!data.online) {
                    const offlineText = t('monitor.tester.yoloOfflineMsg');
                    setFeedback({ type: 'error', text: offlineText });
                    onHardwareLog('Uji Gambar', 'warning', offlineText);
                    return;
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

                const items = filterDetectionsByRoi(rawItems, targetRois, fullWidth, fullHeight);
                setDetections(items);
                drawPreviewOverlay(items, fullWidth, fullHeight);

                if (rawItems.length > 0 && items.length === 0) {
                    setFeedback({
                        type: 'warning',
                        text: t('monitor.tester.roiFilteredMsg', { label: targetLabel }),
                    });
                    return;
                }

                const primary = items.find((d) => d.label === 'fire') ?? items[0];
                if (!primary) {
                    const emptyText = t('monitor.tester.noDetectionMsg', {
                        confidence: Math.round(confidenceThreshold * 100),
                    });
                    setFeedback({ type: 'warning', text: emptyText });
                    onHardwareLog('Uji Gambar', 'info', emptyText);
                    return;
                }

                if (!createAlertOnMatch) {
                    setFeedback({
                        type: 'success',
                        text: t('monitor.tester.previewOnlyMsg', {
                            label: primary.label.toUpperCase(),
                            confidence: primary.confidence.toFixed(1),
                        }),
                    });
                    return;
                }

                const snapshotBlob = await new Promise<Blob>((resolve) => {
                    const captureCanvas = captureCanvasRef.current;
                    if (!captureCanvas) {
                        resolve(sourceFile);
                        return;
                    }
                    const outWidth = Math.min(1920, fullWidth);
                    const outHeight = Math.max(1, Math.round((fullHeight / fullWidth) * outWidth));
                    const outScaleX = outWidth / fullWidth;
                    const outScaleY = outHeight / fullHeight;
                    const scaledItems = items.map((det) => ({
                        ...det,
                        bbox: {
                            x: det.bbox.x * outScaleX,
                            y: det.bbox.y * outScaleY,
                            width: det.bbox.width * outScaleX,
                            height: det.bbox.height * outScaleY,
                        },
                    }));

                    captureCanvas.width = outWidth;
                    captureCanvas.height = outHeight;
                    const ctx = captureCanvas.getContext('2d');
                    if (!ctx) {
                        resolve(sourceFile);
                        return;
                    }
                    ctx.drawImage(img, 0, 0, outWidth, outHeight);
                    drawDetectionBoxes(ctx, scaledItems, outWidth, outHeight);
                    drawEvidenceWatermark(ctx, targetLabel, outWidth, outHeight, targetLocation);
                    captureCanvas.toBlob((blob) => resolve(blob ?? sourceFile), 'image/jpeg', 0.92);
                });

                const frames: DetectedFrame[] = [
                    {
                        frame: 1,
                        detections: items.map((det) => ({
                            label: det.label,
                            confidence: det.confidence,
                            bbox: det.bbox,
                        })),
                    },
                ];

                const alertForm = new FormData();
                alertForm.append('snapshot', snapshotBlob, `test-fire-${Date.now()}.jpg`);
                alertForm.append('camera_label', targetLabel);
                alertForm.append('detected_label', primary.label === 'smoke' ? 'smoke' : 'fire');
                alertForm.append('confidence', primary.confidence.toFixed(2));
                alertForm.append('bbox_x', primary.bbox.x.toFixed(1));
                alertForm.append('bbox_y', primary.bbox.y.toFixed(1));
                alertForm.append('bbox_width', primary.bbox.width.toFixed(1));
                alertForm.append('bbox_height', primary.bbox.height.toFixed(1));
                alertForm.append('detected_frames', JSON.stringify(frames));

                const alertRes = await fetch('/fire-alerts', {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        ...getCsrfHeaders(),
                    },
                    body: alertForm,
                });

                if (alertRes.ok) {
                    const payload = (await alertRes.json()) as { alert?: FireAlert };
                    if (payload.alert) {
                        onAlertCreated(payload.alert, primary, targetLabel);
                    }
                    setFeedback({
                        type: 'success',
                        text: t('monitor.tester.alertCreatedMsg', {
                            label: primary.label.toUpperCase(),
                            confidence: primary.confidence.toFixed(1),
                        }),
                    });
                } else {
                    setFeedback({
                        type: 'error',
                        text: t('monitor.tester.alertSaveFailedMsg', {
                            label: primary.label.toUpperCase(),
                            confidence: primary.confidence.toFixed(1),
                            status: alertRes.status,
                        }),
                    });
                }
            } catch {
                setFeedback({
                    type: 'error',
                    text: t('monitor.tester.networkError'),
                });
            } finally {
                setAnalyzing(false);
            }
        },
        [
            confidenceThreshold,
            createAlertOnMatch,
            drawPreviewOverlay,
            onAlertCreated,
            onHardwareLog,
            onYoloStatus,
            selectedSlot,
            t,
        ],
    );

    const handleFileSelected = (file: File | undefined) => {
        if (!file) {
            return;
        }

        const img = new Image();
        const objectUrl = URL.createObjectURL(file);

        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            setAnalyzing(false);
            setFeedback({
                type: 'error',
                text: t('monitor.tester.invalidImage'),
            });
        };

        img.onload = () => {
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
            }
            previewUrlRef.current = objectUrl;
            loadedImageRef.current = img;
            setPreviewUrl(objectUrl);
            setFileName(file.name);
            setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
            void runDetectionOnImage(img, file);
        };

        img.src = objectUrl;
    };

    const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        handleFileSelected(event.target.files?.[0]);
        event.target.value = '';
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragging(false);
        const file = event.dataTransfer.files?.[0];
        handleFileSelected(file);
    };

    return (
        <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-slate-200 dark:bg-[#161615] dark:shadow-none dark:ring-[#fffaed2d]">
            <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t('monitor.tester.title')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A09A]">{t('monitor.tester.subtitle')}</p>
            </div>

            <div className="my-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-7">
                    <select
                        value={selectedSlotId}
                        onChange={(e) => setSelectedSlotId(e.target.value)}
                        aria-label={t('monitor.tester.profileAria')}
                        className="h-9.5 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:focus:border-slate-400"
                    >
                        <option value="standalone">{t('monitor.tester.standaloneOption')}</option>
                        {slots.map((slot) => (
                            <option key={slot.id} value={slot.id}>
                                {t('monitor.tester.roiRefPrefix', { label: slot.label })}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="sm:col-span-5">
                    <label className="flex h-9.5 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100/70 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800/60">
                        <span className="truncate">{t('monitor.tester.createAlertToggle')}</span>
                        <input
                            type="checkbox"
                            checked={createAlertOnMatch}
                            onChange={(e) => setCreateAlertOnMatch(e.target.checked)}
                            className="h-4 w-4 shrink-0 cursor-pointer accent-[#dc2626]"
                        />
                    </label>
                </div>
            </div>

            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                disabled={analyzing}
                onChange={handleInputChange}
                className="hidden"
            />
            <canvas ref={detectCanvasRef} className="hidden" />
            <canvas ref={captureCanvasRef} className="hidden" />

            {!previewUrl ? (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => !analyzing && fileInputRef.current?.click()}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
                        isDragging
                            ? 'border-red-400 bg-red-50/60 dark:border-red-700 dark:bg-red-950/20'
                            : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-[#0f1115] dark:hover:border-slate-700'
                    }`}
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        className="h-8 w-8 text-slate-400"
                        aria-hidden="true"
                    >
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        {t('monitor.tester.dropzoneTitle')}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A09A]">
                        {t('monitor.tester.dropzoneHint', { confidence: Math.round(confidenceThreshold * 100) })}
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="relative flex aspect-video max-h-80 w-full items-center justify-center overflow-hidden rounded-lg bg-zinc-950">
                        <img src={previewUrl} alt={`Preview ${fileName}`} className="h-full w-full object-contain" />
                        <canvas
                            ref={overlayCanvasRef}
                            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                        />

                        {analyzing && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                                <span className="rounded-lg bg-black/80 px-3.5 py-2 text-xs font-medium text-white">
                                    {t('monitor.tester.analyzingOverlay')}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-[#A1A09A]">
                            <span className="max-w-52 truncate font-medium text-slate-800 dark:text-slate-200">
                                {fileName}
                            </span>
                            {naturalSize && (
                                <span>
                                    ({naturalSize.width}&times;{naturalSize.height})
                                </span>
                            )}
                            {detections.length > 0 && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                                    {detections
                                        .map((d) => `${d.label.toUpperCase()} ${d.confidence.toFixed(1)}%`)
                                        .join(', ')}
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={analyzing}
                                onClick={() => fileInputRef.current?.click()}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#0f1115] dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                {t('monitor.tester.chooseAnother')}
                            </button>
                            <button
                                type="button"
                                onClick={clearPreview}
                                className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                                {t('monitor.tester.clearPreview')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {feedback && (
                <div
                    className={`mt-3 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        feedback.type === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/40 dark:text-emerald-200'
                            : feedback.type === 'warning'
                              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200'
                              : feedback.type === 'error'
                                ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/80 dark:bg-red-950/40 dark:text-red-200'
                                : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/40 dark:text-blue-200'
                    }`}
                >
                    <span>{feedback.text}</span>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        className="shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
                    >
                        {t('monitor.closeBtn')}
                    </button>
                </div>
            )}
        </div>
    );
}
