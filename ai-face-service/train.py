import argparse
from pathlib import Path

from ultralytics import YOLO


def parse_args():
    parser = argparse.ArgumentParser(description="Train YOLOv8 acne detection")
    parser.add_argument("--model", default="yolov8s.pt", help="Pretrained model or checkpoint")
    parser.add_argument("--epochs", type=int, default=150)
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--patience", type=int, default=30)
    parser.add_argument("--resume", metavar="LAST_PT", help="Resume from a last.pt checkpoint")
    return parser.parse_args()


def main():
    args = parse_args()
    script_dir = Path(__file__).resolve().parent
    dataset_dir = script_dir / "Acne-detection-1.v1i.yolov8"
    dataset_yaml = dataset_dir / "data.yaml"
    model_path = Path(args.resume) if args.resume else (
        script_dir / args.model if not Path(args.model).is_absolute() else Path(args.model)
    )
    if not model_path.is_absolute():
        model_path = script_dir / model_path

    if not dataset_yaml.is_file():
        raise FileNotFoundError(f"Không tìm thấy data.yaml: {dataset_yaml}")
    if not model_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy pretrained model: {model_path}")

    model = YOLO(str(model_path))
    results = model.train(
        data=str(dataset_yaml),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        patience=args.patience,
        workers=2,
        device=0,
        amp=True,
        cache="disk",
        optimizer="AdamW",
        lr0=0.001,
        lrf=0.01,
        cos_lr=True,
        warmup_epochs=3.0,
        warmup_momentum=0.8,
        close_mosaic=15,
        hsv_h=0.015,
        hsv_s=0.7,
        hsv_v=0.4,
        degrees=10.0,
        translate=0.1,
        scale=0.5,
        shear=2.0,
        perspective=0.0001,
        flipud=0.0,
        fliplr=0.5,
        mosaic=1.0,
        mixup=0.05,
        copy_paste=0.05,
        erasing=0.15,
        project=str(script_dir / "runs" / "detect"),
        name="acne_yolov8s_v2_22_11_2026",
        exist_ok=True,
        seed=42,
        deterministic=True,
        resume=bool(args.resume),
        plots=True,
        save=True,
        save_period=10,
        val=True,
        verbose=True,
    )

    best_model = Path(results.save_dir) / "weights" / "best.pt"
    print(f"Huấn luyện xong. Best checkpoint: {best_model}")

    test_model = YOLO(str(best_model))
    test_metrics = test_model.val(
        data=str(dataset_yaml),
        split="test",
        imgsz=args.imgsz,
        batch=args.batch,
        device=0,
        workers=2,
        plots=True,
    )
    print(
        "Test metrics:",
        f"mAP50={test_metrics.box.map50:.4f}",
        f"mAP50-95={test_metrics.box.map:.4f}",
    )


if __name__ == "__main__":
    main()