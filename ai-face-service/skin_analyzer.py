import io
from pathlib import Path
from collections.abc import Mapping
from typing import Union

from PIL import Image
import torch
import torch.nn as nn
from torchvision import models, transforms

# Thứ tự 18 đặc trưng khớp với notebook gốc (thang điểm gốc 0 - 5)
FEATURE_COLS = [
    "Acne Severity",
    "Blackheads",
    "Whiteheads",
    "Open Pores",
    "Excessive Oil",
    "Skin Irritation",
    "Skin Sensitivity",
    "Redness Severity",
    "Fine Line Around Eyes",
    "Eye Puffiness",
    "Dark Circles Around Eyes",
    "Wrinkles on Forehead",
    "Skin Elasticity (5-not elastic at all)",
    "Dehydration (5-very dehydrated)",
    "Dark Spots",
    "Post-Acne Marks",
    "Uneven Skin",
    "Freckles",
]


class SkinAnalyzerModel(nn.Module):
    def __init__(self, num_features: int = 18, pretrained_backbone: bool = False):
        super().__init__()
        weights = models.ResNet50_Weights.DEFAULT if pretrained_backbone else None
        self.backbone = models.resnet50(weights=weights)

        in_features = self.backbone.fc.in_features
        self.backbone.fc = nn.Identity()

        self.regression_head = nn.Sequential(
            nn.Linear(in_features, 512),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(512, num_features),
            nn.Sigmoid(),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        features = self.backbone(x)
        return self.regression_head(features)


class SkinAnalyzerService:
    def __init__(self, weights_path: Union[str, Path], device: str | None = None):
        weights_path = Path(weights_path)
        if not weights_path.is_absolute():
            weights_path = Path(__file__).resolve().parent / weights_path
        if not weights_path.is_file():
            raise FileNotFoundError(
                f"Không tìm thấy file trọng số model: {weights_path}"
            )

        if device is None:
            self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        else:
            self.device = torch.device(device)

        self.model = SkinAnalyzerModel(num_features=len(FEATURE_COLS), pretrained_backbone=False)
        try:
            checkpoint = torch.load(
                weights_path,
                map_location=self.device,
                weights_only=True,
            )
        except TypeError:
            checkpoint = torch.load(weights_path, map_location=self.device)

        if isinstance(checkpoint, Mapping):
            state_dict = checkpoint.get("state_dict") or checkpoint.get("model_state_dict") or checkpoint
        else:
            raise TypeError("Checkpoint model không chứa state_dict hợp lệ.")

        if not isinstance(state_dict, Mapping):
            raise TypeError("Checkpoint model không chứa state_dict hợp lệ.")
        self.model.load_state_dict(state_dict)
        self.model.to(self.device)
        self.model.eval()

        self.transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])

    def _to_pil(self, image_input: Union[str, Path, bytes, Image.Image]) -> Image.Image:
        if isinstance(image_input, Image.Image):
            return image_input.convert("RGB")
        if isinstance(image_input, (str, Path)):
            try:
                return Image.open(image_input).convert("RGB")
            except (OSError, ValueError) as exc:
                raise ValueError(f"Không thể đọc file ảnh: {exc}") from exc
        if isinstance(image_input, (bytes, bytearray, memoryview)):
            try:
                return Image.open(io.BytesIO(bytes(image_input))).convert("RGB")
            except (OSError, ValueError) as exc:
                raise ValueError("Không thể giải mã dữ liệu ảnh.") from exc
        raise TypeError("Unsupported image input type.")

    @torch.no_grad()
    def predict(self, image_input: Union[str, Path, bytes, Image.Image], decimals: int = 2) -> dict[str, float]:
        image = self._to_pil(image_input)
        tensor = self.transform(image).unsqueeze(0).to(self.device)

        # Output model nằm trong [0, 1], nhân 5 để trả về thang [0, 5] như nhãn gốc
        scores = (self.model(tensor).squeeze(0).detach().cpu() * 5.0).clamp(0.0, 5.0).tolist()
        return {
            col: round(float(score), decimals)
            for col, score in zip(FEATURE_COLS, scores)
        }


if __name__ == "__main__":
    service = SkinAnalyzerService(weights_path="../models/skin_analysis_model.pth")
    result = service.predict("sample_face.jpg")
    for k, v in result.items():
        print(f"{k:<42}: {v:.2f}")