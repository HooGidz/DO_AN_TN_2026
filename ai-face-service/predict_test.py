import argparse
from pathlib import Path

from ultralytics import YOLO


def main():
    parser = argparse.ArgumentParser(description="Predict acne regions")
    parser.add_argument("source", nargs="?", default="33.jpg")
    parser.add_argument("--model")
    parser.add_argument("--conf", type=float, default=0.15)
    parser.add_argument("--iou", type=float, default=0.45)
    parser.add_argument("--imgsz", type=int, default=1024)
    args = parser.parse_args()

    script_dir = Path(__file__).resolve().parent
    source = Path(args.source)
    if not source.is_absolute():
        source = script_dir / source

    if args.model:
        model_path = Path(args.model)
    else:
        candidates = [
            script_dir / "runs" / "detect" / "acne_yolov8s_optimized" / "weights" / "best.pt",
            Path(r"C:\Users\Hoang Giap\DO_AN_TN_2026\ai-face-service\runs\detect\acne_yolov8s_optimized\weights\best.pt"),
        ]
        model_path = next((path for path in candidates if path.is_file()), None)

    if model_path is None:
        raise FileNotFoundError("Chưa tìm thấy best.pt. Dùng --model đường-dẫn-tới-best.pt")

    model = YOLO(str(model_path))
    results = model.predict(
        source=str(source),
        conf=args.conf,
        iou=args.iou,
        imgsz=args.imgsz,
        save=True,
    )

    for result in results:
        print("Tổng số vùng phát hiện:", len(result.boxes))
        for box in result.boxes:
            cls_id = int(box.cls[0])
            conf_score = float(box.conf[0])
            cls_name = model.names[cls_id]
            print(f"- {cls_name}: {conf_score:.2f}")


if __name__ == "__main__":
    main()