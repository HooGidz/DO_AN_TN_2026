import argparse
from pathlib import Path

import cv2
from ultralytics import YOLO


def find_model(script_dir, model_argument):
    if model_argument:
        model_path = Path(model_argument)
        if not model_path.is_absolute():
            model_path = script_dir / model_path
        return model_path

    candidates = [
        script_dir / "runs" / "detect" / "acne_yolov8s_v2_22_11_2026" / "weights" / "best.pt",
        script_dir / "yolov8s.pt",
        script_dir / "yolov8n.pt",
    ]
    return next((path for path in candidates if path.is_file()), None)


def predict_with_sahi(model_path, source, args):
    try:
        from sahi import AutoDetectionModel
        from sahi.predict import get_sliced_prediction
    except ImportError as error:
        raise RuntimeError(
            "Chưa cài thư viện SAHI. Cài bằng: pip install sahi"
        ) from error

    if not source.is_file():
        raise FileNotFoundError(f"Không tìm thấy ảnh: {source}")

    image_bgr = cv2.imread(str(source))
    if image_bgr is None:
        raise ValueError(f"Không thể đọc ảnh: {source}")

    detection_model = AutoDetectionModel.from_pretrained(
        model_type="ultralytics",
        model_path=str(model_path),
        confidence_threshold=args.conf,
        device=args.device,
        image_size=args.imgsz,
    )
    result = get_sliced_prediction(
        image=image_bgr[:, :, ::-1],
        detection_model=detection_model,
        slice_height=args.tile_size,
        slice_width=args.tile_size,
        overlap_height_ratio=args.tile_overlap,
        overlap_width_ratio=args.tile_overlap,
        perform_standard_pred=args.standard_pred,
        postprocess_type="GREEDYNMM",
        postprocess_match_metric="IOS",
        postprocess_match_threshold=args.merge_iou,
        postprocess_class_agnostic=False,
        verbose=0,
    )

    annotated = image_bgr.copy()
    predictions = result.object_prediction_list
    for prediction in predictions:
        bbox = prediction.bbox
        x1, y1, x2, y2 = map(
            int,
            (bbox.minx, bbox.miny, bbox.maxx, bbox.maxy),
        )
        confidence = float(prediction.score.value)
        class_name = prediction.category.name
        cv2.rectangle(annotated, (x1, y1), (x2, y2), (255, 0, 0), 1)
        # cv2.putText(
        #     annotated,
        #     f"{class_name} {confidence:.2f}",
        #     (x1, max(20, y1 - 8)),
        #     cv2.FONT_HERSHEY_SIMPLEX,
        #     0.55,
        #     (255, 0, 0),
        #     1,
        # )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(args.output), annotated)
    print(f"Đã lưu ảnh SAHI dự đoán: {args.output}")
    print(f"Tổng số vùng phát hiện: {len(predictions)}")
    for prediction in predictions:
        print(
            f"- {prediction.category.name}: "
            f"{float(prediction.score.value):.3f}"
        )


def predict_whole_image(model_path, source, args):
    model = YOLO(str(model_path))
    results = model.predict(
        source=str(source),
        conf=args.conf,
        iou=args.iou,
        imgsz=args.imgsz,
        save=True,
        project=str(args.output.parent),
        name=args.output.stem,
        exist_ok=True,
    )

    for result in results:
        print("Tổng số vùng phát hiện:", len(result.boxes))
        for box in result.boxes:
            cls_id = int(box.cls[0])
            conf_score = float(box.conf[0])
            cls_name = model.names[cls_id]
            print(f"- {cls_name}: {conf_score:.2f}")


def main():
    parser = argparse.ArgumentParser(description="Predict acne regions")
    parser.add_argument("source", nargs="?", default="45.jpg")
    parser.add_argument("--model")
    parser.add_argument("--conf", type=float, default=0.15)
    parser.add_argument("--iou", type=float, default=0.45)
    parser.add_argument("--imgsz", type=int, default=1024)
    parser.add_argument(
        "--no-sahi",
        action="store_true",
        help="Chạy YOLO trực tiếp trên toàn ảnh thay vì SAHI",
    )
    parser.add_argument("--tile-size", type=int, default=640)
    parser.add_argument(
        "--tile-overlap",
        type=float,
        default=0.20,
        help="Tỷ lệ chồng lấp giữa các tile, ví dụ 0.20",
    )
    parser.add_argument(
        "--merge-iou",
        type=float,
        default=0.50,
        help="Ngưỡng hợp nhất box trùng nhau sau khi chạy SAHI",
    )
    parser.add_argument(
        "--standard-pred",
        action="store_true",
        help="Kết hợp thêm dự đoán trên toàn ảnh với dự đoán từng tile",
    )
    parser.add_argument("--device", default="cpu")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("acne_prediction_sahi1.jpg"),
        help="Đường dẫn ảnh kết quả",
    )
    args = parser.parse_args()

    script_dir = Path(__file__).resolve().parent
    source = Path(args.source)
    if not source.is_absolute():
        source = script_dir / source
    if not args.output.is_absolute():
        args.output = script_dir / args.output

    model_path = find_model(script_dir, args.model)

    if model_path is None:
        raise FileNotFoundError("Chưa tìm thấy best.pt. Dùng --model đường-dẫn-tới-best.pt")
    if not model_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy model: {model_path}")

    if args.no_sahi:
        predict_whole_image(model_path, source, args)
    else:
        predict_with_sahi(model_path, source, args)


if __name__ == "__main__":
    main()
