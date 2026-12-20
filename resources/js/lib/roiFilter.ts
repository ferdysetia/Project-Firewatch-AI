import type { RoiZone, YoloDetection } from '../types/fire';

export function filterDetectionsByRoi(
    detections: YoloDetection[],
    roiZones: RoiZone[],
    frameWidth: number,
    frameHeight: number,
): YoloDetection[] {
    if (!roiZones || roiZones.length === 0 || frameWidth <= 0 || frameHeight <= 0) {
        return detections;
    }

    const excludeZones = roiZones.filter((z) => z.mode === 'exclude');
    const includeZones = roiZones.filter((z) => z.mode === 'include');

    return detections.filter((det) => {
        const cx = (det.bbox.x + det.bbox.width / 2) / frameWidth;
        const cy = (det.bbox.y + det.bbox.height / 2) / frameHeight;

        const isExcluded = excludeZones.some(
            (z) => cx >= z.x && cx <= z.x + z.width && cy >= z.y && cy <= z.y + z.height,
        );
        if (isExcluded) {
            return false;
        }

        if (includeZones.length > 0) {
            return includeZones.some((z) => cx >= z.x && cx <= z.x + z.width && cy >= z.y && cy <= z.y + z.height);
        }

        return true;
    });
}
