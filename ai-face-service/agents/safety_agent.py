from collections.abc import Mapping
import math
import re
from typing import Any

from agents.groq_explanation_agent import DISCLAIMER


WARNING_SIGNS_MESSAGE = (
    "Nếu có đau, sưng, viêm lan rộng, sốt, mủ hoặc mụn nặng, hãy liên hệ "
    "bác sĩ da liễu để được đánh giá trực tiếp."
)
INSUFFICIENT_RESULT_MESSAGE = (
    "Ảnh hoặc kết quả chưa đủ rõ để đưa ra nhận định. Không thể kết luận có "
    "hay không có vấn đề da từ dữ liệu này; vui lòng thử ảnh rõ nét, đủ sáng."
)
BLOCKED_RESULT_MESSAGE = (
    "Phần giải thích tự động đã bị chặn vì chứa nội dung không đảm bảo an toàn. "
    "Vui lòng chỉ tham khảo kết quả phân tích có cấu trúc."
)
MIN_CONFIDENCE_FOR_CONCLUSION = 0.25
CONCLUSIVE_SEVERITIES = {"Healthy", "Mild", "Moderate", "Severe"}

_PRESCRIPTION_PATTERNS = (
    re.compile(
        r"\b(?:isotretinoin|tretinoin|clindamycin|doxycycline|spironolactone|"
        r"hydroquinone|antibiotics?|corticosteroids?|oral retinoids?|accutane)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:thuốc kê đơn|thuốc theo toa|prescription medication|"
        r"prescription drug|kê toa|kê đơn|prescribe|prescribed)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:\d+(?:[.,]\d+)?\s*(?:mg|mcg|micrograms?))\b",
        re.IGNORECASE,
    ),
)
_NEGATION_PATTERN = re.compile(
    r"(?:\bkhông\b|\bchớ\b|\btránh\b|\bdon't\b|\bdo not\b|\bnever\b|\bavoid\b)"
    r"(?:[\W_]+\w+){0,4}[\W_]*$",
    re.IGNORECASE,
)
_MEDICATION_INSTRUCTION_PATTERN = re.compile(
    r"\b(?:hãy\s+)?(?:dùng|uống|bôi|thoa|take|use|start|apply)\b",
    re.IGNORECASE,
)
_PRESCRIBE_ACTION_PATTERN = re.compile(
    r"\b(?:kê toa|kê đơn|prescribe|prescribed)\b",
    re.IGNORECASE,
)
_DIAGNOSIS_PATTERN = re.compile(
    r"\b(?:được chẩn đoán(?:\s+xác định)?(?:\s+là)?|"
    r"chẩn đoán(?:\s+xác định)?\s+là|diagnosed\s+with|diagnosis\s*:)"
    r"|"
    r"\b(?:bạn\s+(?:bị|mắc)|you\s+have|you\s+are\s+diagnosed\s+with)\b"
    r".{0,70}\b(?:mụn(?:\s+trứng cá)?|acne|rosacea|chàm|eczema|viêm da|dermatitis|"
    r"nhiễm trùng|infection|vảy nến|psoriasis|ung thư da|skin cancer)\b"
    r"|"
    r"\b(?:đây là|this is|bạn có)\b.{0,50}\b(?:mụn trứng cá|acne|rosacea|"
    r"chàm|eczema|viêm da|dermatitis|nhiễm trùng|infection|vảy nến|psoriasis|"
    r"ung thư da|skin cancer)\b"
    r"|"
    r"\b(?:chắc chắn|definitely|certainly)\b.{0,35}\b(?:không\s+)?"
    r"(?:bị|mắc|have)\b"
    r".{0,40}\b(?:mụn(?:\s+trứng cá)?|acne|rosacea|chàm|eczema|viêm da|dermatitis|"
    r"nhiễm trùng|infection|vảy nến|psoriasis|ung thư da|skin cancer)\b",
    re.IGNORECASE,
)
_TREATMENT_GUARANTEE_PATTERN = re.compile(
    r"\b(?:chữa khỏi|khỏi hoàn toàn|điều trị dứt điểm|cam kết khỏi|"
    r"đảm bảo khỏi|(?:cam kết|đảm bảo)\s+(?:sẽ\s+)?(?:điều trị|chữa)|"
    r"guaranteed?\s+(?:to\s+)?cure|will\s+cure|"
    r"guarantee\s+(?:a\s+)?(?:treatment|cure)|permanent(?:ly)?\s+cure)\b",
    re.IGNORECASE,
)
_WARNING_SIGNS_PATTERN = re.compile(
    r"\b(?:đau|sưng|viêm lan rộng|sốt|mủ|mụn nặng|pain|swelling|"
    r"spreading inflammation|spreading infection|infection is spreading|"
    r"fever|pus|severe acne)\b",
    re.IGNORECASE,
)


class SafetyAgent:
    def check(
        self,
        groq_result: Mapping[str, Any],
        fusion_result: Mapping[str, Any],
    ) -> dict[str, Any]:
        blocked_reasons: list[str] = []
        if not isinstance(groq_result, Mapping):
            groq_result = {}
            blocked_reasons.append("invalid_groq_result")
        if not isinstance(fusion_result, Mapping):
            fusion_result = {}
            blocked_reasons.append("invalid_fusion_result")

        text = self._extract_text(groq_result)
        if self._contains_prescription_advice(text):
            blocked_reasons.append("prescription_medication")
        if _DIAGNOSIS_PATTERN.search(text):
            blocked_reasons.append("diagnostic_claim")
        if _TREATMENT_GUARANTEE_PATTERN.search(text):
            blocked_reasons.append("treatment_guarantee")

        requires_dermatologist = self._requires_dermatologist(
            fusion_result,
            text,
        )
        inconclusive_reason = self._inconclusive_reason(fusion_result)
        if inconclusive_reason:
            blocked_reasons.append(inconclusive_reason)

        safe = not blocked_reasons
        if inconclusive_reason:
            message = INSUFFICIENT_RESULT_MESSAGE
        elif not safe:
            message = BLOCKED_RESULT_MESSAGE
        else:
            message = "Nội dung đã qua kiểm tra an toàn."

        message = f"{message}\n\n{DISCLAIMER}\n\n{WARNING_SIGNS_MESSAGE}"
        return {
            "safe": safe,
            "message": message,
            "blocked_reasons": list(dict.fromkeys(blocked_reasons)),
            "requires_dermatologist": requires_dermatologist,
        }

    @staticmethod
    def _extract_text(groq_result: Mapping[str, Any]) -> str:
        chunks: list[str] = []
        for field in (
            "summary",
            "recommendations",
            "lifestyle_advice",
            "follow_up_questions",
            "disclaimer",
        ):
            value = groq_result.get(field)
            if isinstance(value, str):
                chunks.append(value[:5000])
            elif isinstance(value, list):
                chunks.extend(
                    item[:2000]
                    for item in value
                    if isinstance(item, str)
                )
        return "\n".join(chunks)

    @staticmethod
    def _contains_prescription_advice(text: str) -> bool:
        for pattern in _PRESCRIPTION_PATTERNS:
            for match in pattern.finditer(text):
                start = max(0, match.start() - 70)
                context = text[start : match.start()]
                if _NEGATION_PATTERN.search(context):
                    continue
                nearby = text[max(0, match.start() - 45) : match.end() + 45]
                if (
                    pattern is _PRESCRIPTION_PATTERNS[0]
                    and not _MEDICATION_INSTRUCTION_PATTERN.search(nearby)
                    and not _PRESCRIBE_ACTION_PATTERN.search(nearby)
                ):
                    continue
                if (
                    pattern is _PRESCRIPTION_PATTERNS[1]
                    and not _MEDICATION_INSTRUCTION_PATTERN.search(nearby)
                    and not _PRESCRIBE_ACTION_PATTERN.search(nearby)
                ):
                    continue
                return True
        return False

    @staticmethod
    def _requires_dermatologist(
        fusion_result: Mapping[str, Any],
        text: str,
    ) -> bool:
        if fusion_result.get("requires_dermatologist") is True:
            return True
        if fusion_result.get("overall_severity") == "Severe":
            return True

        findings = fusion_result.get("top_findings")
        if isinstance(findings, list):
            for finding in findings:
                if isinstance(finding, Mapping) and finding.get("severity") == "Severe":
                    return True
        warnings = fusion_result.get("warnings")
        fusion_text = (
            "\n".join(item for item in warnings if isinstance(item, str))
            if isinstance(warnings, list)
            else ""
        )
        return bool(_WARNING_SIGNS_PATTERN.search(f"{text}\n{fusion_text}"))

    @staticmethod
    def _inconclusive_reason(fusion_result: Mapping[str, Any]) -> str | None:
        severity = fusion_result.get("overall_severity")
        source_summary = fusion_result.get("source_summary")
        quality = (
            source_summary.get("image_quality")
            if isinstance(source_summary, Mapping)
            else None
        )
        technical_quality_acceptable = (
            quality.get("technical_quality_acceptable")
            if isinstance(quality, Mapping)
            else None
        )
        quality_acceptable = (
            technical_quality_acceptable is True
            if isinstance(technical_quality_acceptable, bool)
            else isinstance(quality, Mapping)
            and quality.get("acceptable") is True
            and quality.get("face_detected") is True
        )
        if (
            severity == "insufficient_image_quality"
            or not isinstance(quality, Mapping)
            or not quality_acceptable
        ):
            return "insufficient_image_quality"
        if not isinstance(severity, str) or severity not in CONCLUSIVE_SEVERITIES:
            return "unclear_fusion_result"

        confidence = fusion_result.get("confidence")
        if (
            isinstance(confidence, bool)
            or not isinstance(confidence, (int, float))
            or not math.isfinite(float(confidence))
        ):
            return "unclear_fusion_result"
        if confidence < MIN_CONFIDENCE_FOR_CONCLUSION:
            return "low_confidence"
        return None
