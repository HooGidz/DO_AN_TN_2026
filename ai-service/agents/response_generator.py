import os
import json
import re
import asyncio
from pathlib import Path

# import google.generativeai as genai
from groq import Groq
from dotenv import load_dotenv
from jinja2 import Environment

AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(AI_SERVICE_DIR / ".env")
# GEMINI_API_KEY = (
#     os.getenv("GEMINI_API_KEY")
#     or os.getenv("GOOGLE_API_KEY")
#     or ""
# ).strip()
# GEMINI_MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-3.5-flash").strip()
GROQ_MODEL_NAME = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
# if GEMINI_API_KEY:
#     genai.configure(api_key=GEMINI_API_KEY)

_TEMPLATE_ENV = Environment(autoescape=False, trim_blocks=True, lstrip_blocks=True)
_RESPONSE_TEMPLATES = {
    "return_policy": _TEMPLATE_ENV.from_string(
        "HOOGI hỗ trợ đổi trả trong 7 ngày nếu sản phẩm bị bể vỡ, hư hỏng "
        "hoặc lỗi do vận chuyển. Bạn vui lòng giữ nguyên sản phẩm và bao bì, "
        "chụp ảnh/video làm minh chứng rồi liên hệ CSKH qua Hotline/Zalo "
        "của HOOGI để được hỗ trợ kiểm tra nhé."
    ),
    "cancel_policy": _TEMPLATE_ENV.from_string(
        "HOOGI sẽ hỗ trợ kiểm tra yêu cầu hủy đơn #{{ order_id }}. "
        "Bạn vui lòng liên hệ CSKH qua Hotline/Zalo sớm nhất, vì đơn đã "
        "bàn giao cho đơn vị vận chuyển có thể không hủy được."
    ),
    "order_not_found": _TEMPLATE_ENV.from_string("{{ message }}"),
    "order_tracking": _TEMPLATE_ENV.from_string(
        "📦 **Thông tin đơn hàng #{{ order_id }}**:\n"
        "- Trạng thái: **{{ order_status }}**\n"
        "{% if total_text %}- Tổng tiền: `{{ total_text }} VNĐ`\n{% endif %}"
        "Cảm ơn bạn đã mua hàng tại HOOGI!"
    ),
}


def _render_template(name: str, **context) -> str:
    return _RESPONSE_TEMPLATES[name].render(**context).strip()


def clean_markdown_response(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"^[ \t]*[-*•][ \t]*$", "", text, flags=re.MULTILINE)
    text = re.sub(r"\n\s*\n\s*\n", "\n\n", text)
    return text.strip()


def format_item_list(reply_text: str, items: list) -> str:
    """Make every item a Markdown list entry, including legacy model output."""
    names = [
        item.get("name") or item.get("servicename")
        for item in items
        if isinstance(item, dict) and (item.get("name") or item.get("servicename"))
    ]
    names = list(dict.fromkeys(names))
    formatted = clean_markdown_response(reply_text)
    if not names:
        return formatted

    existing_names = [
        name for name in names if name.casefold() in formatted.casefold()
    ]
    if not existing_names:
        product_list = "\n".join(f"- {name}" for name in names)
        intro = "Sản phẩm phù hợp hiện có tại cửa hàng:"
        return clean_markdown_response(
            f"{formatted}\n\n{intro}\n{product_list}"
        )

    for name in sorted(existing_names, key=len, reverse=True):
        formatted = re.sub(
            re.escape(name),
            lambda match: f"\n- {match.group(0)}",
            formatted,
            count=1,
            flags=re.IGNORECASE,
        )

    missing_names = [name for name in names if name not in existing_names]
    if missing_names:
        product_list = "\n".join(f"- {name}" for name in missing_names)
        formatted += f"\n\nSản phẩm phù hợp khác:\n{product_list}"

    return clean_markdown_response(
        formatted.replace(", \n- ", "\n- ").replace(",\n- ", "\n- ")
    )


async def call_llm_with_fallback(system_prompt: str, user_message: str) -> str:
    # full_prompt = f"{system_prompt}\n\nTin nhắn người dùng: {user_message}"
    #
    # try:
    #     gemini_key = (
    #         os.getenv("GEMINI_API_KEY")
    #         or os.getenv("GOOGLE_API_KEY")
    #         or GEMINI_API_KEY
    #     ).strip()
    #     if gemini_key:
    #         genai.configure(api_key=gemini_key)
    #         model = genai.GenerativeModel(GEMINI_MODEL_NAME)
    #         response = await model.generate_content_async(full_prompt)
    #         if response and response.text:
    #             print("[LLM Info] Đã xử lý thành công qua Gemini API.")
    #             return clean_markdown_response(response.text)
    #         raise RuntimeError("Gemini trả về nội dung rỗng.")
    #     raise ValueError("Chưa cấu hình GEMINI_API_KEY hoặc GOOGLE_API_KEY.")
    # except Exception as gemini_error:
    #     print(f"[LLM Warning] Gemini API gặp lỗi hoặc dính Rate Limit (429): {gemini_error}")
    #     print("[LLM Info] Tự động kích hoạt Groq Fallback Engine...")
    try:
        groq_key = os.getenv("GROQ_API_KEY", "").strip()
        if not groq_key:
            raise ValueError("Chưa cấu hình GROQ_API_KEY trong file .env")

        client = Groq(api_key=groq_key)
        completion = await asyncio.to_thread(
            client.chat.completions.create,
            model=GROQ_MODEL_NAME,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message},
            ],
            temperature=0.7,
            max_tokens=1024,
        )
        reply = completion.choices[0].message.content if completion.choices else None
        if not reply:
            raise RuntimeError("Groq trả về nội dung rỗng.")
        print(f"[LLM Info] Đã xử lý thành công qua Groq API ({GROQ_MODEL_NAME}).")
        return clean_markdown_response(reply)
    except Exception as groq_error:
        print(f"[LLM Error] Groq API gặp lỗi: {groq_error}")
        return ""


class ResponseGenerator:
    def __init__(self):
        if os.getenv("GROQ_API_KEY", "").strip():
            print(f"[ResponseGenerator] Groq model: {GROQ_MODEL_NAME}")
        else:
            print("[ResponseGenerator] GROQ_API_KEY is not configured.")

    async def _generate_conversation(self, message: str, history: list) -> tuple:
        prompt = f"""
Bạn là Trợ lý AI tư vấn da liễu và chăm sóc khách hàng của HOOGI. Nhiệm vụ của bạn là tư vấn thân thiện, chuyên nghiệp...
Khách hàng đang chào hỏi hoặc hỏi ngoài phạm vi tra cứu sản phẩm/đơn hàng.
Hãy trả lời tự nhiên, thân thiện, ngắn gọn; nếu phù hợp thì khéo léo hướng cuộc trò
chuyện về tư vấn da, sản phẩm hoặc dịch vụ của HOOGI. Không được tự bịa dữ liệu,
chính sách, giá hoặc danh sách sản phẩm.

Ví dụ với câu "thời tiết đẹp":
Hôm nay thời tiết đẹp rất thích hợp để skincare/ghé HOOGI chăm sóc da đó ạ.
Bạn cần mình hỗ trợ thông tin gì về da hay sản phẩm không?

Lịch sử gần đây:
{json.dumps(history[-6:] if isinstance(history, list) else [], ensure_ascii=False, default=str)}

Câu hỏi của khách hàng: "{message}"
"""
        reply = await call_llm_with_fallback(
            "Bạn là Trợ lý AI tư vấn da liễu và chăm sóc khách hàng của HOOGI. Nhiệm vụ của bạn là tư vấn thân thiện, chuyên nghiệp...",
            prompt,
        )
        if reply:
            return reply, ["Tư vấn da", "Tìm sản phẩm", "Đặt lịch hẹn"]

        return (
            "Xin chào! Mình là trợ lý HOOGI. Bạn cần hỗ trợ tư vấn da, "
            "tìm sản phẩm chăm sóc da hay đặt lịch dịch vụ hôm nay ạ?",
            ["Tư vấn da", "Tìm sản phẩm", "Đặt lịch hẹn"],
        )


    async def generate(
        self,
        intent: str,
        plan: dict,
        execution_result: dict,
        message: str,
        history: list,
    ) -> tuple:
        # Returns (reply_text, quick_replies)

        mode = plan.get("response_mode", "conversation")

        if mode == "require_auth" or execution_result.get("status") == "unauthorized":
            return (
                plan.get("clarification_message")
                or execution_result.get("message")
                or "Bạn cần đăng nhập để thực hiện tính năng này.",
                ["Đăng nhập ngay", "Xem sản phẩm", "Tư vấn thêm"],
            )

        if plan.get("requires_clarification"):
            if intent in {"ORDER.CANCEL", "ORDER_CANCEL"}:
                quick_replies = ["Cung cấp mã đơn", "Liên hệ hỗ trợ"]
            else:
                quick_replies = ["Tra cứu đơn hàng", "Tìm sản phẩm", "Tư vấn da"]
            return plan["clarification_message"], quick_replies

        if execution_result.get("status") == "error":
            return (
                execution_result.get(
                    "message",
                    "Hệ thống đang gặp sự cố kết nối. Vui lòng thử lại sau.",
                ),
                ["Thử lại", "Liên hệ hỗ trợ"],
            )

        if mode == "conversation":
            return await self._generate_conversation(message, history)

        if mode == "return_policy":
            return (
                _render_template("return_policy"),
                ["Liên hệ CSKH", "Xem chính sách", "Tư vấn thêm"],
            )

        if mode == "cancel_policy":
            return (
                _render_template(
                    "cancel_policy",
                    order_id=plan.get("tool_args", {}).get("order_id", ""),
                ),
                ["Gửi mã đơn hàng", "Liên hệ CSKH", "Tư vấn thêm"],
            )

        if mode == "order_tracking":
            status = execution_result.get("status")
            if status == "not_found":
                return _render_template(
                    "order_not_found",
                    message=execution_result.get("message", "Không tìm thấy đơn hàng."),
                ), [
                    "Kiểm tra lại mã đơn",
                    "Liên hệ nhân viên hỗ trợ",
                ]

            order_data = execution_result.get("data", {})
            if isinstance(order_data, dict) and isinstance(order_data.get("order"), dict):
                order_data = order_data["order"]
            if not isinstance(order_data, dict):
                order_data = {}
            order_id = order_data.get("order_id") or order_data.get("id") or "N/A"
            order_status = (
                order_data.get("status_name")
                or order_data.get("statusText")
                or order_data.get("latest_status")
                or order_data.get("status")
                or "Đang xử lý"
            )
            total = order_data.get("totalamount") or order_data.get("total") or 0
            total_text = (
                f"{total:,.0f}" if isinstance(total, (int, float)) else ""
            )
            reply = _render_template(
                "order_tracking",
                order_id=order_id,
                order_status=order_status,
                total_text=total_text,
            )
            return reply, ["Xem sản phẩm khác", "Đặt lịch khám da"]

        exec_data = execution_result.get("data", [])
        if not isinstance(exec_data, list):
            exec_data = [exec_data] if exec_data else []
        requested_product_type = execution_result.get("product_type")
        requested_attributes = execution_result.get("attributes", [])
        found_items_json = json.dumps(exec_data, ensure_ascii=False, default=str)
        requested_type_text = requested_product_type or "loại sản phẩm/dịch vụ phù hợp"

        if requested_product_type and not exec_data:
            return (
                f"Hiện tại cửa hàng chưa có sản phẩm {requested_product_type} phù hợp "
                "với nhu cầu của bạn. Bạn có muốn nhân viên tư vấn thêm sản phẩm "
                "thay thế khác không?",
                ["Tư vấn sản phẩm thay thế", "Liên hệ nhân viên"],
            )

        prompt = f"""
SYSTEM PROMPT:
Bạn là Trợ lý AI tư vấn da liễu và chăm sóc khách hàng của HOOGI.

HÃY XỬ LÝ THEO ĐÚNG HƯỚNG DẪN:
1. Nếu khách hàng chào hỏi hoặc trò chuyện ngoại lệ: trả lời tự nhiên, thân thiện,
   vui vẻ và gợi ý nhẹ nhàng về dịch vụ tư vấn da của HOOGI.
2. Nếu khách hàng hỏi đổi trả, bảo hành hoặc hủy đơn: chỉ hướng dẫn quy trình CSKH,
   chụp ảnh/video minh chứng và liên hệ CSKH; tuyệt đối không gợi ý sản phẩm.
3. Nếu khách hàng hỏi tư vấn da, tìm sản phẩm hoặc dịch vụ: chỉ dựa vào dữ liệu
   thực tế bên dưới để tư vấn và trình bày danh sách bằng gạch đầu dòng.

Câu hỏi của khách hàng: "{message}"

Danh sách sản phẩm/dịch vụ tìm thấy trong hệ thống khớp với nhu cầu:
{found_items_json}

Loại sản phẩm khách hàng yêu cầu (ưu tiên tuyệt đối, không được thay thế):
{requested_type_text}

Đặc tính da cần ưu tiên nếu có:
{json.dumps(requested_attributes, ensure_ascii=False)}

YÊU CẦU TRẢ LỜI:
1. Nếu danh sách sản phẩm/dịch vụ tìm thấy CÓ DỮ LIỆU: Hãy đóng vai chuyên gia tư vấn công dụng của các sản phẩm/dịch vụ đó phù hợp với tình trạng da của khách hàng ra sao.
2. Nếu danh sách RỖNG (không tìm thấy sản phẩm phù hợp): Hãy đưa ra lời khuyên chăm sóc da cơ bản theo kiến thức da liễu và nhắc nhẹ khách hàng liên hệ nhân viên HOOGI để được soi da trực tiếp.
3. TUYỆT ĐỐI KHÔNG tự bịa ra các dịch vụ không liên quan như "Xóa nốt ruồi" hay "Tàn nhang" nếu khách hàng không hỏi đến.
4. Nếu danh sách rỗng vì không tìm thấy đúng loại sản phẩm khách yêu cầu, hãy trả lời đúng ý:
   "Hiện tại cửa hàng chưa có sản phẩm {requested_type_text} phù hợp với nhu cầu của bạn. Bạn có muốn nhân viên tư vấn thêm sản phẩm thay thế khác không?"
   TỰ CẤM lấy sản phẩm loại khác (ví dụ nước tẩy trang thay cho kem chống nắng) khi khách hàng chưa cho phép.
5. ĐỊNH DẠNG:
   - Khi có từ 2 sản phẩm/dịch vụ trở lên, hãy giới thiệu bằng một câu riêng rồi xuống dòng.
   - Mỗi sản phẩm/dịch vụ phải nằm trên một dòng riêng và bắt đầu bằng "- ".
   - Không nối tên nhiều sản phẩm/dịch vụ thành một đoạn văn hoặc ngăn cách chỉ bằng dấu phẩy.
   - Có thể viết thêm mô tả/công dụng bên dưới danh sách, sau một dòng trống.
   - TUYỆT ĐỐI KHÔNG tạo dòng gạch đầu dòng rỗng dạng "- ", "* " hoặc "• ".
   - Mỗi dòng gạch đầu dòng BẮT BUỘC đi kèm trực tiếp tên một sản phẩm/dịch vụ cụ thể.
   Ví dụ:
   Hệ thống gợi ý cho bạn các sản phẩm phù hợp:
   - Nước Tẩy Trang Garnier Dành Cho Da Dầu Và Mụn 400ml
   - Nước Tẩy Trang L'Oreal Tươi Mát Cho Da Dầu 400ml
   - Sữa Rửa Mặt CeraVe Sạch Sâu Cho Da Dầu 473ml
"""

        reply = await call_llm_with_fallback("", prompt)
        if reply:
            reply_text = format_item_list(reply, exec_data)
            quick_replies = ["Xem sản phẩm", "Đặt lịch hẹn ngay", "Tư vấn thêm"]
            qr_prompt = (
                "Dựa trên câu trả lời sau, đề xuất 3 nút bấm ngắn (mỗi nút dưới 4 từ). "
                f"Chỉ trả về các cụm từ, phân tách bằng dấu phẩy:\n{reply_text}"
            )
            quick_reply_text = await call_llm_with_fallback("", qr_prompt)
            if quick_reply_text:
                parts = [
                    part.strip().strip('"*.-') for part in quick_reply_text.split(",")
                ]
                if len(parts) >= 2:
                    quick_replies = parts[:3]
            return reply_text, quick_replies

        if exec_data:
            names = [
                item.get("name") or item.get("servicename")
                for item in exec_data
                if isinstance(item, dict)
                and (item.get("name") or item.get("servicename"))
            ]
            item_text = "\n".join(f"- {name}" for name in names[:3])
            if item_text:
                context = (
                    f" theo mức độ phù hợp với {', '.join(requested_attributes)}"
                    if requested_attributes
                    else ""
                )
                return (
                    f"Mình tìm thấy các sản phẩm/dịch vụ tại HOOGI{context}:\n"
                    f"{item_text}\n\n"
                    "Bạn có thể chọn sản phẩm muốn xem hoặc cho mình biết thêm "
                    "nhu cầu để tư vấn kỹ hơn.",
                    ["Xem chi tiết", "Tư vấn thêm"],
                )

        return (
            "Hiện chưa tìm thấy sản phẩm hoặc dịch vụ khớp với nhu cầu này. "
            "Bạn có thể bắt đầu với việc làm sạch dịu nhẹ, dưỡng ẩm phù hợp và chống nắng; "
            "hãy liên hệ nhân viên HOOGI để được soi da trực tiếp.",
            ["Tư vấn da", "Đặt lịch hẹn"],
        )
