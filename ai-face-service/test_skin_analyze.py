import argparse
from pathlib import Path

from skin_analyzer import SkinAnalyzerService


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_WEIGHTS = (
    BASE_DIR
    / "skin-analysis-project"
    / "models"
    / "skin_analysis_model.pth"
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Test skin analysis model inference on one image."
    )
    parser.add_argument(
        "image",
        nargs="?",
        type=Path,
        help="Image path. Defaults to 17.jpg.",
    )
    parser.add_argument(
        "--weights",
        type=Path,
        default=DEFAULT_WEIGHTS,
        help="Path to the .pth weights file.",
    )
    parser.add_argument(
        "--device",
        default=None,
        help="Inference device, for example cpu or cuda.",
    )
    return parser.parse_args()


def resolve_image(image_arg: Path | None) -> Path:
    if image_arg is not None:
        image_path = image_arg if image_arg.is_absolute() else BASE_DIR / image_arg
    else:
        image_path = BASE_DIR / "17.jpg"

    if not image_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy ảnh test: {image_path}")

    return image_path.resolve()


def main() -> None:
    args = parse_args()
    image_path = resolve_image(args.image)

    try:
        service = SkinAnalyzerService(
            weights_path=args.weights,
            device=args.device,
        )
        scores = service.predict(image_path)
    except (FileNotFoundError, TypeError, ValueError) as exc:
        raise SystemExit(f"Lỗi test model: {exc}") from exc

    print(f"\nDa test anh: {image_path}")
    print(f"Model: {args.weights.resolve()}")
    print(f"Thiet bi: {service.device}")
    print("-" * 58)

    for attribute, score in scores.items():
        print(f"{attribute:<42} : {score:>5.2f} / 5.00")


if __name__ == "__main__":
    main()
