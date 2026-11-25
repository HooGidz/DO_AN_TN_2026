import math
from pathlib import Path
from typing import Any

from skin_analyzer import FEATURE_COLS, SkinAnalyzerService


class SkinAttributeAgent:
    TOP_CONCERN_COUNT = 5

    def __init__(
        self,
        analyzer: SkinAnalyzerService | None = None,
        weights_path: str | Path | None = None,
        device: str | None = None,
    ) -> None:
        if analyzer is None:
            if weights_path is None:
                weights_path = (
                    Path(__file__).resolve().parents[1]
                    / "skin-analysis-project"
                    / "models"
                    / "skin_analysis_model.pth"
                )
            analyzer = SkinAnalyzerService(weights_path=weights_path, device=device)
        self.analyzer = analyzer

    def analyze(self, image_bytes: bytes) -> dict[str, Any]:
        if not isinstance(image_bytes, bytes) or not image_bytes:
            raise ValueError("Dữ liệu ảnh rỗng hoặc không hợp lệ.")

        scores = self.analyzer.predict(image_bytes)
        missing_attributes = [name for name in FEATURE_COLS if name not in scores]
        if missing_attributes:
            raise ValueError(
                "Model không trả đủ thuộc tính: " + ", ".join(missing_attributes)
            )

        attributes = {}
        for name in FEATURE_COLS:
            try:
                score = float(scores[name])
            except (TypeError, ValueError) as error:
                raise ValueError(f"Điểm thuộc tính không hợp lệ: {name}") from error
            if not math.isfinite(score):
                raise ValueError(f"Điểm thuộc tính không hữu hạn: {name}")
            attributes[name] = round(min(5.0, max(0.0, score)), 2)

        top_concerns = sorted(
            enumerate(attributes.items()),
            key=lambda item: (-item[1][1], item[0]),
        )[: self.TOP_CONCERN_COUNT]

        return {
            "attributes": attributes,
            "top_concern_attributes": [
                {"name": name, "score": score}
                for _, (name, score) in top_concerns
            ],
            "scale": "0-5",
        }
