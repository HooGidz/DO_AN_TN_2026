from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from skin_analyzer import SkinAnalyzerService

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_WEIGHTS_PATH = BASE_DIR / "skin-analysis-project" / "models" / "skin_analysis_model.pth"

analyzer: SkinAnalyzerService | None = None


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    global analyzer
    analyzer = SkinAnalyzerService(weights_path=DEFAULT_WEIGHTS_PATH)
    yield


app = FastAPI(title="Skin Analysis API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "skin-analysis-api"}


@app.post("/api/skin-analysis")
async def analyze_skin(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File tải lên phải là định dạng hình ảnh.")

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="File ảnh rỗng.")
    if analyzer is None:
        raise HTTPException(status_code=503, detail="Model phân tích da chưa sẵn sàng.")

    try:
        scores = analyzer.predict(image_bytes)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi xử lý ảnh bằng model.") from exc

    return {
        "scale": "0-5",
        "scores": scores,
    }