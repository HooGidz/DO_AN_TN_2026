import math
from collections.abc import Mapping
from typing import Any

from skin_analyzer import FEATURE_COLS


SEVERITY_RANK = {
    "Healthy": 0,
    "Mild": 1,
    "Moderate": 2,
    "Severe": 3,
}

ATTRIBUTE_SEVERITY_THRESHOLDS = {
    "mild": 2.0,
    "moderate": 3.0,
    "severe": 4.0,
}

DERMATOLOGIST_WARNING_ATTRIBUTES = (
    "Acne Severity",
    "Skin Irritation",
    "Redness Severity",
)


class FusionAgent:
    def fuse(
        self,
        image_quality: Mapping[str, Any],
        acne: Mapping[str, Any],
        skin_attributes: Mapping[str, Any],
    ) -> dict[str, Any]:
        if not isinstance(image_quality, Mapping):
            raise ValueError("Thiếu kết quả hợp lệ từ Image Quality Agent.")
        if not isinstance(acne, Mapping):
            raise ValueError("Thiếu kết quả hợp lệ từ Acne Agent.")
        if not isinstance(skin_attributes, Mapping):
            raise ValueError("Thiếu kết quả hợp lệ từ Skin Attribute Agent.")

        quality_warnings = self._normalize_warnings(image_quality.get("warnings"))
        technical_quality_acceptable = image_quality.get(
            "technical_quality_acceptable"
        )
        quality_acceptable = (
            technical_quality_acceptable is True
            if isinstance(technical_quality_acceptable, bool)
            else image_quality.get("acceptable") is True
            and image_quality.get("face_detected") is True
        )
        if not quality_acceptable:
            warnings = [
                "Ảnh chưa đạt yêu cầu chất lượng; không thể tổng hợp đáng tin cậy.",
                *quality_warnings,
            ]
            return {
                "overall_severity": "insufficient_image_quality",
                "risk_level": "unknown",
                "confidence": 0.0,
                "top_findings": [],
                "requires_dermatologist": False,
                "warnings": list(dict.fromkeys(warnings)),
                "source_summary": {
                    "image_quality": {
                        "acceptable": False,
                        "technical_quality_acceptable": False,
                        "face_detected": bool(image_quality.get("face_detected", False)),
                    },
                    "acne": {},
                    "skin_attributes": {},
                },
            }

        total, acne_severity, acne_confidence = self._read_acne_result(acne)
        attributes = self._read_attributes(skin_attributes)
        attribute_severities = {
            name: self.attribute_severity(score)
            for name, score in attributes.items()
        }

        warnings = list(quality_warnings)
        if image_quality.get("face_detected") is not True:
            warnings.append(
                "Không phát hiện khuôn mặt; kết quả có thể không phản ánh chính xác vị trí các vùng da."
            )
        warnings.extend(self._check_acne_consistency(total, acne_severity))

        acne_attribute_severity = attribute_severities["Acne Severity"]
        if abs(
            SEVERITY_RANK[acne_severity] - SEVERITY_RANK[acne_attribute_severity]
        ) >= 2:
            warnings.append(
                "YOLO và thuộc tính mức độ mụn đưa ra kết quả khác biệt đáng kể."
            )

        overall_severity = max(
            [acne_severity, *attribute_severities.values()],
            key=SEVERITY_RANK.__getitem__,
        )
        risk_level = self._risk_level(overall_severity)
        top_findings = self._build_top_findings(
            total,
            acne_severity,
            acne.get("regions"),
            attributes,
            attribute_severities,
        )

        severe_warning_signs = sum(
            attributes[name] >= ATTRIBUTE_SEVERITY_THRESHOLDS["severe"]
            for name in DERMATOLOGIST_WARNING_ATTRIBUTES
        )
        requires_dermatologist = (
            overall_severity == "Severe" or severe_warning_signs >= 2
        )
        if requires_dermatologist:
            warnings.append(
                "Nhiều dấu hiệu có điểm cao; cân nhắc trao đổi với bác sĩ da liễu."
            )
        warnings.append(
            "Đây là kết quả phân tích hình ảnh hỗ trợ, không phải chẩn đoán y khoa."
        )
        warnings.append(
            "Confidence là điểm tổng hợp heuristic, chưa được hiệu chuẩn lâm sàng."
        )

        confidence = self._calculate_confidence(
            image_quality,
            acne_confidence,
            warnings,
        )
        if image_quality.get("face_detected") is not True:
            confidence = max(0.0, confidence - 0.2)
        return {
            "overall_severity": overall_severity,
            "risk_level": risk_level,
            "confidence": round(confidence, 2),
            "top_findings": top_findings,
            "requires_dermatologist": requires_dermatologist,
            "warnings": list(dict.fromkeys(warnings)),
            "source_summary": {
                "image_quality": {
                    "acceptable": True,
                    "technical_quality_acceptable": True,
                    "face_detected": bool(image_quality.get("face_detected", False)),
                    "brightness": image_quality.get("brightness", "unknown"),
                    "blur_score": self._optional_finite_float(
                        image_quality.get("blur_score")
                    ),
                },
                "acne": {
                    "total": total,
                    "overall_severity": acne_severity,
                    "model_confidence": round(acne_confidence, 3),
                },
                "skin_attributes": {
                    "attribute_count": len(attributes),
                    "top_attributes": [
                        {"name": name, "score": score}
                        for name, score in sorted(
                            attributes.items(),
                            key=lambda item: (-item[1], FEATURE_COLS.index(item[0])),
                        )[:5]
                    ],
                },
            },
        }

    @staticmethod
    def attribute_severity(score: float) -> str:
        if score >= ATTRIBUTE_SEVERITY_THRESHOLDS["severe"]:
            return "Severe"
        if score >= ATTRIBUTE_SEVERITY_THRESHOLDS["moderate"]:
            return "Moderate"
        if score >= ATTRIBUTE_SEVERITY_THRESHOLDS["mild"]:
            return "Mild"
        return "Healthy"

    @staticmethod
    def _read_acne_result(acne: Mapping[str, Any]) -> tuple[int, str, float]:
        try:
            total = int(acne.get("total", acne.get("total_acne")))
        except (TypeError, ValueError) as error:
            raise ValueError("Acne Agent phải cung cấp total hợp lệ.") from error
        if total < 0:
            raise ValueError("Acne Agent total không được âm.")

        severity = acne.get("overall_severity", acne.get("severity"))
        if severity not in SEVERITY_RANK:
            raise ValueError("Acne Agent overall_severity không hợp lệ.")

        try:
            confidence = float(acne.get("model_confidence", 0.0))
        except (TypeError, ValueError) as error:
            raise ValueError("Acne Agent model_confidence không hợp lệ.") from error
        if not math.isfinite(confidence):
            raise ValueError("Acne Agent model_confidence phải hữu hạn.")
        confidence = min(1.0, max(0.0, confidence))
        return total, severity, confidence

    @staticmethod
    def _read_attributes(skin_attributes: Mapping[str, Any]) -> dict[str, float]:
        raw_attributes = skin_attributes.get("attributes")
        if not isinstance(raw_attributes, Mapping):
            raise ValueError("Skin Attribute Agent phải cung cấp attributes.")

        missing = [name for name in FEATURE_COLS if name not in raw_attributes]
        if missing:
            raise ValueError(
                "Skin Attribute Agent thiếu thuộc tính: " + ", ".join(missing)
            )

        attributes: dict[str, float] = {}
        for name in FEATURE_COLS:
            try:
                score = float(raw_attributes[name])
            except (TypeError, ValueError) as error:
                raise ValueError(f"Điểm thuộc tính không hợp lệ: {name}") from error
            if not math.isfinite(score) or not 0.0 <= score <= 5.0:
                raise ValueError(f"Điểm thuộc tính phải nằm trong 0–5: {name}")
            attributes[name] = score
        return attributes

    @staticmethod
    def _check_acne_consistency(total: int, severity: str) -> list[str]:
        expected = (
            "Healthy"
            if total == 0
            else "Mild"
            if total <= 3
            else "Moderate"
            if total <= 6
            else "Severe"
        )
        if expected != severity:
            return [
                "Số lượng detection và mức độ tổng thể từ Acne Agent không khớp."
            ]
        return []

    @staticmethod
    def _build_top_findings(
        total: int,
        acne_severity: str,
        regions: Any,
        attributes: Mapping[str, float],
        attribute_severities: Mapping[str, str],
    ) -> list[dict[str, Any]]:
        findings: list[dict[str, Any]] = []
        if total:
            affected_regions = []
            if isinstance(regions, Mapping):
                affected_regions = [
                    str(name)
                    for name, data in regions.items()
                    if isinstance(data, Mapping) and data.get("count", 0) > 0
                ]
            findings.append(
                {
                    "source": "acne_agent",
                    "name": "Mụn được phát hiện",
                    "severity": acne_severity,
                    "count": total,
                    "regions": affected_regions,
                }
            )

        ranked_attributes = sorted(
            attributes.items(),
            key=lambda item: (-item[1], FEATURE_COLS.index(item[0])),
        )
        for name, score in ranked_attributes:
            if score < ATTRIBUTE_SEVERITY_THRESHOLDS["mild"]:
                continue
            findings.append(
                {
                    "source": "skin_attribute_agent",
                    "name": name,
                    "severity": attribute_severities[name],
                    "score": score,
                }
            )
            if len(findings) == 5:
                break
        return findings

    @staticmethod
    def _calculate_confidence(
        image_quality: Mapping[str, Any],
        acne_confidence: float,
        warnings: list[str],
    ) -> float:
        blur_score = FusionAgent._optional_finite_float(
            image_quality.get("blur_score")
        )
        blur_confidence = 0.7
        if blur_score is not None:
            blur_confidence = 0.65 + 0.35 * min(blur_score / 500.0, 1.0)

        has_detections = acne_confidence > 0
        detection_confidence = acne_confidence if has_detections else 0.75
        confidence = 0.65 * blur_confidence + 0.35 * detection_confidence
        if any("khác biệt đáng kể" in warning for warning in warnings):
            confidence -= 0.2
        if any("không khớp" in warning for warning in warnings):
            confidence -= 0.15
        return min(1.0, max(0.0, confidence))

    @staticmethod
    def _risk_level(severity: str) -> str:
        if severity in ("Healthy", "Mild"):
            return "low"
        if severity == "Moderate":
            return "moderate"
        return "high"

    @staticmethod
    def _normalize_warnings(warnings: Any) -> list[str]:
        if not isinstance(warnings, (list, tuple)):
            return []
        return [str(warning) for warning in warnings if warning]

    @staticmethod
    def _optional_finite_float(value: Any) -> float | None:
        try:
            result = float(value)
        except (TypeError, ValueError):
            return None
        return result if math.isfinite(result) else None
