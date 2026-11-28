"""
uniface_step1.py: Module Bước 1 - Tiền xử lý & phân tích khuôn mặt bằng thư viện `uniface` trên CPU.
Thực hiện 5 nhóm tính năng:
1. Face Parsing / Matting (BiSeNet & PPMatting)
2. Facial Landmarks / Face Mesh (FaceMesh 468 points)
3. Face Quality & Head Pose (EDifFIQA & HeadPose)
4. Demographics (FairFace)
5. Face States (FaceAttribNet)
"""

import logging
import math
import base64
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

try:
    import cv2
    import numpy as np
except ImportError as e:
    raise RuntimeError("Vui lòng cài đặt opencv-python và numpy.") from e

from uniface import (
    BiSeNet,
    EDifFIQA,
    FaceAttribNet,
    FaceMesh,
    FairFace,
    HeadPose,
    PPMatting,
    RetinaFace,
)

logger = logging.getLogger("uniface_agent")
logging.basicConfig(level=logging.INFO)


def find_ndarray_paths(obj: Any, path: str = "$") -> List[str]:
    """Trả về đường dẫn đầy đủ tới mọi np.ndarray trong cấu trúc lồng nhau."""
    paths: List[str] = []
    if isinstance(obj, np.ndarray):
        return [f"{path} (shape={obj.shape}, dtype={obj.dtype})"]
    if isinstance(obj, dict):
        for key, value in obj.items():
            paths.extend(find_ndarray_paths(value, f"{path}.{key}"))
    elif isinstance(obj, (list, tuple)):
        for index, value in enumerate(obj):
            paths.extend(find_ndarray_paths(value, f"{path}[{index}]"))
    elif isinstance(obj, set):
        for index, value in enumerate(obj):
            paths.extend(find_ndarray_paths(value, f"{path}{{{index}}}"))
    return paths


def _ndarray_to_json(obj: np.ndarray) -> Any:
    is_2d = obj.ndim == 2
    is_image_3d = obj.ndim == 3 and obj.shape[2] in (1, 3, 4)
    if obj.dtype == np.uint8 and (is_2d or is_image_3d):
        image = obj
    elif np.issubdtype(obj.dtype, np.floating) and (is_2d or is_image_3d):
        finite = np.where(np.isfinite(obj), obj, 0)
        if (
            finite.size > 0
            and float(finite.min()) >= 0.0
            and float(finite.max()) <= 1.0
        ):
            image = np.clip(finite * 255.0, 0, 255).astype(np.uint8)
        else:
            image = np.clip(finite, 0, 255).astype(np.uint8)
    else:
        return obj.tolist()

    encode_image = cv2.imencode(".png", image)[1]
    encoded = base64.b64encode(encode_image.tobytes()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def to_json_safe(obj: Any) -> Any:
    """
    Đệ quy làm sạch/chuẩn hóa dữ liệu trước khi trả JSON:
    - Chuyển np.integer -> int
    - Chuyển np.floating -> float (xử lý an toàn NaN/Inf -> None)
    - Chuyển np.bool_ -> bool
    - Mảng ảnh 2D/3D encode PNG base64; mảng dữ liệu còn lại -> tolist()
    - Xử lý dict, list, tuple, set đệ quy.
    """
    if isinstance(obj, np.integer):
        return int(obj)
    elif isinstance(obj, np.floating):
        val = float(obj)
        if math.isnan(val) or math.isinf(val):
            return None
        return val
    elif isinstance(obj, np.bool_):
        return bool(obj)
    elif isinstance(obj, np.ndarray):
        return _ndarray_to_json(obj)
    elif isinstance(obj, dict):
        return {str(k): to_json_safe(v) for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [to_json_safe(v) for v in obj]
    elif isinstance(obj, set):
        return [to_json_safe(v) for v in obj]
    elif isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return obj
    return obj


# Giữ tên cũ để code hiện tại và tích hợp ngoài không bị gãy.
clean_numpy = to_json_safe


def log_ndarray_paths(payload: Any, context: str) -> None:
    paths = find_ndarray_paths(payload)
    if paths:
        logger.warning(
            "%s có np.ndarray trước khi trả payload: %s", context, ", ".join(paths)
        )
    else:
        logger.info("%s không có np.ndarray trước khi trả payload.", context)


@dataclass
class FaceAnalysisResult:
    valid: bool
    warnings: List[str] = field(default_factory=list)
    face_count: int = 0
    bbox: Optional[List[float]] = None
    confidence: Optional[float] = None
    quality_score: Optional[float] = None
    head_pose: Optional[Dict[str, float]] = None
    demographics: Optional[Dict[str, Any]] = None
    face_states: Optional[Dict[str, Any]] = None
    landmarks: Optional[List[List[float]]] = None
    debug_info: Optional[Dict[str, Any]] = None


class UnifacePipeline:
    _instance = None

    def __init__(self):
        logger.info("Đang khởi tạo các model uniface trên CPU...")
        providers = ["CPUExecutionProvider"]
        self.detector = RetinaFace(providers=providers)
        self.parser = BiSeNet(providers=providers)
        self.matting = PPMatting(providers=providers)
        self.mesher = FaceMesh(providers=providers)
        self.quality_estimator = EDifFIQA(providers=providers)
        self.head_pose_estimator = HeadPose(providers=providers)
        self.demographics_estimator = FairFace(providers=providers)
        self.attrib_estimator = FaceAttribNet(providers=providers)
        logger.info("Khởi tạo tất cả model uniface thành công!")

    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def analyze_image(
        self, image_bgr: np.ndarray, include_debug: bool = False
    ) -> FaceAnalysisResult:
        if image_bgr is None or image_bgr.size == 0:
            result = FaceAnalysisResult(
                valid=False, warnings=["Ảnh đầu vào trống hoặc không hợp lệ."]
            )
            log_ndarray_paths(result.__dict__, "UniFace empty-input branch")
            return result

        # 1. Detect faces
        faces = self.detector.detect(image_bgr)
        if not faces:
            result = FaceAnalysisResult(
                valid=False,
                warnings=["Không tìm thấy khuôn mặt nào trong ảnh."],
                face_count=0,
            )
            log_ndarray_paths(result.__dict__, "UniFace no-face branch")
            return result

        # Lấy khuôn mặt đầu tiên
        face = faces[0]
        warnings = []

        # 2. Demographics & Face States
        try:
            self.demographics_estimator.predict(image_bgr, face)
        except Exception as e:
            logger.warning(f"Lỗi dự đoán demographics: {e}")

        try:
            self.attrib_estimator.predict(image_bgr, face)
        except Exception as e:
            logger.warning(f"Lỗi dự đoán face states: {e}")

        # 3. Quality Assessment
        quality_score = None
        if face.landmarks is not None:
            try:
                q_res = self.quality_estimator.predict(image_bgr, face.landmarks)
                quality_score = float(q_res.score)
                face.quality = quality_score
            except Exception as e:
                logger.warning(f"Lỗi đánh giá chất lượng: {e}")

        # 4. Head Pose Estimation
        head_pose_dict = None
        try:
            x1, y1, x2, y2 = map(int, face.bbox[:4])
            h, w = image_bgr.shape[:2]
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w, x2), min(h, y2)
            if x2 > x1 and y2 > y1:
                face_crop = image_bgr[y1:y2, x1:x2]
                hp_res = self.head_pose_estimator.estimate(face_crop)
                head_pose_dict = {
                    "pitch": float(hp_res.pitch),
                    "yaw": float(hp_res.yaw),
                    "roll": float(hp_res.roll),
                }
        except Exception as e:
            logger.warning(f"Lỗi ước lượng góc đầu: {e}")

        # 5. Face Mesh / Landmarks
        landmarks_list = None
        try:
            mesh_faces = self.mesher.predict(image_bgr, [face])
            if mesh_faces and mesh_faces[0].landmarks is not None:
                landmarks_list = mesh_faces[0].landmarks.tolist()
        except Exception as e:
            logger.warning(f"Lỗi Face Mesh: {e}")

        # Kiểm tra ngưỡng cảnh báo (quality, head pose, mask, sunglasses)
        if quality_score is not None and quality_score < 0.3:
            warnings.append(
                f"Chất lượng ảnh thấp (score: {quality_score:.2f}). Ảnh có thể bị mờ."
            )

        if head_pose_dict is not None:
            if abs(head_pose_dict["yaw"]) > 35.0:
                warnings.append(
                    f"Góc xoay ngang (yaw) quá lớn: {head_pose_dict['yaw']:.1f}°."
                )
            if abs(head_pose_dict["pitch"]) > 30.0:
                warnings.append(
                    f"Góc ngước/cúi (pitch) quá lớn: {head_pose_dict['pitch']:.1f}°."
                )

        mask_score = getattr(face, "mask", 0.0) or 0.0
        sunglasses_score = getattr(face, "sunglasses", 0.0) or 0.0
        eyeglasses_score = getattr(face, "eyeglasses", 0.0) or 0.0

        if mask_score > 0.5:
            warnings.append(
                "Phát hiện đeo khẩu trang, có thể che khuất vùng da mặt dưới."
            )
        if sunglasses_score > 0.5:
            warnings.append("Phát hiện đeo kính râm, che khuất vùng mắt.")

        valid = len(warnings) == 0 or (
            quality_score is not None and quality_score >= 0.2
        )

        demographics = {
            "gender": "Female" if getattr(face, "gender", 0) == 0 else "Male",
            "age_group": getattr(face, "age_group", "unknown"),
            "race": getattr(face, "race", "unknown"),
        }

        face_states = {
            "eyeglasses": (
                float(eyeglasses_score) if eyeglasses_score is not None else 0.0
            ),
            "sunglasses": (
                float(sunglasses_score) if sunglasses_score is not None else 0.0
            ),
            "mask": float(mask_score) if mask_score is not None else 0.0,
            "left_eye_open": float(getattr(face, "left_eye_open", 1.0) or 1.0),
            "right_eye_open": float(getattr(face, "right_eye_open", 1.0) or 1.0),
        }

        debug_info = None
        if include_debug:
            face_dict = face.to_dict() if hasattr(face, "to_dict") else None
            debug_info = {
                "face_dict": clean_numpy(face_dict),
            }

        result = FaceAnalysisResult(
            valid=valid,
            warnings=warnings,
            face_count=len(faces),
            bbox=(
                face.bbox.tolist() if hasattr(face.bbox, "tolist") else list(face.bbox)
            ),
            confidence=float(face.confidence),
            quality_score=quality_score,
            head_pose=head_pose_dict,
            demographics=demographics,
            face_states=face_states,
            landmarks=landmarks_list if include_debug else None,
            debug_info=debug_info,
        )
        log_ndarray_paths(result.__dict__, "UniFace normal branch")
        return result
