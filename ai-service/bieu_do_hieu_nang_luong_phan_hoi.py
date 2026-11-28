import matplotlib.pyplot as plt

# Dữ liệu thời gian phản hồi (ms)
paths = ["Xử lý Quy tắc (Fast Path)", "Xử lý AI (Deep Path)"]
latencies = [180, 2100]

# Màu sắc tương ứng với hình mẫu (Xanh ngọc & Cam đỏ)
colors = ["#16B79A", "#E87A24"]

# Khởi tạo khung vẽ
plt.figure(figsize=(8.5, 4.8), dpi=300)
bars = plt.barh(paths, latencies, color=colors, height=0.52)

# Định dạng tiêu đề và các trục
plt.title(
    "So sánh hiệu năng giữa Luồng quy tắc và Luồng AI",
    fontsize=13,
    fontweight="bold",
    pad=15,
)
plt.xlabel("Thời gian phản hồi (ms)", fontsize=11, fontweight="bold")
plt.xlim(0, 2600)
plt.grid(axis="x", linestyle="--", alpha=0.4)

# Thêm nhãn giá trị thời gian (ms) vào bên phải từng cột
for bar, latency in zip(bars, latencies):
    xval = bar.get_width()
    plt.text(
        xval + 40,
        bar.get_y() + bar.get_height() / 2,
        f"{latency} ms",
        va="center",
        ha="left",
        fontsize=10,
        fontweight="bold",
    )

# Tối ưu khoảng cách và lưu file ảnh
plt.tight_layout()
output_path = "bieu_do_hieu_nang_luong_phan_hoi.png"
plt.savefig(output_path, dpi=300, bbox_inches="tight")
print(f"Đã lưu biểu đồ vào: {output_path}")
plt.show()
