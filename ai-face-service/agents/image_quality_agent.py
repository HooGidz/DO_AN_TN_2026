from collections.abc import Callable
from typing import Any

import cv2
import numpy as np


class ImageQualityAgent:
    MIN_WIDTH = 128
    MIN_HEIGHT = 128
    MIN_BLUR_SCORE = 100.0
    MIN_BRIGHTNESS = 50.0
    MAX_BRIGHTNESS = 205.0

    def __init__(
        self,
        face_detector: Any | Callable[[np.ndarray], Any] | None = None,
    ) -> None:
        if face_detector is None:
            from uniface import RetinaFace

            face_detector = RetinaFace(providers=["CPUExecutionProvider"])
        self.face_detector = face_detector

    def analyze(self, image_bgr: np.ndarray | None) -> dict[str, Any]:
        if not isinstance(image_bgr, np.ndarray) or image_bgr.size == 0:
            return self._invalid_result("Ảnh đầu vào trống hoặc không hợp lệ.")

        if (
            image_bgr.ndim != 3
            or image_bgr.shape[2] != 3
            or image_bgr.dtype != np.uint8
        ):
            return self._invalid_result(
                "Ảnh phải là mảng NumPy BGR 3 kênh với kiểu dữ liệu uint8."
            )

        height, width = image_bgr.shape[:2]
        warnings: list[str] = []

        if width < self.MIN_WIDTH or height < self.MIN_HEIGHT:
            warnings.append(
                f"Kích thước ảnh quá nhỏ; yêu cầu tối thiểu "
                f"{self.MIN_WIDTH}x{self.MIN_HEIGHT} pixel."
            )

        gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
        mean_brightness = float(np.mean(gray))
        if mean_brightness < self.MIN_BRIGHTNESS:
            brightness = "dark"
            warnings.append("Ảnh quá tối.")
        elif mean_brightness > self.MAX_BRIGHTNESS:
            brightness = "bright"
            warnings.append("Ảnh quá sáng.")
        else:
            brightness = "good"

        blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        if blur_score < self.MIN_BLUR_SCORE:
            warnings.append("Ảnh quá mờ.")

        face_detected = self._detect_face(image_bgr)
        if not face_detected:
            warnings.append("Không tìm thấy khuôn mặt nào trong ảnh.")

        technical_quality_acceptable = (
            width >= self.MIN_WIDTH
            and height >= self.MIN_HEIGHT
            and brightness == "good"
            and blur_score >= self.MIN_BLUR_SCORE
        )
        return {
            "acceptable": technical_quality_acceptable and face_detected,
            "technical_quality_acceptable": technical_quality_acceptable,
            "face_detected": face_detected,
            "width": int(width),
            "height": int(height),
            "brightness": brightness,
            "blur_score": blur_score,
            "warnings": warnings,
        }

    def _detect_face(self, image_bgr: np.ndarray) -> bool:
        if hasattr(self.face_detector, "detect"):
            detections = self.face_detector.detect(image_bgr)
        else:
            detections = self.face_detector(image_bgr)

        if detections is None:
            return False
        try:
            return len(detections) > 0
        except TypeError:
            return bool(detections)

    @staticmethod
    def _invalid_result(warning: str) -> dict[str, Any]:
        return {
            "acceptable": False,
            "technical_quality_acceptable": False,
            "face_detected": False,
            "width": 0,
            "height": 0,
            "brightness": "unknown",
            "blur_score": 0.0,
            "warnings": [warning],
        }
