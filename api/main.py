from __future__ import annotations

import io
import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
import torch
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool
from PIL import Image

from training.inference import (
    CLASS_COLOR_MAP,
    CLASS_ID_TO_NAME,
    load_model,
    mask_to_color,
    pil_to_base64,
    predict_metal_nut_defects,
    segment_nut_mask,
)

IMAGE_SIZE = (256, 256)
ROOT = Path(__file__).resolve().parents[1]
WEIGHTS_PATH = Path(os.getenv("WEIGHTS_PATH", str(ROOT / "models/best_unet_metalnut_colorscratch.pth")))
MAX_UPLOAD_BYTES = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 1_000_000
# A single inference at a time bounds memory on free CPU hosting.
INFERENCE_LOCK = threading.Lock()
torch.set_num_threads(int(os.getenv("TORCH_NUM_THREADS", "1")))
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
REJECT_THRESHOLD_ON_NUT = 0.30

model = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global model
    model = load_model(WEIGHTS_PATH, DEVICE, num_classes=len(CLASS_ID_TO_NAME))
    yield
    model = None


app = FastAPI(title="MetalScope — Defect Segmentation", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5500").split(","),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
async def health():
    if model is None:
        raise HTTPException(status_code=503, detail="Model unavailable")
    return {
        "status": "ok" if model is not None else "unavailable",
        "model_loaded": model is not None,
        "device": str(DEVICE),
        "class_id_to_name": CLASS_ID_TO_NAME,
    }


@app.post("/predict")
async def predict(image: UploadFile = File(...)):
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded. Train and save weights first.")

    content = await image.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 8 MB or smaller.")
    try:
        with Image.open(io.BytesIO(content)) as source:
            if source.format not in {"PNG", "JPEG", "WEBP"}:
                raise HTTPException(status_code=415, detail="Use a PNG, JPEG or WebP image.")
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="Image must contain at most 1 million pixels.")
            pil_image = source.convert("RGB")
    except HTTPException:
        raise
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Could not decode the image.") from exc
    if not INFERENCE_LOCK.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Another inspection is running. Please try again shortly.")
    try:
        return await run_in_threadpool(inspect_image, pil_image)
    finally:
        INFERENCE_LOCK.release()


def inspect_image(pil_image: Image.Image):

    mask, original_image, overlay_image, per_class_counts, defect_ratio = predict_metal_nut_defects(
        model=model,
        image_input=pil_image,
        device=DEVICE,
        image_size=IMAGE_SIZE,
    )

    nut_mask = segment_nut_mask(original_image)
    nut_pixels = int(nut_mask.sum())
    if nut_pixels == 0:
        nut_mask = np.ones_like(mask, dtype=bool)
        nut_pixels = int(nut_mask.sum())

    defect_ids = [idx for idx in CLASS_ID_TO_NAME.keys() if idx != 0]
    defect_mask = np.isin(mask, defect_ids)
    defect_pixels_image = int(defect_mask.sum())
    defect_pixels_on_nut = int(np.logical_and(defect_mask, nut_mask).sum())
    defect_ratio_on_nut = defect_pixels_on_nut / float(nut_pixels) if nut_pixels else 0.0

    total_pixels = float(mask.size)
    class_pixel_percentages_image = {
        CLASS_ID_TO_NAME[idx]: per_class_counts[idx] / total_pixels if total_pixels else 0.0
        for idx in CLASS_ID_TO_NAME
        if idx != 0
    }

    class_pixel_percentages_on_nut = {
        CLASS_ID_TO_NAME[idx]: (int(np.logical_and(mask == idx, nut_mask).sum()) / float(nut_pixels) if nut_pixels else 0.0)
        for idx in CLASS_ID_TO_NAME
        if idx != 0
    }

    response = {
        "is_defective": bool(defect_pixels_on_nut > 0),
        # Main metric for QC: defect coverage on the nut surface only.
        "defect_ratio": defect_ratio_on_nut,
        "defect_ratio_on_nut": defect_ratio_on_nut,
        # Optional metric: defect coverage across the whole image (includes background).
        "defect_ratio_image": float(defect_ratio),
        "class_pixel_percentages": class_pixel_percentages_on_nut,
        "class_pixel_percentages_on_nut": class_pixel_percentages_on_nut,
        "class_pixel_percentages_image": class_pixel_percentages_image,
        "nut_pixel_count": nut_pixels,
        "defect_pixel_count_on_nut": defect_pixels_on_nut,
        "defect_pixel_count_image": defect_pixels_image,
        "reject_threshold_on_nut": REJECT_THRESHOLD_ON_NUT,
        "quality_decision": "REJECT" if defect_ratio_on_nut > REJECT_THRESHOLD_ON_NUT else "ACCEPT",
        "image": {"width": original_image.width, "height": original_image.height},
        "mask_encoded": pil_to_base64(mask_to_color(mask, CLASS_COLOR_MAP)),
        "overlay_image_encoded": pil_to_base64(overlay_image),
    }
    # Pick the defect type with the highest percentage (excluding background).
    if class_pixel_percentages_on_nut:
        top_cls = max(class_pixel_percentages_on_nut.items(), key=lambda kv: kv[1])
        response["dominant_defect"] = top_cls[0] if top_cls[1] > 0 else "none"
        response["dominant_defect_ratio"] = top_cls[1]
    else:
        response["dominant_defect"] = "none"
        response["dominant_defect_ratio"] = 0.0
    return response


app.mount("/examples", StaticFiles(directory=ROOT / "demo/examples"), name="examples")
FRONTEND_DIR = ROOT / "frontend/build"
if FRONTEND_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIR / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    async def frontend():
        return FileResponse(FRONTEND_DIR / "index.html")
