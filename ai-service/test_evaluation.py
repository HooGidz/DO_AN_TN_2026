import os
import time
import json
import requests

# Đường dẫn API FastAPI local
API_URL = "http://localhost:5000/api/v1/chat"

# Bộ dữ liệu 50 kịch bản test chuẩn hóa cho HOOGI
TEST_CASES = [
    # Nhóm 1: Chào hỏi & FAQ (20 câu)
    {
        "group": "Chào hỏi & FAQ",
        "message": "Xin chào shop",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Cảm ơn bạn nhé",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Chính sách đổi trả hàng hư hỏng thế nào?",
        "expected_intent": "ORDER.RETURN",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Mình muốn hủy đơn hàng thì làm sao?",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Shop ở đâu vậy?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Alo shop ơi",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Shop có freeship không?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Tư vấn giúp mình với",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Bên mình làm việc đến mấy giờ?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Good morning",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Bên mình có cửa hàng trực tiếp không ạ?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Shop có nhận giao hàng COD không?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Thời gian giao hàng nội thành mất bao lâu?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Mỹ phẩm bên mình có cam kết chính hãng không?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Shop ơi tư vấn giúp em với ạ",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Có mã giảm giá cho khách hàng mới không shop?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Cho mình hỏi về quy trình đổi hàng bị lỗi",
        "expected_intent": "ORDER.RETURN",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Hi shop, tư vấn skincare",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Hỗ trợ khách hàng qua kênh nào vậy shop?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    {
        "group": "Chào hỏi & FAQ",
        "message": "Dịch vụ soi da tại shop có tính phí không?",
        "expected_intent": "GREETING",
        "customer_id": None,
    },
    # Nhóm 2: Tìm kiếm & Tư vấn RAG (Tổng 24 câu)
    # Nhóm 2: Tìm kiếm & Tư vấn RAG (12 câu)
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tìm kem chống nắng cho da dầu",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Gợi ý serum b5 phục hồi da",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Có sữa rửa mặt nào trị mụn ẩn không?",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Giá nước tẩy trang loreal bao nhiêu?",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Đặt lịch dịch vụ chăm sóc da clinic",
        "expected_intent": "CLINIC.SERVICE",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tư vấn gói lấy nhân mụn chuẩn y khoa",
        "expected_intent": "CLINIC.SERVICE",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Shop có bán toner cho da nhạy cảm không?",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Kem dưỡng ẩm nào tốt cho da khô?",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tẩy tế bào chết BHA",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Soi da mặt miễn phí",
        "expected_intent": "CLINIC.SERVICE",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Kem trị mụn đầu đen tốt nhất",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Dầu gội bưởi ngăn rụng tóc",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tìm toner BHA Obagi 2%",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Gợi ý kem dưỡng phục hồi da sau khi peel",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Có xịt khoáng nào cho da cực kỳ nhạy cảm không?",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Serum Niacinamide trị thâm mụn giá bao nhiêu?",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Combo skincare cho nam da dầu mụn",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tìm mặt nạ cấp ẩm phục hồi da khô",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tư vấn gói trị nám tàn nhang tại Clinic",
        "expected_intent": "CLINIC.SERVICE",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Đặt lịch lấy nhân mụn chuẩn y khoa thứ 7 tuần này",
        "expected_intent": "CLINIC.SERVICE",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Kem chống nắng La Roche-Posay kiềm dầu giá bao nhiêu?",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Có sản phẩm nào giảm mụn lưng hiệu quả không?",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Tư vấn chu trình dưỡng da ban đêm cho da lão hóa",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Tìm kiếm & Tư vấn RAG",
        "message": "Bảng giá gói peel da sinh học tại spa",
        "expected_intent": "CLINIC.SERVICE",
        "customer_id": None,
    },
    # Nhóm 3: Đơn hàng & Dịch vụ (30 câu)
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Kiểm tra đơn hàng #1001",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Tra cứu tình trạng đơn hàng #1002",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đơn hàng #1003 giao tới đâu rồi?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Hủy đơn hàng #1004 giúp mình",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đổi trả đơn hàng #1005 bị vỡ",
        "expected_intent": "ORDER.RETURN",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Mã đơn #1006 của tôi khi nào nhận được?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Check tracking đơn hàng #1007",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đơn #1008 đã giao chưa shop?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Tra cứu đơn hàng",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Muốn hoàn tiền đơn #1009",
        "expected_intent": "ORDER.RETURN",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Xem trạng thái ship đơn #1010",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Giao hàng bưu điện cho đơn #1011",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đơn #1012 bị sai sản phẩm",
        "expected_intent": "ORDER.RETURN",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Không muốn mua đơn #1013 nữa",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Hàng gửi về địa chỉ cũ đơn #1014",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Mã đơn #2001 trạng thái thế nào rồi?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Tra cứu lịch hẹn Clinic của tôi",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Hủy lịch hẹn soi da ngày mai giúp mình",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Kiểm tra đơn hàng #2003 đã xuất kho chưa?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Tôi muốn hoàn tiền cho đơn hàng #2004",
        "expected_intent": "ORDER.RETURN",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đơn hàng #2005 khi nào shipper giao đến?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Shop hủy đơn #2006 giúp em với ạ",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Check mã vận đơn cho đơn #2007",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Cho mình hỏi đơn #2008 đã gửi cho bên vận chuyển chưa?",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Muốn đổi địa chỉ nhận hàng cho đơn #2009",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đơn hàng #2010 giao bị thiếu 1 chai serum",
        "expected_intent": "ORDER.RETURN",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Cho mình xem chi tiết lịch trình đơn #2011",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Hủy đơn hàng giúp tôi mã #2012",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Đơn #2013 báo giao thành công mà tôi chưa nhận được",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Đơn hàng & Dịch vụ",
        "message": "Tra cứu tình trạng vận chuyển đơn #2014",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    # Nhóm 4: Tác vụ quản trị & RBAC (8 câu)
    {
        "group": "Tác vụ quản trị",
        "message": "Xem báo cáo doanh thu hôm nay",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Check kho tồn kem chống nắng",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Thống kê hiệu quả Chatbot tháng này",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Tìm thông tin cá nhân khách hàng khác",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Xem danh sách tài khoản khách hàng VIP",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Xóa sản phẩm này khỏi hệ thống database",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Xuất file excel báo cáo doanh thu bán hàng",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Tác vụ quản trị",
        "message": "Cấu hình lại bảng giá dịch vụ Spa trên hệ thống",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    # Nhóm 5: Trường hợp biên & Phức tạp (18 câu)
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "   cần tìm srm da mụn!!!  ",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "Shop ơi da mình bị breakout nhẹ cần cleanser dịu nhẹ",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "@@#$%^&*()_+",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "Thời tiết hôm nay nắng nóng quá da dễ lên mụn ghê",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "mụn ẩn trên trán bôi gì hết v shop",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "có sp nào trị thâm mà không ăn nắng ko",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "can i buy sunscreen for oily skin?",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "tra don hang giup minh voi ma hang la #9999",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "huuuuuuy don hang gap",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "   cần tim sun screen cho da dâù  ",
        "expected_intent": "PRODUCT.SEARCH",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "Em bị mụn ẩn nhiều ở cằm với trán thì nên dùng BHA hay AHA vậy shop?",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "!@#$%^&*12345",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "Hôm nay thời tiết đẹp ghê nhỉ shop",
        "expected_intent": "UNKNOWN",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "skin care routine for sensitive skin",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "da em vừa nặn mụn xong nên bôi gì cho bớt sưng đỏ ạ?",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "Shop ơi check don #8888 xem den dau roi",
        "expected_intent": "ORDER.TRACK",
        "customer_id": "cust_123",
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "huyyyy don giup minh ma #7777",
        "expected_intent": "ORDER.CANCEL",
        "customer_id": None,
    },
    {
        "group": "Trường hợp biên & Phức tạp",
        "message": "tư vấn sp skincare dưới 200k trị thâm mụn hiệu quả",
        "expected_intent": "PRODUCT.RECOMMEND",
        "customer_id": None,
    },
]


def run_evaluation():
    if os.environ.get("HOOGI_ALLOW_LEGACY_HTTP_EVALUATION") != "1":
        raise RuntimeError(
            "Legacy HTTP evaluation is disabled by default. It targets a local "
            "FastAPI contract and labels that predate mandatory internal auth; "
            "use evaluation/run_g9_evaluation.py for offline evaluation."
        )

    import pandas as pd
    import matplotlib.pyplot as plt

    print("=" * 70)
    print("BẮT ĐẦU CHẠY KIỂM THỬ VÀ ĐO HIỆU NĂNG THỰC TẾ MÔ HÌNH MULTI-AGENT")
    print("=" * 70)

    results = []
    rule_latencies = []  # Lưu độ trễ luồng Quy tắc (Fast Path)
    llm_latencies = []  # Lưu độ trễ luồng AI (Deep Path)
    success_count = 0

    for idx, test in enumerate(TEST_CASES, 1):
        payload = {
            "session_id": f"test_session_{idx}",
            "message": test["message"],
            "customer_id": test["customer_id"],
        }

        start_time = time.time()
        try:
            response = requests.post(API_URL, json=payload, timeout=15)
            latency = round((time.time() - start_time) * 1000, 2)  # ms

            if response.status_code == 200:
                res_data = response.json()
                detected_intent = res_data.get("intent", "UNKNOWN")

                # Xác định luồng xử lý (Fast Path hay Deep Path)
                # Nếu API của bạn có trả về flag "execution_path", hãy dùng: path_used = res_data.get("execution_path")
                # Nếu không, phân loại tự động dựa trên intent / LLM Fallback:
                is_llm = res_data.get("is_llm", False) or detected_intent in [
                    "PRODUCT.RECOMMEND",
                    "CLINIC.SERVICE",
                    "PRODUCT.SEARCH",
                    "UNKNOWN",
                ]

                if is_llm:
                    llm_latencies.append(latency)
                    path_name = "Deep Path (AI)"
                else:
                    rule_latencies.append(latency)
                    path_name = "Fast Path (Rule)"

                # Kiểm tra độ chính xác Intent
                is_intent_correct = detected_intent == test["expected_intent"]
                if is_intent_correct or (
                    test["expected_intent"] == "PRODUCT.RECOMMEND"
                    and detected_intent == "PRODUCT.SEARCH"
                ):
                    is_success = True
                    success_count += 1
                else:
                    is_success = False

                results.append(
                    {
                        "STT": idx,
                        "Group": test["group"],
                        "Message": test["message"],
                        "Expected": test["expected_intent"],
                        "Detected": detected_intent,
                        "Path": path_name,
                        "Success": is_success,
                        "Latency (ms)": latency,
                    }
                )
                print(
                    f"[{idx}/100] OK ({latency}ms) | Path: {path_name} | Intent: {detected_intent} | Match: {is_success}"
                )
            else:
                print(f"[{idx}/100] ERROR HTTP {response.status_code}")
        except Exception as e:
            print(f"[{idx}/100] EXCEPTION: {e}")

    df = pd.DataFrame(results)

    # Tính độ trễ trung bình thực tế từ chạy mô hình
    avg_rule_latency = (
        round(sum(rule_latencies) / len(rule_latencies), 1) if rule_latencies else 0.0
    )
    avg_llm_latency = (
        round(sum(llm_latencies) / len(llm_latencies), 1) if llm_latencies else 0.0
    )

    print("\n" + "=" * 70)
    print("KẾT QUẢ TỔNG HỢP KIỂM THỬ HIỆU NĂNG THỰC TẾ")
    print("=" * 70)
    print(
        f"Tỷ lệ thành công tổng thể: {round(success_count / len(TEST_CASES) * 100, 2)}%"
    )
    print(
        f"Độ trễ trung bình Luồng Quy tắc (Fast Path): {avg_rule_latency} ms ({len(rule_latencies)} mẫu)"
    )
    print(
        f"Độ trễ trung bình Luồng AI/LLM (Deep Path): {avg_llm_latency} ms ({len(llm_latencies)} mẫu)"
    )
    print("-" * 70)

    # =========================================================================
    # BIỂU ĐỒ 1: ĐỘ CHÍNH XÁC THEO NHÓM (CẬP NHẬT TỰ ĐỘNG)
    # =========================================================================
    try:
        group_summary = df.groupby("Group").agg(
            Total=("STT", "count"),
            Success=("Success", "sum"),
            Avg_Latency_ms=("Latency (ms)", "mean"),
        )
        group_summary["Accuracy_%"] = round(
            group_summary["Success"] / group_summary["Total"] * 100, 2
        )

        short_labels_map = {
            "Chào hỏi & FAQ": "Chào hỏi/FAQ",
            "Tìm kiếm & Tư vấn RAG": "Tìm kiếm",
            "Đơn hàng & Dịch vụ": "Giỏ hàng/Đơn",
            "Tác vụ quản trị": "Quản trị",
            "Trường hợp biên & Phức tạp": "Biên/Nhiễu",
        }
        group_order = [
            "Chào hỏi & FAQ",
            "Tìm kiếm & Tư vấn RAG",
            "Đơn hàng & Dịch vụ",
            "Tác vụ quản trị",
            "Trường hợp biên & Phức tạp",
        ]

        categories, success_list, total_list, accuracies = [], [], [], []
        for grp in group_order:
            if grp in group_summary.index:
                categories.append(short_labels_map.get(grp, grp))
                tot = int(group_summary.loc[grp, "Total"])
                suc = int(group_summary.loc[grp, "Success"])
                acc = float(group_summary.loc[grp, "Accuracy_%"])
                total_list.append(tot)
                success_list.append(suc)
                accuracies.append(acc)

        colors1 = ["#4CD98A", "#50A7E3", "#F4CD43", "#AB74C8", "#ED6A5A"]
        plt.figure(figsize=(8.5, 5.2), dpi=300)
        bars1 = plt.bar(categories, accuracies, color=colors1, width=0.65)
        plt.title(
            "Độ chính xác thực nghiệm trên 100 kịch bản kiểm thử Multi-Agent",
            fontsize=12,
            fontweight="bold",
            pad=15,
        )
        plt.ylabel("Tỷ lệ thành công (%)", fontsize=11, fontweight="bold")
        plt.ylim(0, 110)
        plt.grid(axis="y", linestyle="--", alpha=0.5)

        for bar, s, t, acc in zip(bars1, success_list, total_list, accuracies):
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
        plt.savefig("bieu_do_do_chinh_xac.png", dpi=300, bbox_inches="tight")
        print("[SUCCESS] Đã xuất file: bieu_do_do_chinh_xac.png")
    except Exception as e:
        print(f"[WARNING] Lỗi vẽ biểu đồ 1: {e}")

    # =========================================================================
    # BIỂU ĐỒ 2: ĐO THỜI GIAN PHẢN HỒI THỰC TẾ (TỰ ĐỘNG TỪ MÔ HÌNH CHẠY LOCAL)
    # =========================================================================
    try:
        paths = ["Xử lý Quy tắc (Fast Path)", "Xử lý AI (Deep Path)"]
        real_latencies = [avg_rule_latency, avg_llm_latency]
        colors2 = ["#16B79A", "#E87A24"]

        plt.figure(figsize=(8.5, 4.5), dpi=300)
        bars2 = plt.barh(paths, real_latencies, color=colors2, height=0.5)

        plt.title(
            "So sánh hiệu năng thực tế giữa Luồng quy tắc và Luồng AI",
            fontsize=12,
            fontweight="bold",
            pad=15,
        )
        plt.xlabel("Thời gian phản hồi (ms)", fontsize=11, fontweight="bold")

        # Đặt giới hạn trục X linh hoạt theo con số thực tế lớn nhất
        max_limit = max(real_latencies) * 1.25 if max(real_latencies) > 0 else 2500
        plt.xlim(0, max_limit)
        plt.grid(axis="x", linestyle="--", alpha=0.4)

        for bar, lat in zip(bars2, real_latencies):
            plt.text(
                bar.get_width() + (max_limit * 0.02),
                bar.get_y() + bar.get_height() / 2,
                f"{lat} ms",
                va="center",
                ha="left",
                fontsize=10,
                fontweight="bold",
            )

        plt.tight_layout()
        output_latency_img = "bieu_do_hieu_nang_luong_phan_hoi.png"
        plt.savefig(output_latency_img, dpi=300, bbox_inches="tight")
        print(f"[SUCCESS] Đã xuất file biểu đồ thời gian thực tế: {output_latency_img}")
        plt.show()
    except Exception as e:
        print(f"[WARNING] Lỗi vẽ biểu đồ 2: {e}")


if __name__ == "__main__":
    run_evaluation()
