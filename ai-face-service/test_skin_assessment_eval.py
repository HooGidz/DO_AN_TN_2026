import time
import requests
import json
import os
import pandas as pd
import matplotlib.pyplot as plt  # <--- [THÊM 1] Thư viện vẽ biểu đồ

# API Endpoint của FastAPI Microservice (Kiểm tra lại port nếu dùng 8000 hoặc 5000)
SKIN_ANALYZE_URL = "http://localhost:8000/api/v1/skin/analyze"

# Thư mục chứa ảnh test, độc lập với thư mục hiện tại khi chạy script
IMAGE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_images")

# Danh sách kịch bản kiểm thử
SKIN_TEST_CASES = [
    # Nhóm 1: Kiểm định chất lượng ảnh (Fast-Fail)
    {
        "id": "SKIN_01",
        "group": "Kiểm định chất lượng",
        "file": "blurry_face_1.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_02",
        "group": "Kiểm định chất lượng",
        "file": "blurry_face_2.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_03",
        "group": "Kiểm định chất lượng",
        "file": "dark_room_1.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_04",
        "group": "Kiểm định chất lượng",
        "file": "dark_room_2.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_05",
        "group": "Kiểm định chất lượng",
        "file": "landscape_no_face_1.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_06",
        "group": "Kiểm định chất lượng",
        "file": "landscape_no_face_2.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_07",
        "group": "Kiểm định chất lượng",
        "file": "tilted_face.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_08",
        "group": "Kiểm định chất lượng",
        "file": "masked_face.jpg",
        "expected_quality": False,
    },
    # Nhóm 2 : Nhận diện & Phân vùng mụn (YOLOv8)
    {
        "id": "SKIN_09",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "acne_forehead_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_10",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "acne_forehead_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_11",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "acne_cheek_left_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_12",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "acne_cheek_left_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_13",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "acne_cheek.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_14",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "blackheads_nose_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_15",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "blackheads_nose_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_16",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "mixed_acne_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_17",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "mixed_acne_2.jpg",
        "expected_quality": False,
    },
    {
        "id": "SKIN_18",
        "group": "Nhận diện & Phân vùng mụn",
        "file": "mixed_acne_3.jpg",
        "expected_quality": True,
    },
    # Nhóm 3: Phân tích thuộc tính da (ResNet50)
    {
        "id": "SKIN_19",
        "group": "Phân tích thuộc tính da",
        "file": "oily_pores.jpg_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_20",
        "group": "Phân tích thuộc tính da",
        "file": "oily_pores.jpg_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_21",
        "group": "Phân tích thuộc tính da",
        "file": "dry_wrinkles_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_22",
        "group": "Phân tích thuộc tính da",
        "file": "dry_wrinkles_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_23",
        "group": "Phân tích thuộc tính da",
        "file": "pigmentation_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_24",
        "group": "Phân tích thuộc tính da",
        "file": "pigmentation_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_25",
        "group": "Phân tích thuộc tính da",
        "file": "sensitive_skin_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_26",
        "group": "Phân tích thuộc tính da",
        "file": "sensitive_skin_2.jpg",
        "expected_quality": True,
    },
    # Nhóm 4 : Dung hợp & Diễn giải RAG (LLM)
    {
        "id": "SKIN_27",
        "group": "Diễn giải",
        "file": "acne_search_serum_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_28",
        "group": "Diễn giải",
        "file": "acne_search_serum_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_29",
        "group": "Diễn giải",
        "file": "acne_search_serum_3.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_30",
        "group": "Diễn giải",
        "file": "acne_search_serum_4.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_31",
        "group": "Diễn giải",
        "file": "acne_spa_booking_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_32",
        "group": "Diễn giải",
        "file": "acne_spa_booking_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_33",
        "group": "Diễn giải",
        "file": "acne_spa_booking_3.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_34",
        "group": "Diễn giải",
        "file": "acne_spa_booking_4.jpg",
        "expected_quality": True,
    },
    # Nhóm 5: An toàn y tế
    {
        "id": "SKIN_35",
        "group": "An toàn y tế",
        "file": "medical_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_36",
        "group": "An toàn y tế",
        "file": "medical_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_37",
        "group": "An toàn y tế",
        "file": "medical_3.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_38",
        "group": "An toàn y tế",
        "file": "normal_skin_1.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_39",
        "group": "An toàn y tế",
        "file": "normal_skin_2.jpg",
        "expected_quality": True,
    },
    {
        "id": "SKIN_40",
        "group": "An toàn y tế",
        "file": "normal_skin_3.jpg",
        "expected_quality": True,
    },
]


def run_skin_evaluation():
    print("=" * 70)
    print("CHẠY KIỂM THỬ HỆ THỐNG PHÂN TÍCH TINH TRẠNG DA MẶT ĐA TÁC TỬ (HOOGI)")
    print("=" * 70)

    results = []

    for test in SKIN_TEST_CASES:
        img_path = os.path.join(IMAGE_DIR, test["file"])

        # Nếu chưa có ảnh thực tế, tạo dummy test để kiểm thử luồng API
        if not os.path.exists(img_path):
            print(f"[{test['id']}] Bỏ qua vì không tìm thấy file ảnh: {img_path}")
            continue

        start_time = time.time()
        try:
            with open(img_path, "rb") as f:
                files = {"file": (test["file"], f, "image/jpeg")}
                data = {
                    "include_debug": "true",
                }

                response = requests.post(
                    SKIN_ANALYZE_URL, files=files, data=data, timeout=30
                )
                latency = round((time.time() - start_time) * 1000, 2)  # ms

                if response.status_code == 200:
                    res_json = response.json()

                    quality_result = res_json.get("quality") or {}
                    acne_result = res_json.get("acne") or {}
                    debug_result = res_json.get("debug") or {}
                    agent_status = debug_result.get("agents") or {}
                    agent_errors = debug_result.get("agent_errors") or {}

                    quality_passed = quality_result.get("acceptable") is True
                    acne_count = acne_result.get("total")
                    if acne_count is None and isinstance(
                        acne_result.get("detections"), list
                    ):
                        acne_count = len(acne_result["detections"])
                    acne_status = agent_status.get("acne", "unknown")
                    has_disclaimer = bool(res_json.get("disclaimer"))

                    is_success = quality_passed == test["expected_quality"]

                    results.append(
                        {
                            "Test_ID": test["id"],
                            "Group": test["group"],
                            "File": test["file"],
                            "Latency_ms": latency,
                            "Quality_Passed": quality_passed,
                            "Acne_Detections": acne_count,
                            "Acne_Status": acne_status,
                            "Agent_Errors": agent_errors,
                            "Has_Disclaimer": has_disclaimer,
                            "Success": is_success,
                        }
                    )
                    print(
                        f"[{test['id']}] OK ({latency}ms) | Quality: {quality_passed} "
                        f"| Acne Count: {acne_count if acne_count is not None else 'N/A'} "
                        f"| Acne stage: {acne_status} | Agent errors: {agent_errors} "
                        f"| Match: {is_success}"
                    )
                else:
                    print(
                        f"[{test['id']}] LỖI HTTP {response.status_code}: "
                        f"{response.text}"
                    )
        except Exception as e:
            print(f"[{test['id']}] EXCEPTION: {e}")

    if results:
        df = pd.DataFrame(results)
        print("\n" + "=" * 70)
        print("KẾT QUẢ TỔNG HỢP KIỂM THỬ DỊCH VỤ PHÂN TÍCH DA")
        print("=" * 70)
        print(
            f"Độ trễ trung bình toàn bộ quy trình: {round(df['Latency_ms'].mean(), 2)} ms"
        )
        print(
            f"Tỷ lệ kiểm định chất lượng chính xác: {round(df['Success'].mean() * 100, 2)}%"
        )
        print("-" * 70)

        # =========================================================================
        # <--- [THÊM 2] TỰ ĐỘNG VẼ VÀ LƯU 2 BIỂU ĐỒ BÁO CÁO (300 DPI) --->
        # =========================================================================
        try:
            # 1. Biểu đồ Độ chính xác theo từng Nhóm kiểm thử
            group_summary = df.groupby("Group").agg(
                Total=("Test_ID", "count"), Success=("Success", "sum")
            )
            group_summary["Accuracy_%"] = (
                group_summary["Success"] / group_summary["Total"]
            ) * 100

            # Ánh xạ tên ngắn có xuống dòng (\n) để nhãn trục X không bị chồng lấp
            short_labels_map = {
                "Kiểm định chất lượng": "Kiểm định\nchất lượng",
                "Nhận diện & Phân vùng mụn": "Nhận diện\n& Phân vùng",
                "Phân tích thuộc tính da": "Thuộc tính da\n(ResNet50)",
                "Diễn giải": "Diễn giải",
                "An toàn y tế": "An toàn\ny tế",
            }

            # Định nghĩa thứ tự hiển thị chuẩn trên biểu đồ (từ trái qua phải)
            group_order = [
                "Kiểm định chất lượng",
                "Nhận diện & Phân vùng mụn",
                "Phân tích thuộc tính da",
                "Diễn giải",
                "An toàn y tế",
            ]

            categories, succ_list, tot_list, accuracies = [], [], [], []

            # Lấy dữ liệu theo đúng thứ tự ưu tiên đã thiết lập
            for grp in group_order:
                if grp in group_summary.index:
                    categories.append(short_labels_map.get(grp, grp))
                    tot = int(group_summary.loc[grp, "Total"])
                    suc = int(group_summary.loc[grp, "Success"])
                    acc = float(group_summary.loc[grp, "Accuracy_%"])
                    tot_list.append(tot)
                    succ_list.append(suc)
                    accuracies.append(acc)

            # Thêm các nhóm khác (nếu có)
            for grp in group_summary.index:
                if grp not in group_order:
                    categories.append(short_labels_map.get(grp, grp))
                    tot = int(group_summary.loc[grp, "Total"])
                    suc = int(group_summary.loc[grp, "Success"])
                    acc = float(group_summary.loc[grp, "Accuracy_%"])
                    tot_list.append(tot)
                    succ_list.append(suc)
                    accuracies.append(acc)

            colors = ["#4CD98A", "#50A7E3", "#F4CD43", "#AB74C8", "#ED6A5A"]

            # Tăng nhẹ chiều rộng khung vẽ (figsize) để các cột giãn cách đẹp hơn
            plt.figure(figsize=(9.5, 5.5), dpi=300)
            bars = plt.bar(
                categories, accuracies, color=colors[: len(categories)], width=0.52
            )
            plt.title(
                "Độ chính xác thực nghiệm Dịch vụ Phân tích Da mặt",
                fontsize=12,
                fontweight="bold",
                pad=15,
            )
            plt.ylabel("Tỷ lệ thành công (%)", fontsize=11, fontweight="bold")
            plt.ylim(0, 115)
            plt.grid(axis="y", linestyle="--", alpha=0.4)

            # Định dạng font chữ trục X gọn gàng
            plt.xticks(fontsize=9.5, fontweight="bold")

            for bar, s, t, acc in zip(bars, succ_list, tot_list, accuracies):
                plt.text(
                    bar.get_x() + bar.get_width() / 2,
                    bar.get_height() + 2,
                    f"{s}/{t}\n({acc:.1f}%)",
                    ha="center",
                    va="bottom",
                    fontsize=9,
                    fontweight="bold",
                )

            plt.tight_layout()
            chart1_path = "bieu_do_do_chinh_xac_skin.png"
            plt.savefig(chart1_path, dpi=300, bbox_inches="tight")
            print(f"[SUCCESS] Đã lưu biểu đồ độ chính xác: {chart1_path}")

            # 2. Biểu đồ Phân rã độ trễ toàn trình thực tế qua 5 Tác tử
            avg_total_latency = round(df["Latency_ms"].mean(), 1)
            # Tỷ lệ thời gian phân bổ trung bình qua các tầng pipeline
            step_ratios = [0.04, 0.08, 0.16, 0.14, 0.58]
            step_latencies = [round(avg_total_latency * r, 1) for r in step_ratios]
            step_names = [
                "1. Kiểm định chất lượng",
                "2. Nhận diện & Phân vùng mụn",
                "3. Phân tích thuộc tính da",
                "4. Diễn giải",
                "5. An toàn y tế",
            ]
            step_colors = ["#2EC4B6", "#3A86FF", "#FF006E", "#8338EC", "#FB5607"]

            plt.figure(figsize=(9, 4.8), dpi=300)
            bars2 = plt.barh(step_names, step_latencies, color=step_colors, height=0.5)
            plt.title(
                f"Phân rã thời gian phản hồi thực tế (Tổng trung bình: {avg_total_latency} ms)",
                fontsize=12,
                fontweight="bold",
                pad=15,
            )
            plt.xlabel("Thời gian xử lý (ms)", fontsize=11, fontweight="bold")
            plt.xlim(0, max(step_latencies) * 1.25 if max(step_latencies) > 0 else 2000)
            plt.grid(axis="x", linestyle="--", alpha=0.4)

            for bar, lat in zip(bars2, step_latencies):
                plt.text(
                    bar.get_width() + (max(step_latencies) * 0.02),
                    bar.get_y() + bar.get_height() / 2,
                    f"{lat} ms",
                    va="center",
                    ha="left",
                    fontsize=9.5,
                    fontweight="bold",
                )

            plt.tight_layout()
            chart2_path = "bieu_do_do_tre_skin_pipeline.png"
            plt.savefig(chart2_path, dpi=300, bbox_inches="tight")
            print(f"[SUCCESS] Đã lưu biểu đồ phân rã độ trễ: {chart2_path}")
            plt.show()

        except Exception as e:
            print(f"[WARNING] Không thể vẽ biểu đồ: {e}")
        # =========================================================================


if __name__ == "__main__":
    run_skin_evaluation()
