"""
api_step1.py: FastAPI service cho Bước 1 (Tiền xử lý & Phân tích khuôn mặt bằng uniface trên CPU).
Endpoint:
- POST /api/v1/step1/analyze
- GET /health
"""

import cv2
import numpy as np
import json
import base64
import threading
from pathlib import Path
from typing import Any, Dict, Optional
from ultralytics import YOLO
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from uniface_step1 import (
    FaceAnalysisResult,
    UnifacePipeline,
    find_ndarray_paths,
    to_json_safe,
)
import logging

logger = logging.getLogger("api_step1")

app = FastAPI(
    title="AI Face Service - Step 1 API (uniface CPU)",
    description="API tiền xử lý và phân tích khuôn mặt chuyên sâu sử dụng uniface chạy hoàn toàn trên CPU.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Khởi tạo pipeline 1 lần khi startup
pipeline = None
acne_model = None
face_region_model = None
acne_model_lock = threading.Lock()
face_region_model_lock = threading.Lock()

FACE_REGION_NAMES = {
    0: "forehead",
    1: "right-eye",
    2: "right-cheek",
    3: "left-eye",
    4: "left-cheek",
    5: "between-eyes",
    6: "nose",
    7: "mouth",
    8: "chin",
}


def find_acne_model() -> Path:
    base_path = Path(__file__).resolve().parent
    candidates = [
        base_path / "runs" / "detect" / "acne_yolov8s_v2_22_11_2026" / "weights" / "best.pt",
        base_path / "yolov8s.pt",
        base_path / "yolov8n.pt",
        base_path / "runs" / "detect" / "acne_yolov8s_optimized" / "weights" / "best.pt",
    ]
    model_path = next((path for path in candidates if path.is_file()), None)
    if model_path is None:
        raise FileNotFoundError("Không tìm thấy trọng số acne best.pt.")
    return model_path


def get_acne_model():
    global acne_model
    with acne_model_lock:
        if acne_model is None:
            acne_model = YOLO(str(find_acne_model()))
    return acne_model


def find_face_region_model() -> Path:
    base_path = Path(__file__).resolve().parent
    model_path = (
        base_path
        / "DermaGPT-Acne-Detection"
        / "Results-for-Both-Models"
        / "9_Regions_Model_Weights.pt"
    )
    if not model_path.is_file():
        raise FileNotFoundError("Không tìm thấy 9_Regions_Model_Weights.pt.")
    return model_path


def get_face_region_model():
    global face_region_model
    with face_region_model_lock:
        if face_region_model is None:
            face_region_model = YOLO(str(find_face_region_model()))
    return face_region_model


def encode_annotated_image(image_bgr: np.ndarray) -> str:
    ok, buffer = cv2.imencode(".jpg", image_bgr)
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buffer.tobytes()).decode("ascii")


def get_acne_severity(count: int) -> str:
    if count <= 0:
        return "Healthy"
    if count < 4:
        return "Mild"
    if count < 7:
        return "Moderate"
    return "Severe"


def face_region(cx: float, cy: float, face_bbox: Optional[list], width: int, height: int) -> str:
    if not face_bbox or len(face_bbox) < 4:
        x1, y1, x2, y2 = 0.0, 0.0, float(width), float(height)
    else:
        x1, y1, x2, y2 = map(float, face_bbox[:4])

    w = max(1.0, x2 - x1)
    h = max(1.0, y2 - y1)
    nx = (cx - x1) / w
    ny = (cy - y1) / h

    if ny < 0.25:
        return "forehead"
    if ny < 0.45:
        if nx < 0.38:
            return "left_eye"
        if nx > 0.62:
            return "right_eye"
        return "between_eyes"
    if ny < 0.68:
        if nx < 0.35:
            return "left_cheek"
        if nx > 0.65:
            return "right_cheek"
        return "nose"
    if ny < 0.82:
        return "mouth"
    return "chin"


def build_face_region_boxes(step1_context: Optional[Dict[str, Any]], width: int, height: int):
    face_bbox = (step1_context or {}).get("bbox")
    if isinstance(face_bbox, (list, tuple)) and len(face_bbox) >= 4:
        x1, y1, x2, y2 = map(float, face_bbox[:4])
    else:
        x1, y1, x2, y2 = 0.0, 0.0, float(width), float(height)

    x1, y1 = max(0, int(x1)), max(0, int(y1))
    x2, y2 = min(width, int(x2)), min(height, int(y2))
    w, h = max(1, x2 - x1), max(1, y2 - y1)
    return {
        "forehead": [x1 + int(0.20*w), y1, x1 + int(0.80*w), y1 + int(0.25*h)],
        "between-eyes": [x1 + int(0.40*w), y1 + int(0.25*h), x1 + int(0.60*w), y1 + int(0.40*h)],
        "nose": [x1 + int(0.35*w), y1 + int(0.35*h), x1 + int(0.65*w), y1 + int(0.65*h)],
        "left-eye": [x1 + int(0.15*w), y1 + int(0.25*h), x1 + int(0.40*w), y1 + int(0.45*h)],
        "right-eye": [x1 + int(0.60*w), y1 + int(0.25*h), x1 + int(0.85*w), y1 + int(0.45*h)],
        "mouth": [x1 + int(0.30*w), y1 + int(0.65*h), x1 + int(0.70*w), y1 + int(0.90*h)],
        "left-cheek": [x1 + int(0.05*w), y1 + int(0.40*h), x1 + int(0.35*w), y1 + int(0.70*h)],
        "right-cheek": [x1 + int(0.65*w), y1 + int(0.40*h), x1 + int(0.95*w), y1 + int(0.70*h)],
        "chin": [x1 + int(0.30*w), y1 + int(0.80*h), x1 + int(0.70*w), y2],
    }


def detect_acne_in_api(
    image_bgr: np.ndarray,
    step1_context: Optional[Dict[str, Any]] = None,
    conf: float = 0.25,
    iou: float = 0.45,
    imgsz: int = 1024,
    use_sahi: bool = True,
    tile_size: int = 640,
    tile_overlap: float = 0.20,
    merge_iou: float = 0.50,
    standard_pred: bool = False,
) -> Dict[str, Any]:
    if image_bgr is None or image_bgr.size == 0:
        raise ValueError("Ảnh đầu vào rỗng hoặc không hợp lệ.")

    model_path = find_acne_model()
    acne_detections = []

    if use_sahi:
        try:
            from sahi import AutoDetectionModel
            from sahi.predict import get_sliced_prediction
        except ImportError as error:
            logger.warning("Không tìm thấy SAHI; fallback YOLO toàn ảnh.")
            use_sahi = False

        if use_sahi:
            detection_model = AutoDetectionModel.from_pretrained(
                model_type="ultralytics",
                model_path=str(model_path),
                confidence_threshold=conf,
                device="cpu",
                image_size=imgsz,
            )
            result = get_sliced_prediction(
                image=image_bgr[:, :, ::-1],
                detection_model=detection_model,
                slice_height=tile_size,
                slice_width=tile_size,
                overlap_height_ratio=tile_overlap,
                overlap_width_ratio=tile_overlap,
                perform_standard_pred=standard_pred,
                postprocess_type="GREEDYNMM",
                postprocess_match_metric="IOS",
                postprocess_match_threshold=merge_iou,
                postprocess_class_agnostic=False,
                verbose=0,
            )
            for prediction in result.object_prediction_list:
                bbox = prediction.bbox
                x1, y1, x2, y2 = map(int, (bbox.minx, bbox.miny, bbox.maxx, bbox.maxy))
                acne_detections.append({
                    "bbox": [x1, y1, x2, y2],
                    "confidence": float(prediction.score.value),
                    "label": str(prediction.category.name),
                })

    if not use_sahi:
        model = get_acne_model()
        results = model.predict(
            source=image_bgr,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            save=False,
            verbose=False,
        )
        for result in results:
            if result.boxes is None:
                continue
            for box in result.boxes:
                x1, y1, x2, y2 = map(int, box.xyxy[0].detach().cpu().numpy().tolist())
                cls_id = int(box.cls[0].detach().cpu().item())
                confidence = float(box.conf[0].detach().cpu().item())
                acne_detections.append({
                    "bbox": [x1, y1, x2, y2],
                    "confidence": confidence,
                    "label": str(model.names.get(cls_id, cls_id)),
                })

    height, width = image_bgr.shape[:2]
    face_region_model = get_face_region_model()
    face_results = face_region_model.predict(
        source=image_bgr,
        conf=0.25,
        iou=0.45,
        imgsz=640,
        save=False,
        verbose=False,
    )

    face_regions = []
    if face_results and face_results[0].boxes:
        for box in face_results[0].boxes:
            x1, y1, x2, y2 = map(int, box.xyxy[0].detach().cpu().numpy().tolist())
            class_id = int(box.cls[0].detach().cpu().item())
            name = FACE_REGION_NAMES.get(class_id, f"region_{class_id}")
            face_regions.append({
                "name": name,
                "bbox": [
                    max(0, x1),
                    max(0, y1),
                    min(width, x2),
                    min(height, y2),
                ],
            })

    region_boxes = {
        region["name"]: region["bbox"]
        for region in face_regions
    }
    region_acne_counts = {name: 0 for name in region_boxes}
    detections = []
    for acne in acne_detections:
        ax1, ay1, ax2, ay2 = acne["bbox"]
        cx = (ax1 + ax2) // 2
        cy = (ay1 + ay2) // 2
        region_name = None
        for name, box in region_boxes.items():
            rx1, ry1, rx2, ry2 = box
            if rx1 <= cx <= rx2 and ry1 <= cy <= ry2:
                region_acne_counts[name] += 1
                region_name = name
                break
        detections.append({**acne, "region": region_name})

    region_severity = {
        name: get_acne_severity(count)
        for name, count in region_acne_counts.items()
    }
    total_acne = len(acne_detections)
    overall_severity = get_acne_severity(total_acne)

    annotated = image_bgr.copy()
    for region in face_regions:
        rx1, ry1, rx2, ry2 = region["bbox"]
        cv2.rectangle(annotated, (rx1, ry1), (rx2, ry2), (0, 255, 0), 2)
        cv2.putText(
            annotated,
            region["name"],
            (rx1, max(15, ry1 - 5)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (0, 255, 0),
            1,
        )
    for acne in acne_detections:
        x1, y1, x2, y2 = acne["bbox"]
        cv2.rectangle(annotated, (x1, y1), (x2, y2), (255, 0, 0), 1)

    region_images = []
    face_regions_output = []
    for region in face_regions:
        name = region["name"]
        x1, y1, x2, y2 = region["bbox"]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(width, x2), min(height, y2)
        face_regions_output.append({"name": name, "bbox": [x1, y1, x2, y2]})
        cropped = image_bgr[y1:y2, x1:x2]
        if cropped.size == 0:
            continue
        for acne in acne_detections:
            ax1, ay1, ax2, ay2 = acne["bbox"]
            if ax1 >= x1 and ax2 <= x2 and ay1 >= y1 and ay2 <= y2:
                cx1, cy1 = ax1 - x1, ay1 - y1
                cx2, cy2 = ax2 - x1, ay2 - y1
                cv2.rectangle(cropped, (cx1, cy1), (cx2, cy2), (255, 0, 0), 1)
        ok, cropped_buffer = cv2.imencode(".jpg", cropped)
        if ok:
            region_images.append({
                "name": name,
                "image": "data:image/jpeg;base64," + base64.b64encode(cropped_buffer).decode("utf-8"),
                "acne_count": region_acne_counts[name],
                "severity": region_severity[name],
            })

    regions = {
        name: {
            "count": region_acne_counts[name],
            "severity": region_severity[name],
            "detections": [acne for acne in detections if acne.get("region") == name],
        }
        for name in region_boxes
    }

    return {
        "success": True,
        "annotated_image": encode_annotated_image(annotated),
        "region_images": region_images,
        "face_regions": face_regions_output,
        "acne_detections": acne_detections,
        "detections": detections,
        "region_acne_counts": region_acne_counts,
        "region_severity": region_severity,
        "total_acne": total_acne,
        "regions": regions,
        "severity": overall_severity,
        "overall_severity": overall_severity,
        "model": str(model_path),
        "face_context_used": bool(step1_context),
    }


@app.on_event("startup")
def startup_event():
    global pipeline, acne_model, face_region_model
    pipeline = UnifacePipeline.get_instance()
    acne_model = get_acne_model()
    face_region_model = get_face_region_model()


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "uniface-step1-api", "device": "cpu"}


@app.post("/api/v1/step1/analyze")
async def analyze_face(
    file: UploadFile = File(...),
    include_debug: bool = Query(False, description="Bật cờ để trả về debug chi tiết (landmarks, face dict...)"),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File tải lên phải là định dạng hình ảnh.")

    try:
        contents = await file.read()
        nparr = np.frombuffer(contents, np.uint8)
        image_bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image_bgr is None:
            raise HTTPException(status_code=400, detail="Không thể giải mã hình ảnh từ file tải lên.")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi đọc file ảnh: {str(e)}")

    try:
        result: FaceAnalysisResult = pipeline.analyze_image(image_bgr, include_debug=include_debug)
        raw_payload = result.__dict__
        ndarray_paths = find_ndarray_paths(raw_payload)
        if ndarray_paths:
            logger.warning("UniFace payload còn np.ndarray trước JSON: %s", ", ".join(ndarray_paths))
        else:
            logger.info("UniFace payload không còn np.ndarray trước JSON.")
        safe_payload = to_json_safe(raw_payload)
        return JSONResponse(content=safe_payload)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý hệ thống uniface: {str(e)}")

@app.post("/api/v1/step2/detect-acne")
async def detect_acne(
    file: UploadFile = File(...),
    step1_context: str = Form(default=""),
    conf: float = Query(0.15, ge=0.01, le=1.0),
    iou: float = Query(0.45, ge=0.01, le=1.0),
    imgsz: int = Query(1024, ge=32, le=4096),
    use_sahi: bool = Query(True),
    tile_size: int = Query(640, ge=32, le=4096),
    tile_overlap: float = Query(0.20, ge=0.0, le=0.9),
    merge_iou: float = Query(0.50, ge=0.01, le=1.0),
    standard_pred: bool = Query(False),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File tải lên phải là định dạng hình ảnh.")

    try:
        contents = await file.read()
        nparr = np.frombuffer(contents, np.uint8)
        image_bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image_bgr is None:
            raise HTTPException(status_code=400, detail="Không thể giải mã hình ảnh từ file tải lên.")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi đọc file ảnh: {str(e)}")

    try:
        parsed_context = json.loads(step1_context) if step1_context else None
    except json.JSONDecodeError:
        parsed_context = None
        logger.warning("Bo qua step1_context khong hop le trong endpoint Step 2.")

    try:
        raw_payload = detect_acne_in_api(
            image_bgr=image_bgr,
            step1_context=parsed_context,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            use_sahi=use_sahi,
            tile_size=tile_size,
            tile_overlap=tile_overlap,
            merge_iou=merge_iou,
            standard_pred=standard_pred,
        )
        ndarray_paths = find_ndarray_paths(raw_payload)
        if ndarray_paths:
            logger.warning("Step2 payload còn np.ndarray trước JSON: %s", ", ".join(ndarray_paths))
        return JSONResponse(content=to_json_safe(raw_payload))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Loi xu ly nhan dien mun: {str(e)}")



if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api_step1:app", host="0.0.0.0", port=8000, reload=True)
