from pathlib import Path

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "fire_smoke_yolov8n.pt"

if not MODEL_PATH.exists():
    raise RuntimeError(f"YOLO model file not found: {MODEL_PATH}")

model = YOLO(str(MODEL_PATH))

app = FastAPI(title="Project Firewatch AI YOLO Fire & Smoke Detector")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model": MODEL_PATH.name,
        "classes": list(model.names.values()),
    }


@app.post("/detect")
async def detect(
    frame: UploadFile = File(...),
    confidence: float = Form(0.45),
):
    raw_bytes = await frame.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty frame")

    def _infer():
        buffer = np.frombuffer(raw_bytes, dtype=np.uint8)
        image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
        if image is None:
            return None
        height, width = image.shape[:2]
        results = model.predict(image, conf=conf, verbose=False)
        return width, height, results

    conf = max(0.1, min(0.95, float(confidence)))
    output = await run_in_threadpool(_infer)
    if output is None:
        raise HTTPException(status_code=400, detail="Invalid image frame")

    width, height, results = output
    detections = []

    for result in results:
        if result.boxes is None:
            continue

        for box in result.boxes:
            cls_id = int(box.cls[0].item())
            label = str(model.names.get(cls_id, cls_id)).lower()
            score = round(float(box.conf[0].item()) * 100.0, 2)
            x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]

            detections.append(
                {
                    "label": label,
                    "confidence": score,
                    "bbox": {
                        "x": round(x1, 1),
                        "y": round(y1, 1),
                        "width": round(max(0.0, x2 - x1), 1),
                        "height": round(max(0.0, y2 - y1), 1),
                    },
                }
            )

    detections.sort(key=lambda item: item["confidence"], reverse=True)

    return {
        "width": width,
        "height": height,
        "detections": detections,
    }
