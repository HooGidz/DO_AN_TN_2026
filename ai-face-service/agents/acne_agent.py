import math
from collections.abc import Mapping, Sequence
from typing import Any


REGION_NAMES = (
    "forehead",
    "between-eyes",
    "nose",
    "left-eye",
    "right-eye",
    "mouth",
    "left-cheek",
    "right-cheek",
    "chin",
)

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

SEVERITY_THRESHOLDS = {
    "mild": (1, 3),
    "moderate": (4, 6),
    "severe": (7, None),
}

_REGION_ALIASES = {
    "fore_head": "forehead",
    "between_eyes": "between-eyes",
    "left_eye": "left-eye",
    "right_eye": "right-eye",
    "left_cheek": "left-cheek",
    "right_cheek": "right-cheek",
}


class AcneAgent:
    def analyze(
        self,
        acne_detections: Sequence[Mapping[str, Any]],
        face_regions: Sequence[Mapping[str, Any]] | None = None,
        step1_context: Mapping[str, Any] | None = None,
        image_size: tuple[int, int] | None = None,
        legacy_bbox_mapping: bool = False,
    ) -> dict[str, Any]:
        normalized_raw = [self._normalize_detection(detection) for detection in acne_detections]
        region_boxes = self._normalize_face_regions(face_regions or [], image_size)

        if not region_boxes and legacy_bbox_mapping and step1_context:
            region_boxes = self._legacy_region_boxes(step1_context, image_size)

        counts = {name: 0 for name in REGION_NAMES}
        detections = []
        for detection in normalized_raw:
            x1, y1, x2, y2 = detection["bbox"]
            center_x = (x1 + x2) / 2.0
            center_y = (y1 + y2) / 2.0
            region_name = self._find_region(center_x, center_y, region_boxes)
            if region_name is not None:
                counts[region_name] += 1
            detections.append({**detection, "region": region_name})

        region_severity = {
            name: self.severity_for_count(count)
            for name, count in counts.items()
        }
        total = len(normalized_raw)
        confidences = [detection["confidence"] for detection in normalized_raw]
        model_confidence = (
            sum(confidences) / len(confidences) if confidences else 0.0
        )
        regions = {
            name: {
                "count": counts[name],
                "severity": region_severity[name],
                "detections": [
                    detection
                    for detection in detections
                    if detection["region"] == name
                ],
            }
            for name in REGION_NAMES
        }
        overall_severity = self.severity_for_count(total)

        return {
            "total": total,
            "overall_severity": overall_severity,
            "regions": regions,
            "detections": detections,
            "model_confidence": float(model_confidence),
            # Legacy response fields consumed by the existing frontend.
            "acne_detections": normalized_raw,
            "region_acne_counts": counts,
            "region_severity": region_severity,
            "total_acne": total,
            "severity": overall_severity,
        }

    @staticmethod
    def severity_for_count(count: int) -> str:
        if count <= 0:
            return "Healthy"
        if count <= SEVERITY_THRESHOLDS["mild"][1]:
            return "Mild"
        if count <= SEVERITY_THRESHOLDS["moderate"][1]:
            return "Moderate"
        return "Severe"

    @staticmethod
    def normalize_region_name(name: Any) -> str | None:
        if not isinstance(name, str):
            return None
        normalized = name.strip().lower()
        normalized = _REGION_ALIASES.get(normalized, normalized)
        return normalized if normalized in REGION_NAMES else None

    @staticmethod
    def _normalize_detection(detection: Mapping[str, Any]) -> dict[str, Any]:
        bbox = detection.get("bbox")
        if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
            raise ValueError("Mỗi detection phải có bbox gồm đúng 4 tọa độ.")

        try:
            coordinates = [float(value) for value in bbox]
        except (TypeError, ValueError) as error:
            raise ValueError("Tọa độ bbox phải là số hữu hạn.") from error
        if not all(math.isfinite(value) for value in coordinates):
            raise ValueError("Tọa độ bbox phải là số hữu hạn.")

        try:
            confidence = float(detection.get("confidence", 0.0))
        except (TypeError, ValueError):
            confidence = 0.0
        if not math.isfinite(confidence):
            confidence = 0.0
        confidence = min(1.0, max(0.0, confidence))

        return {
            "bbox": [int(round(value)) for value in coordinates],
            "confidence": confidence,
            "label": str(detection.get("label", "acne")),
        }

    @classmethod
    def _normalize_face_regions(
        cls,
        face_regions: Sequence[Mapping[str, Any]],
        image_size: tuple[int, int] | None,
    ) -> dict[str, list[float]]:
        boxes: dict[str, list[float]] = {}
        for region in face_regions:
            name = cls.normalize_region_name(region.get("name"))
            bbox = region.get("bbox")
            if name is None or not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
                continue
            try:
                coordinates = [float(value) for value in bbox]
            except (TypeError, ValueError):
                continue
            if not all(math.isfinite(value) for value in coordinates):
                continue

            if image_size is not None:
                height, width = image_size
                coordinates[0] = min(width, max(0.0, coordinates[0]))
                coordinates[2] = min(width, max(0.0, coordinates[2]))
                coordinates[1] = min(height, max(0.0, coordinates[1]))
                coordinates[3] = min(height, max(0.0, coordinates[3]))
            if coordinates[2] > coordinates[0] and coordinates[3] > coordinates[1]:
                boxes[name] = coordinates
        return boxes

    @staticmethod
    def _legacy_region_boxes(
        step1_context: Mapping[str, Any],
        image_size: tuple[int, int] | None,
    ) -> dict[str, list[float]]:
        face_bbox = step1_context.get("bbox")
        if not isinstance(face_bbox, (list, tuple)) or len(face_bbox) < 4:
            return {}
        try:
            x1, y1, x2, y2 = [float(value) for value in face_bbox[:4]]
        except (TypeError, ValueError):
            return {}
        if not all(math.isfinite(value) for value in (x1, y1, x2, y2)):
            return {}

        if image_size is not None:
            height, width = image_size
            x1, x2 = min(width, max(0.0, x1)), min(width, max(0.0, x2))
            y1, y2 = min(height, max(0.0, y1)), min(height, max(0.0, y2))
        width, height = x2 - x1, y2 - y1
        if width <= 0 or height <= 0:
            return {}

        return {
            "forehead": [x1 + 0.20 * width, y1, x1 + 0.80 * width, y1 + 0.25 * height],
            "between-eyes": [x1 + 0.40 * width, y1 + 0.25 * height, x1 + 0.60 * width, y1 + 0.40 * height],
            "nose": [x1 + 0.35 * width, y1 + 0.35 * height, x1 + 0.65 * width, y1 + 0.65 * height],
            "left-eye": [x1 + 0.15 * width, y1 + 0.25 * height, x1 + 0.40 * width, y1 + 0.45 * height],
            "right-eye": [x1 + 0.60 * width, y1 + 0.25 * height, x1 + 0.85 * width, y1 + 0.45 * height],
            "mouth": [x1 + 0.30 * width, y1 + 0.65 * height, x1 + 0.70 * width, y1 + 0.90 * height],
            "left-cheek": [x1 + 0.05 * width, y1 + 0.40 * height, x1 + 0.35 * width, y1 + 0.70 * height],
            "right-cheek": [x1 + 0.65 * width, y1 + 0.40 * height, x1 + 0.95 * width, y1 + 0.70 * height],
            "chin": [x1 + 0.30 * width, y1 + 0.80 * height, x1 + 0.70 * width, y2],
        }

    @staticmethod
    def _find_region(
        center_x: float,
        center_y: float,
        region_boxes: Mapping[str, list[float]],
    ) -> str | None:
        for name, (x1, y1, x2, y2) in region_boxes.items():
            if x1 <= center_x <= x2 and y1 <= center_y <= y2:
                return name
        return None
