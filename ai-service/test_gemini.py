# import os
# import sys
# from pathlib import Path
# import google.generativeai as genai
# from dotenv import load_dotenv

# AI_SERVICE_DIR = Path(__file__).resolve().parent
# load_dotenv(AI_SERVICE_DIR / ".env")

# api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
# model_name = os.getenv("GEMINI_MODEL", "gemini-3-flash").strip()

# if not api_key:
#     print("ERROR: GEMINI_API_KEY or GOOGLE_API_KEY is not configured.")
#     sys.exit(1)

# print(f"API key found (length: {len(api_key)}); testing model: {model_name}")

# try:
#     genai.configure(api_key=api_key)
#     model = genai.GenerativeModel(model_name)
#     response = model.generate_content(
#         "Xin chào, hãy trả lời ngắn gọn: Gemini có đang hoạt động tốt không?"
#     )
#     if not response or not response.text:
#         raise RuntimeError("Gemini returned an empty response.")
#     print("Gemini API connection succeeded.")
#     print("Response:", response.text.strip())
# except Exception as exc:
#     print(f"Gemini API connection failed: {exc}")
#     sys.exit(1)

import os
from dotenv import load_dotenv
from groq import Groq

# Load file .env
load_dotenv()

groq_api_key = os.getenv("GROQ_API_KEY")

if not groq_api_key:
    print("❌ LỖI: Chưa tìm thấy GROQ_API_KEY trong file .env!")
    print("👉 Hãy kiểm tra lại file .env và thêm: GROQ_API_KEY=gsk_...")
else:
    print(f"🔑 Đã tìm thấy GROQ_API_KEY (Độ dài: {len(groq_api_key)} ký tự)")
    
    # Danh sách model ưu tiên test trên Groq Cloud
    MODELS_TO_TRY = [
        "openai/gpt-oss-120b",     # Model bạn yêu cầu test
        "llama3-70b-8192",
        "llama-3.1-8b-instant"
    ]
    
    client = Groq(api_key=groq_api_key)
    success = False

    for model_name in MODELS_TO_TRY:
        try:
            print(f"\n⏳ Đang thử gửi request tới model: `{model_name}`...")
            completion = client.chat.completions.create(
                model=model_name,
                messages=[
                    {"role": "system", "content": "Bạn là Trợ lý AI của HOOGI Clinic. Hãy trả lời ngắn gọn."},
                    {"role": "user", "content": "Xin chào! Bạn có hoạt động ổn định trên Groq không?"}
                ],
                temperature=0.7,
                max_tokens=200
            )
            
            response_text = completion.choices[0].message.content
            print(f"✅ KẾT NỐI THÀNH CÔNG VỚI MODEL: `{model_name}`!")
            print("🤖 AI Phản hồi:")
            print("----------------------------------------")
            print(response_text)
            print("----------------------------------------")
            print(f"\n👉 Hãy sử dụng model_name = '{model_name}' cho file response_generator.py!")
            success = True
            break
            
        except Exception as e:
            print(f"⚠️ Model `{model_name}` không khả dụng ({e})")

    if not success:
        print("\n❌ Không kết nối được model nào. Vui lòng kiểm tra lại GROQ_API_KEY trên console.groq.com!")