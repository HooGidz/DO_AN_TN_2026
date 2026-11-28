"""
api_step1.py: FastAPI service cho Bước 1 (Tiền xử lý & Phân tích khuôn mặt bằng uniface trên CPU).
Endpoint:
- POST /api/v1/step1/analyze
- POST /api/v1/skin/analyze
- GET /health
"""

import asyncio
import cv2
import numpy as np
import json
import base64
import os
import threading
import time
import uuid
from pathlib import Path
from dotenv import dotenv_values
from ultralytics import YOLO
from fastapi import Body, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from agents.acne_agent import AcneAgent, FACE_REGION_NAMES
from agents.fusion_agent import FusionAgent
from agents.groq_explanation_agent import DISCLAIMER, GroqExplanationAgent
from agents.image_quality_agent import ImageQualityAgent
from agents.safety_agent import SafetyAgent, WARNING_SIGNS_MESSAGE
from agents.skin_attribute_agent import SkinAttributeAgent
from agents.uniface_agent import (
    FaceAnalysisResult,
    UnifacePipeline,
    find_ndarray_paths,
    to_json_safe,
)
import logging

logger = logging.getLogger("api_step1")
MAX_IMAGE_BYTES = 5 * 1024 * 1024
IMAGE_TOO_LARGE_DETAIL = "Dung lượng ảnh tối đa là 5MB."

app = FastAPI(
    title="AI Face Service - Step 1 API (uniface CPU)",
    description=(
        "API phân tích khuôn mặt và pipeline multi-agent đánh giá tình trạng da."
    ),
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
sahi_detection_model = None
image_quality_agent = None
skin_attribute_agent = None
groq_explanation_agent = None
safety_agent = SafetyAgent()
acne_model_lock = threading.Lock()
face_region_model_lock = threading.Lock()
sahi_model_lock = threading.Lock()
acne_inference_lock = threading.Lock()
face_region_inference_lock = threading.Lock()
image_quality_inference_lock = threading.Lock()
skin_attribute_inference_lock = threading.Lock()
acne_agent = AcneAgent()
fusion_agent = FusionAgent()
agent_status = {
    "image_quality": {"ready": False},
    "acne": {"ready": False},
    "skin_attributes": {"ready": False},
    "fusion": {"ready": True},
    "groq": {"ready": False, "configured": False},
    "safety": {"ready": True},
}


def find_acne_model() -> Path:
    base_path = Path(__file__).resolve().parent
    candidates = [
        base_path
        / "runs"
        / "detect"
        / "acne_yolov8s_v2_22_11_2026"
        / "weights"
        / "best.pt",
        base_path / "yolov8s.pt",
        base_path / "yolov8n.pt",
        base_path
        / "runs"
        / "detect"
        / "acne_yolov8s_optimized"
        / "weights"
        / "best.pt",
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


def load_sahi_detection_model():
    global sahi_detection_model
    with sahi_model_lock:
        if sahi_detection_model is not None:
            return sahi_detection_model
        try:
            from sahi import AutoDetectionModel
        except ImportError:
            logger.warning("Không tìm thấy SAHI; dùng YOLO toàn ảnh.")
            return None

        sahi_detection_model = AutoDetectionModel.from_pretrained(
            model_type="ultralytics",
            model_path=str(find_acne_model()),
            model=get_acne_model(),
            confidence_threshold=0.15,
            device="cpu",
            image_size=1024,
        )
    return sahi_detection_model


def load_groq_environment():
    env_files = (
        Path(__file__).resolve().parent / ".env",
        Path(__file__).resolve().parent.parent / "ai-service" / ".env",
    )
    for env_file in env_files:
        if not env_file.is_file():
            continue
        values = dotenv_values(env_file)
        for key in ("GROQ_API_KEY", "GROQ_MODEL"):
            if not os.getenv(key, "").strip() and values.get(key):
                os.environ[key] = values[key].strip()


def encode_annotated_image(image_bgr: np.ndarray) -> str:
    ok, buffer = cv2.imencode(".jpg", image_bgr)
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buffer.tobytes()).decode(
        "ascii"
    )


async def decode_image_upload(file: UploadFile) -> tuple[bytes, np.ndarray]:
    content_type = (file.content_type or "").lower()
    if not content_type.startswith("image/"):
        raise HTTPException(
            status_code=400, detail="File tải lên phải là định dạng hình ảnh."
        )

    contents = await file.read(MAX_IMAGE_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="File ảnh rỗng.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail=IMAGE_TOO_LARGE_DETAIL)

    try:
        image_bgr = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error as exc:
        raise HTTPException(
            status_code=400,
            detail="Không thể giải mã hình ảnh từ file tải lên.",
        ) from exc
    if image_bgr is None:
        raise HTTPException(
            status_code=400, detail="Không thể giải mã hình ảnh từ file tải lên."
        )
    return contents, image_bgr


def detect_acne_in_api(
    image_bgr: np.ndarray,
    step1_context: dict | None = None,
    conf: float = 0.25,
    iou: float = 0.45,
    imgsz: int = 1024,
    use_sahi: bool = True,
    tile_size: int = 640,
    tile_overlap: float = 0.20,
    merge_iou: float = 0.50,
    standard_pred: bool = False,
) -> dict:
    if image_bgr is None or image_bgr.size == 0:
        raise ValueError("Ảnh đầu vào rỗng hoặc không hợp lệ.")

    model_path = find_acne_model()
    acne_detections = []

    if use_sahi:
        try:
            from sahi.predict import get_sliced_prediction
        except ImportError:
            logger.warning("Không tìm thấy SAHI; dùng YOLO toàn ảnh.")
            use_sahi = False

        detection_model = sahi_detection_model
        if detection_model is None:
            logger.warning("SAHI chưa sẵn sàng; dùng YOLO toàn ảnh.")
            use_sahi = False

        if use_sahi:
            with acne_inference_lock:
                detection_model.confidence_threshold = conf
                detection_model.image_size = imgsz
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
                acne_detections.append(
                    {
                        "bbox": [x1, y1, x2, y2],
                        "confidence": float(prediction.score.value),
                        "label": str(prediction.category.name),
                    }
                )

    if not use_sahi:
        model = get_acne_model()
        with acne_inference_lock:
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
                acne_detections.append(
                    {
                        "bbox": [x1, y1, x2, y2],
                        "confidence": confidence,
                        "label": str(model.names.get(cls_id, cls_id)),
                    }
                )

    height, width = image_bgr.shape[:2]
    face_region_model = get_face_region_model()
    with face_region_inference_lock:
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
            name = FACE_REGION_NAMES.get(class_id)
            if name is None:
                logger.warning("Bỏ qua class vùng mặt không hỗ trợ: %s", class_id)
                continue
            face_regions.append(
                {
                    "name": name,
                    "bbox": [
                        max(0, x1),
                        max(0, y1),
                        min(width, x2),
                        min(height, y2),
                    ],
                }
            )

    normalized = acne_agent.analyze(
        acne_detections=acne_detections,
        face_regions=face_regions,
        step1_context=step1_context,
        image_size=(height, width),
    )
    region_acne_counts = normalized["region_acne_counts"]
    region_severity = normalized["region_severity"]
    total_acne = normalized["total"]
    overall_severity = normalized["overall_severity"]
    detections = normalized["detections"]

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
            region_images.append(
                {
                    "name": name,
                    "image": "data:image/jpeg;base64,"
                    + base64.b64encode(cropped_buffer).decode("utf-8"),
                    "acne_count": region_acne_counts[name],
                    "severity": region_severity[name],
                }
            )

    return {
        "success": True,
        "annotated_image": encode_annotated_image(annotated),
        "region_images": region_images,
        "face_regions": face_regions_output,
        "acne_detections": normalized["acne_detections"],
        "detections": detections,
        "region_acne_counts": region_acne_counts,
        "region_severity": region_severity,
        "total_acne": total_acne,
        "regions": normalized["regions"],
        "severity": overall_severity,
        "overall_severity": overall_severity,
        "total": normalized["total"],
        "model_confidence": normalized["model_confidence"],
        "model": str(model_path),
        "face_context_used": bool(step1_context),
    }


@app.on_event("startup")
def startup_event():
    global pipeline, acne_model, face_region_model, image_quality_agent
    global sahi_detection_model, skin_attribute_agent, groq_explanation_agent
    pipeline = None
    acne_model = None
    face_region_model = None
    sahi_detection_model = None
    image_quality_agent = None
    skin_attribute_agent = None
    groq_explanation_agent = None
    agent_status.update(
        {
            "image_quality": {"ready": False},
            "acne": {"ready": False},
            "skin_attributes": {"ready": False},
            "fusion": {"ready": True},
            "groq": {"ready": False, "configured": False},
            "safety": {"ready": True},
        }
    )

    try:
        pipeline = UnifacePipeline.get_instance()
        image_quality_agent = ImageQualityAgent(face_detector=pipeline.detector)
        agent_status["image_quality"] = {"ready": True}
    except Exception as exc:
        logger.exception("Không thể khởi tạo Image Quality Agent.")
        agent_status["image_quality"] = {
            "ready": False,
            "error": type(exc).__name__,
        }

    try:
        skin_attribute_agent = SkinAttributeAgent()
        agent_status["skin_attributes"] = {"ready": True}
    except Exception as exc:
        logger.exception("Không thể khởi tạo Skin Attribute Agent.")
        agent_status["skin_attributes"] = {
            "ready": False,
            "error": type(exc).__name__,
        }

    acne_error = None
    try:
        acne_model = get_acne_model()
    except Exception as exc:
        acne_error = exc
        logger.exception("Không thể khởi tạo YOLO acne model.")
    try:
        face_region_model = get_face_region_model()
    except Exception as exc:
        acne_error = acne_error or exc
        logger.exception("Không thể khởi tạo YOLO face-region model.")
    sahi_error = None
    if acne_model is not None:
        try:
            load_sahi_detection_model()
        except Exception as exc:
            sahi_error = exc
            logger.exception("Không thể khởi tạo adapter SAHI; dùng YOLO toàn ảnh.")
    agent_status["acne"] = {
        "ready": acne_model is not None and face_region_model is not None,
        "sahi_available": sahi_detection_model is not None,
        **({"error": type(acne_error).__name__} if acne_error else {}),
        **({"sahi_error": type(sahi_error).__name__} if sahi_error else {}),
    }

    try:
        load_groq_environment()
        groq_explanation_agent = GroqExplanationAgent()
        agent_status["groq"] = {
            "ready": True,
            "configured": groq_explanation_agent.client is not None,
        }
    except Exception as exc:
        logger.exception("Không thể khởi tạo Groq Explanation Agent.")
        agent_status["groq"] = {
            "ready": False,
            "configured": False,
            "error": type(exc).__name__,
        }


@app.get("/health")
def health_check():
    required_agents = ("image_quality", "acne", "skin_attributes", "fusion", "safety")
    core_ready = all(agent_status[name]["ready"] for name in required_agents)
    all_ready = core_ready and agent_status["groq"].get("configured", False)
    return {
        "status": "healthy" if all_ready else "degraded",
        "service": "uniface-step1-api",
        "device": "cpu",
        "agents": {name: dict(status) for name, status in agent_status.items()},
    }


@app.post("/api/v1/test/image-quality")
async def test_image_quality(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400, detail="File tải lên phải là định dạng hình ảnh."
        )

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="File ảnh rỗng.")
    if image_quality_agent is None:
        raise HTTPException(
            status_code=503, detail="Image Quality Agent chưa sẵn sàng."
        )

    image_bgr = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    if image_bgr is None:
        raise HTTPException(
            status_code=400, detail="Không thể giải mã hình ảnh từ file tải lên."
        )

    with image_quality_inference_lock:
        result = image_quality_agent.analyze(image_bgr)
    return JSONResponse(content=result)


@app.post("/api/v1/test/skin-attributes")
async def test_skin_attributes(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400, detail="File tải lên phải là định dạng hình ảnh."
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="File ảnh rỗng.")
    if skin_attribute_agent is None:
        raise HTTPException(
            status_code=503, detail="Skin Attribute Agent chưa sẵn sàng."
        )

    try:
        with skin_attribute_inference_lock:
            result = skin_attribute_agent.analyze(image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Lỗi chạy Skin Attribute Agent.")
        raise HTTPException(
            status_code=500,
            detail="Lỗi xử lý ảnh bằng Skin Attribute Agent.",
        ) from exc

    return JSONResponse(content=result)


@app.post("/api/v1/test/fusion")
async def test_fusion(payload: dict = Body(...)):
    try:
        result = fusion_agent.fuse(
            image_quality=payload.get("image_quality"),
            acne=payload.get("acne"),
            skin_attributes=payload.get("skin_attributes"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return JSONResponse(content=result)


@app.post("/api/v1/test/groq-explanation")
async def test_groq_explanation(payload: dict = Body(...)):
    if groq_explanation_agent is None:
        raise HTTPException(
            status_code=503,
            detail="Groq Explanation Agent chưa sẵn sàng.",
        )
    groq_result = await groq_explanation_agent.explain(payload)
    # This legacy test route intentionally returns Groq output without safety
    # filtering; /api/v1/skin/analyze runs the Safety Agent.
    # safety_result = safety_agent.check(groq_result, payload)
    #
    # if safety_result["safe"]:
    #     result = dict(groq_result)
    #     result["disclaimer"] = DISCLAIMER
    # else:
    #     result = {
    #         "summary": safety_result["message"].split("\n\n", 1)[0],
    #         "recommendations": [],
    #         "lifestyle_advice": [],
    #         "follow_up_questions": [],
    #         "disclaimer": DISCLAIMER,
    #     }
    #
    # if safety_result["requires_dermatologist"]:
    #     recommendation = (
    #         "Bạn nên trao đổi với bác sĩ da liễu để được đánh giá trực tiếp."
    #     )
    #     if recommendation not in result["recommendations"]:
    #         result["recommendations"].append(recommendation)
    # result["safety"] = safety_result
    return JSONResponse(content=groq_result)


@app.post("/api/v1/skin/analyze")
async def analyze_skin(
    file: UploadFile = File(...),
    include_debug: bool = Form(False),
):
    contents, image_bgr = await decode_image_upload(file)

    required_agents = ("image_quality", "acne", "skin_attributes", "fusion", "safety")
    unavailable_agents = [
        name for name in required_agents if not agent_status[name]["ready"]
    ]
    if unavailable_agents:
        raise HTTPException(
            status_code=503,
            detail={
                "message": "Một hoặc nhiều model phân tích chưa sẵn sàng.",
                "agents": unavailable_agents,
            },
        )

    started_at = time.perf_counter()
    warnings: list[str] = []
    agent_errors: dict[str, str] = {}
    execution_status: dict[str, str] = {}

    try:

        def analyze_quality():
            with image_quality_inference_lock:
                return image_quality_agent.analyze(image_bgr)

        quality_result = await asyncio.to_thread(analyze_quality)
        if not isinstance(quality_result, dict):
            raise TypeError("Image Quality Agent trả dữ liệu không hợp lệ.")
        execution_status["image_quality"] = "completed"
    except Exception as exc:
        logger.exception("Image Quality Agent thất bại trong skin analyze endpoint.")
        agent_errors["image_quality"] = type(exc).__name__
        execution_status["image_quality"] = "failed"
        quality_result = {
            "acceptable": False,
            "technical_quality_acceptable": False,
            "face_detected": False,
            "width": int(image_bgr.shape[1]),
            "height": int(image_bgr.shape[0]),
            "brightness": "unknown",
            "blur_score": 0.0,
            "warnings": ["Không thể đánh giá chất lượng ảnh tự động."],
        }

    quality_warnings = quality_result.get("warnings", [])
    if isinstance(quality_warnings, list):
        warnings.extend(item for item in quality_warnings if isinstance(item, str))
    technical_quality_acceptable = quality_result.get(
        "technical_quality_acceptable"
    )
    quality_acceptable = (
        technical_quality_acceptable is True
        if isinstance(technical_quality_acceptable, bool)
        else quality_result.get("acceptable") is True
    )

    acne_result: dict = {}
    skin_result: dict = {}
    if quality_acceptable:
        try:
            raw_acne_result = await asyncio.to_thread(
                detect_acne_in_api,
                image_bgr=image_bgr,
                conf=0.15,
                iou=0.45,
                imgsz=1024,
                use_sahi=False,
            )
            acne_result = {
                key: raw_acne_result[key]
                for key in (
                    "total",
                    "overall_severity",
                    "regions",
                    "detections",
                    "model_confidence",
                )
            }
            execution_status["acne"] = "completed"
        except Exception as exc:
            logger.exception("Acne Agent thất bại trong skin analyze endpoint.")
            agent_errors["acne"] = type(exc).__name__
            execution_status["acne"] = "failed"
            warnings.append("Không thể hoàn tất bước phát hiện mụn.")

        try:

            def analyze_skin_attributes():
                with skin_attribute_inference_lock:
                    return skin_attribute_agent.analyze(contents)

            skin_result = await asyncio.to_thread(analyze_skin_attributes)
            execution_status["skin_attributes"] = "completed"
        except Exception as exc:
            logger.exception(
                "Skin Attribute Agent thất bại trong skin analyze endpoint."
            )
            agent_errors["skin_attributes"] = type(exc).__name__
            execution_status["skin_attributes"] = "failed"
            warnings.append("Không thể hoàn tất bước phân tích thuộc tính da.")
    else:
        execution_status["acne"] = "skipped_quality_gate"
        execution_status["skin_attributes"] = "skipped_quality_gate"

    try:
        fusion_result = fusion_agent.fuse(
            image_quality=quality_result,
            acne=acne_result,
            skin_attributes=skin_result,
        )
        execution_status["fusion"] = "completed"
    except Exception as exc:
        logger.exception("Fusion Agent thất bại trong skin analyze endpoint.")
        agent_errors["fusion"] = type(exc).__name__
        execution_status["fusion"] = "failed"
        warnings.append("Không thể tổng hợp đáng tin cậy các kết quả phân tích.")
        fusion_result = {
            "overall_severity": "insufficient_image_quality",
            "risk_level": "unknown",
            "confidence": 0.0,
            "top_findings": [],
            "requires_dermatologist": False,
            "warnings": ["Thiếu dữ liệu hợp lệ từ một hoặc nhiều agent."],
            "source_summary": {},
        }

    fusion_warnings = fusion_result.get("warnings", [])
    if isinstance(fusion_warnings, list):
        warnings.extend(item for item in fusion_warnings if isinstance(item, str))
    warnings.append(WARNING_SIGNS_MESSAGE)

    groq_result = {
        "summary": "Hiện chưa thể tạo phần giải thích tự động.",
        "recommendations": [],
        "lifestyle_advice": [],
        "follow_up_questions": [],
        "disclaimer": DISCLAIMER,
        "sources": [],
    }
    if groq_explanation_agent is not None:
        try:
            generated_result = await groq_explanation_agent.explain(fusion_result)
            if (
                not isinstance(generated_result, dict)
                or not isinstance(generated_result.get("summary"), str)
                or not generated_result["summary"].strip()
                or any(
                    not isinstance(generated_result.get(field), list)
                    or not all(
                        isinstance(item, str) for item in generated_result[field]
                    )
                    for field in (
                        "recommendations",
                        "lifestyle_advice",
                        "follow_up_questions",
                    )
                )
                or not isinstance(generated_result.get("sources"), list)
                or not all(
                    isinstance(source, dict)
                    and isinstance(source.get("id"), str)
                    and isinstance(source.get("title"), str)
                    and isinstance(source.get("url"), str)
                    for source in generated_result["sources"]
                )
            ):
                raise TypeError("Groq Explanation Agent trả dữ liệu không hợp lệ.")
            groq_result = generated_result
            normalized_summary = groq_result["summary"].lower()
            has_fallback_summary = (
                "chưa thể tạo" in normalized_summary
                or "chưa có bằng chứng phù hợp" in normalized_summary
            )
            execution_status["groq"] = (
                "fallback_unconfigured"
                if not agent_status["groq"].get("configured")
                else "fallback" if has_fallback_summary else "completed"
            )
            if has_fallback_summary:
                warnings.append(
                    "Groq chưa tạo được phần giải thích; vẫn giữ lại kết quả có cấu trúc."
                )
        except Exception as exc:
            logger.exception(
                "Groq Explanation Agent thất bại trong skin analyze endpoint."
            )
            agent_errors["groq"] = type(exc).__name__
            execution_status["groq"] = "failed"
            warnings.append("Không thể tạo phần giải thích từ Groq.")
    else:
        execution_status["groq"] = "unavailable"
        warnings.append("Groq Explanation Agent chưa sẵn sàng.")

    try:
        safety_result = safety_agent.check(groq_result, fusion_result)
        execution_status["safety"] = "completed"
    except Exception as exc:
        logger.exception("Safety Agent thất bại trong skin analyze endpoint.")
        agent_errors["safety"] = type(exc).__name__
        execution_status["safety"] = "failed"
        warnings.append(
            "Không thể kiểm tra an toàn phần giải thích; đã dùng thông báo dự phòng."
        )
        safety_result = {
            "safe": False,
            "message": "Không thể xác minh an toàn phần giải thích tự động.",
            "blocked_reasons": ["safety_agent_error"],
            "requires_dermatologist": bool(
                fusion_result.get("requires_dermatologist", False)
            ),
        }

    if safety_result["safe"]:
        summary = groq_result["summary"]
        recommendations = list(groq_result.get("recommendations", []))
        follow_up_questions = list(groq_result.get("follow_up_questions", []))
    else:
        summary = safety_result["message"].split("\n\n", 1)[0]
        recommendations = []
        follow_up_questions = []
        warnings.append("Phần giải thích tự động đã được giới hạn bởi bước an toàn.")

    requires_dermatologist = (
        safety_result["requires_dermatologist"]
        or fusion_result.get("requires_dermatologist") is True
    )
    if requires_dermatologist:
        recommendation = (
            "Bạn nên trao đổi với bác sĩ da liễu để được đánh giá trực tiếp."
        )
        if recommendation not in recommendations:
            recommendations.append(recommendation)

    response_payload = {
        "analysis_id": str(uuid.uuid4()),
        "quality": quality_result,
        "skin_attributes": skin_result,
        "acne": acne_result,
        "fusion": fusion_result,
        "summary": summary,
        "recommendations": recommendations,
        "follow_up_questions": follow_up_questions,
        "warnings": list(dict.fromkeys(warnings)),
        "requires_dermatologist": requires_dermatologist,
        "confidence": fusion_result.get("confidence", 0.0),
        "disclaimer": DISCLAIMER,
        "sources": list(groq_result.get("sources", [])),
    }
    if include_debug:
        response_payload["debug"] = {
            "agents": execution_status,
            "agent_errors": agent_errors,
            "processing_ms": round((time.perf_counter() - started_at) * 1000, 2),
        }
    return JSONResponse(content=response_payload)


@app.post("/api/v1/step1/analyze")
async def analyze_face(
    file: UploadFile = File(...),
    include_debug: bool = Query(
        False, description="Bật cờ để trả về debug chi tiết (landmarks, face dict...)"
    ),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400, detail="File tải lên phải là định dạng hình ảnh."
        )

    try:
        contents = await file.read()
        nparr = np.frombuffer(contents, np.uint8)
        image_bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image_bgr is None:
            raise HTTPException(
                status_code=400, detail="Không thể giải mã hình ảnh từ file tải lên."
            )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Lỗi đọc file ảnh: {str(e)}")

    try:
        with image_quality_inference_lock:
            result: FaceAnalysisResult = pipeline.analyze_image(
                image_bgr,
                include_debug=include_debug,
            )
        raw_payload = result.__dict__
        ndarray_paths = find_ndarray_paths(raw_payload)
        if ndarray_paths:
            logger.warning(
                "UniFace payload còn np.ndarray trước JSON: %s",
                ", ".join(ndarray_paths),
            )
        else:
            logger.info("UniFace payload không còn np.ndarray trước JSON.")
        safe_payload = to_json_safe(raw_payload)
        return JSONResponse(content=safe_payload)
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Lỗi xử lý hệ thống uniface: {str(e)}"
        )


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
        raise HTTPException(
            status_code=400, detail="File tải lên phải là định dạng hình ảnh."
        )

    try:
        contents = await file.read()
        nparr = np.frombuffer(contents, np.uint8)
        image_bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image_bgr is None:
            raise HTTPException(
                status_code=400, detail="Không thể giải mã hình ảnh từ file tải lên."
            )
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
            logger.warning(
                "Step2 payload còn np.ndarray trước JSON: %s", ", ".join(ndarray_paths)
            )
        return JSONResponse(content=to_json_safe(raw_payload))
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Loi xu ly nhan dien mun: {str(e)}"
        )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("api_step1:app", host="0.0.0.0", port=8000, reload=True)
