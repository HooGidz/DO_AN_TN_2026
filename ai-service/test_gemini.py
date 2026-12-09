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

def run_live_groq_diagnostic():
    import os

    if os.environ.get("HOOGI_ALLOW_LIVE_GROQ_DIAGNOSTIC") != "1":
        print(
            "Live Groq diagnostic not run. Set "
            "HOOGI_ALLOW_LIVE_GROQ_DIAGNOSTIC=1 only in an approved test environment."
        )
        return 2

    from dotenv import load_dotenv
    from groq import Groq

    load_dotenv()
    groq_api_key = os.getenv("GROQ_API_KEY")
    if not groq_api_key:
        print("GROQ_API_KEY is not configured.")
        return 1

    client = Groq(api_key=groq_api_key)
    models = [
        "openai/gpt-oss-120b",
        "llama3-70b-8192",
        "llama-3.1-8b-instant",
    ]
    try:
        for model_name in models:
            try:
                completion = client.chat.completions.create(
                    model=model_name,
                    messages=[
                        {
                            "role": "system",
                            "content": "Bạn là Trợ lý AI của HOOGI Clinic. Hãy trả lời ngắn gọn.",
                        },
                        {
                            "role": "user",
                            "content": "Xin chào! Bạn có hoạt động ổn định trên Groq không?",
                        },
                    ],
                    temperature=0.7,
                    max_tokens=200,
                )
                response_text = completion.choices[0].message.content
                print(f"Groq diagnostic succeeded with model {model_name}.")
                print(response_text)
                return 0
            except Exception as exc:
                print(
                    f"Groq diagnostic attempt failed ({type(exc).__name__})."
                )
    finally:
        client.close()

    return 1


if __name__ == "__main__":
    raise SystemExit(run_live_groq_diagnostic())