import type { RoiZone, YoloDetection } from '../types/fire';

export function drawRoiZones(
    ctx: CanvasRenderingContext2D,
    zones: RoiZone[],
    frameWidth: number,
    frameHeight: number,
): void {
    if (!zones || zones.length === 0) {
        return;
    }

    const scale = Math.max(1, frameWidth / 640);
    const fontSize = Math.round(12 * scale);

    ctx.save();
    for (const zone of zones) {
        const rx = zone.x * frameWidth;
        const ry = zone.y * frameHeight;
        const rw = zone.width * frameWidth;
        const rh = zone.height * frameHeight;
        const isExclude = zone.mode === 'exclude';

        ctx.fillStyle = isExclude ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.10)';
        ctx.fillRect(rx, ry, rw, rh);

        ctx.strokeStyle = isExclude ? '#f59e0b' : '#10b981';
        ctx.lineWidth = Math.max(1.5, Math.round(2 * scale));
        ctx.setLineDash([Math.round(6 * scale), Math.round(4 * scale)]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);

        const tag = `${isExclude ? 'ABAIKAN' : 'PANTAU'}: ${zone.label}`;
        ctx.font = `600 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        const padX = Math.round(6 * scale);
        const tagWidth = ctx.measureText(tag).width + padX * 2;
        const tagHeight = Math.round(fontSize * 1.45);
        const tagY = Math.max(0, Math.min(ry, frameHeight - tagHeight));

        ctx.fillStyle = isExclude ? 'rgba(180, 83, 9, 0.9)' : 'rgba(4, 120, 87, 0.9)';
        ctx.fillRect(rx, tagY, tagWidth, tagHeight);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, rx + padX, tagY + tagHeight / 2);
    }
    ctx.restore();
}

export function drawEvidenceWatermark(
    ctx: CanvasRenderingContext2D,
    cameraLabel: string,
    frameWidth: number,
    frameHeight: number,
    extraInfo?: string,
): void {
    const scale = Math.max(1, frameWidth / 640);
    const barHeight = Math.round(28 * scale);
    const fontSize = Math.round(11.5 * scale);
    const padX = Math.round(10 * scale);
    const nowText = new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    });

    const watermarkText = ['FIREWATCH AI • BUKTI DIGITAL', cameraLabel, `${nowText} WIB`, extraInfo]
        .filter(Boolean)
        .join('  |  ');

    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 10, 0.72)';
    ctx.fillRect(0, frameHeight - barHeight, frameWidth, barHeight);
    ctx.fillStyle = '#f4f4f5';
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = 'middle';
    ctx.fillText(watermarkText, padX, frameHeight - barHeight / 2, frameWidth - padX * 2);
    ctx.restore();
}

export function drawDetectionBoxes(
    ctx: CanvasRenderingContext2D,
    items: YoloDetection[],
    frameWidth: number,
    frameHeight: number,
): void {
    const scale = Math.max(1, frameWidth / 640);
    const lineWidth = Math.round(3.5 * scale);
    const fontSize = Math.round(16 * scale);
    const padX = Math.round(10 * scale);
    const badgeHeight = Math.round(fontSize * 1.65);

    for (const det of items) {
        const isFire = det.label === 'fire';
        const strokeColor = isFire ? '#ef4444' : '#f59e0b';
        const badgeBg = isFire ? '#dc2626' : '#d97706';

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.strokeRect(det.bbox.x, det.bbox.y, det.bbox.width, det.bbox.height);

        const caption = `${det.label.toUpperCase()} ${det.confidence.toFixed(1)}%`;
        ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
        const textWidth = ctx.measureText(caption).width;
        const badgeWidth = textWidth + padX * 2;

        const badgeX = Math.max(0, Math.min(det.bbox.x, frameWidth - badgeWidth));
        const badgeY =
            det.bbox.y >= badgeHeight
                ? det.bbox.y - badgeHeight
                : Math.min(det.bbox.y + lineWidth / 2, frameHeight - badgeHeight);

        ctx.fillStyle = badgeBg;
        ctx.fillRect(badgeX, badgeY, badgeWidth, badgeHeight);

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = Math.max(1, Math.round(1.5 * scale));
        ctx.strokeRect(badgeX, badgeY, badgeWidth, badgeHeight);

        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(caption, badgeX + padX, badgeY + badgeHeight / 2);
    }
}
