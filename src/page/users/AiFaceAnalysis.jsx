import React, { useState, useRef, useEffect } from "react";
import axios from "axios";

export default function AiFaceAnalysis() {
  const [textImg, setTextImg] = useState(null);
  const [textPreview, setTextPreview] = useState(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textResult, setTextResult] = useState(null);
  const [textError, setTextError] = useState("");

  const [acneImg, setAcneImg] = useState(null);
  const [acnePreview, setAcnePreview] = useState(null);
  const [acneLoading, setAcneLoading] = useState(false);
  const [acneResult, setAcneResult] = useState(null);
  const [acneError, setAcneError] = useState("");
  const [imageReady, setImageReady] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [streamActive, setStreamActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState("Camera chưa bật.");
  const [capturedFrame, setCapturedFrame] = useState(null);

  const API_BASE = "http://localhost:8000";

  const regionsList = [
    { key: "forehead", label: "Trán" },
    { key: "between-eyes", label: "Giữa hai mắt" },
    { key: "nose", label: "Mũi" },
    { key: "left-eye", label: "Mắt trái" },
    { key: "right-eye", label: "Mắt phải" },
    { key: "mouth", label: "Miệng" },
    { key: "left-cheek", label: "Má trái" },
    { key: "right-cheek", label: "Má phải" },
    { key: "chin", label: "Cằm" },
  ];

  const translateSeverity = (sev) => {
    switch (sev) {
      case "Healthy":
        return "Khỏe mạnh";
      case "Mild":
        return "Nhẹ";
      case "Moderate":
        return "Trung bình";
      case "Severe":
        return "Nặng";
      default:
        return sev || "Khỏe mạnh";
    }
  };

  const handleTextFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setTextError("Dung lượng file tối đa là 5MB.");
        return;
      }
      setTextError("");
      setTextImg(file);
      setTextPreview(URL.createObjectURL(file));
      analyzeText(file);
    }
  };

  const analyzeText = async (file) => {
    setTextLoading(true);
    setTextResult(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await axios.post(
        `${API_BASE}/api/v1/step1/analyze?include_debug=true`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );
      setTextResult(res.data);
    } catch (err) {
      setTextError(
        err.response?.data?.detail || "Lỗi kết nối tới backend FastAPI.",
      );
    } finally {
      setTextLoading(false);
    }
  };

  const handleAcneFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setAcneError("Dung lượng file tối đa là 5MB.");
        return;
      }
      setAcneError("");
      setAcneImg(file);
      const prevUrl = URL.createObjectURL(file);
      setAcnePreview(prevUrl);
      setImageReady(true);
      runFullAnalysis(file);
    }
  };

  const handleRetake = () => {
    setAcneImg(null);
    setAcnePreview(null);
    setAcneResult(null);
    setImageReady(false);
    setAcneError("");
  };

  const runFullAnalysis = async (file) => {
    setAcneLoading(true);
    setAcneError("");

    try {
      const step1Form = new FormData();
      step1Form.append("file", file);
      const step1Res = await axios.post(
        `${API_BASE}/api/v1/step1/analyze?include_debug=true`,
        step1Form,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      const step2Form = new FormData();
      step2Form.append("file", file);
      step2Form.append("step1_context", JSON.stringify(step1Res.data));
      const step2Res = await axios.post(
        `${API_BASE}/api/v1/step2/detect-acne`,
        step2Form,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setTextResult(step1Res.data);
      setAcneResult({
        ...step2Res.data,
        faceInfo: step1Res.data,
      });
    } catch (err) {
      setAcneError(
        err.response?.data?.detail ||
          "Lỗi kết nối tới backend FastAPI cho phân tích da.",
      );
    } finally {
      setAcneLoading(false);
    }
  };

  const detectAcne = () => {
    if (acneImg) {
      runFullAnalysis(acneImg);
    }
  };

  const getRegionStats = () => {
    if (!acneResult) return {};
    if (acneResult.region_severity || acneResult.region_acne_counts) {
      const counts = acneResult.region_acne_counts || {};
      const severities = acneResult.region_severity || {};
      return Object.fromEntries(
        regionsList.map((r) => [
          r.key,
          {
            count: counts[r.key] || 0,
            severity: severities[r.key] || "Healthy",
          },
        ]),
      );
    }

    const detections = acneResult.detections || [];
    const faceBbox = acneResult.faceInfo?.bbox || [50, 50, 250, 300];
    const [x1, y1, x2, y2] = faceBbox;
    const w = x2 - x1;
    const h = y2 - y1;

    const regionBoxes = {
      forehead: [x1 + 0.2 * w, y1, x1 + 0.8 * w, y1 + 0.25 * h],
      between_eyes: [x1 + 0.4 * w, y1 + 0.25 * h, x1 + 0.6 * w, y1 + 0.4 * h],
      nose: [x1 + 0.35 * w, y1 + 0.35 * h, x1 + 0.65 * w, y1 + 0.65 * h],
      left_eye: [x1 + 0.15 * w, y1 + 0.25 * h, x1 + 0.4 * w, y1 + 0.45 * h],
      right_eye: [x1 + 0.6 * w, y1 + 0.25 * h, x1 + 0.85 * w, y1 + 0.45 * h],
      mouth: [x1 + 0.3 * w, y1 + 0.65 * h, x1 + 0.7 * w, y1 + 0.9 * h],
      left_cheek: [x1 + 0.05 * w, y1 + 0.4 * h, x1 + 0.35 * w, y1 + 0.7 * h],
      right_cheek: [x1 + 0.65 * w, y1 + 0.4 * h, x1 + 0.95 * w, y1 + 0.7 * h],
      chin: [x1 + 0.3 * w, y1 + 0.8 * h, x1 + 0.7 * w, y1 + h],
    };

    const stats = {};
    regionsList.forEach((r) => {
      const rBox = regionBoxes[r.key];
      const matchedAcnes = detections.filter((d) => {
        const [dx1, dy1, dx2, dy2] = d.bbox;
        const dcx = (dx1 + dx2) / 2;
        const dcy = (dy1 + dy2) / 2;
        return (
          dcx >= rBox[0] && dcx <= rBox[2] && dcy >= rBox[1] && dcy <= rBox[3]
        );
      });

      const count = matchedAcnes.length;
      let severity = "Healthy";
      if (count > 0 && count <= 2) severity = "Mild";
      else if (count > 2 && count <= 5) severity = "Moderate";
      else if (count > 5) severity = "Severe";

      stats[r.key] = { count, severity, box: rBox };
    });

    return stats;
  };

  const regionStats = getRegionStats();
  const totalAcne =
    acneResult?.total_acne ?? acneResult?.detections?.length ?? 0;
  let overallSeverity =
    acneResult?.overall_severity || acneResult?.severity || "Healthy";

  const startCamera = async () => {
    try {
      setLiveStatus("Đang kết nối camera...");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setStreamActive(true);
      setLiveStatus("Camera đang chạy trực tiếp. Sẵn sàng phân tích.");
    } catch (err) {
      console.error(err);
      setLiveStatus(
        "Không thể truy cập webcam. Vui lòng cấp quyền trình duyệt.",
      );
      setStreamActive(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject;
      const tracks = stream.getTracks();
      tracks.forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
    setLiveStatus("Camera đã dừng.");
  };

  const restartCamera = () => {
    stopCamera();
    setTimeout(startCamera, 300);
  };

  const captureLiveFrame = () => {
    if (!videoRef.current || !streamActive) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg");
    setCapturedFrame(dataUrl);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], "captured-face.jpg", {
          type: "image/jpeg",
        });
        setAcneImg(file);
        setAcnePreview(dataUrl);
        setImageReady(true);
        runFullAnalysis(file);
      },
      "image/jpeg",
      0.92,
    );
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  return (
    <div
      style={{
        backgroundColor: "#f6f8fc",
        minHeight: "100vh",
        padding: "32px 16px",
        fontFamily: "Inter, sans-serif",
      }}
    >
      <div
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
        }}
      >
        <div style={{ fontSize: "22px", fontWeight: 700, color: "#1e293b" }}>
          Phân tích & Xử lý ảnh da liễu AI
        </div>

        <div
          style={{
            background: "#ffffff",
            borderRadius: "16px",
            padding: "24px",
            boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
            border: "1px solid #edf2f7",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "14px",
              color: "#6366f1",
              fontWeight: 600,
              fontSize: "18px",
            }}
          >
            <span style={{ fontSize: "22px" }}>💡</span> Mẹo tải ảnh lên
          </div>
          <ul
            style={{
              margin: 0,
              paddingLeft: "20px",
              color: "#4a5568",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              fontSize: "14px",
              lineHeight: "1.5",
            }}
          >
            <li>
              Để có kết quả tốt nhất, hãy chụp ảnh trong điều kiện đủ ánh sáng.
            </li>
            <li>
              Chụp ảnh chính diện, đủ sáng, hiển thị rõ ràng tất cả các vùng
              trên khuôn mặt để phân tích chính xác.
            </li>
            <li>
              Giữ máy ảnh ổn định, tĩnh lặng để tránh mờ và đảm bảo độ sắc nét
              chi tiết.
            </li>
          </ul>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "24px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              padding: "28px",
              boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
              border: "1px solid #edf2f7",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                backgroundColor: "#eef2ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#6366f1",
                marginBottom: "14px",
                fontSize: "22px",
              }}
            >
              📄
            </div>
            <h3
              style={{
                margin: "0 0 6px 0",
                fontSize: "18px",
                fontWeight: 600,
                color: "#1a202c",
              }}
            >
              Phân tích tổng quan khuôn mặt
            </h3>
            <p
              style={{
                margin: "0 0 20px 0",
                fontSize: "13px",
                color: "#718096",
              }}
            >
              Tải lên ảnh da để nhận thông tin phân tích chi tiết
            </p>

            <label
              style={{
                width: "100%",
                border: "2px dashed #cbd5e1",
                borderRadius: "12px",
                padding: "32px 16px",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                backgroundColor: "#fafafa",
                transition: "all 0.2s",
              }}
            >
              <span style={{ fontSize: "28px" }}>☁️</span>
              <span
                style={{ fontSize: "14px", fontWeight: 500, color: "#475569" }}
              >
                Kéo & thả ảnh da vào đây
              </span>
              <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                Hỗ trợ: JPG, PNG (tối đa 5MB)
              </span>
              <span
                style={{
                  padding: "8px 16px",
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "#334155",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                }}
              >
                Chọn tệp
              </span>
              <input
                type="file"
                accept="image/jpeg, image/png"
                onChange={handleTextFileChange}
                style={{ display: "none" }}
              />
            </label>

            {textError && (
              <div
                style={{
                  color: "#ef4444",
                  fontSize: "13px",
                  marginTop: "12px",
                }}
              >
                {textError}
              </div>
            )}
            {textLoading && (
              <div
                style={{
                  color: "#6366f1",
                  fontSize: "13px",
                  marginTop: "12px",
                }}
              >
                Đang phân tích khuôn mặt bằng uniface...
              </div>
            )}

            {textPreview && (
              <div
                style={{ marginTop: "16px", width: "100%", textAlign: "left" }}
              >
                <img
                  src={textPreview}
                  alt="Xem trước"
                  style={{
                    width: "100%",
                    maxHeight: "180px",
                    objectFit: "cover",
                    borderRadius: "8px",
                    marginBottom: "12px",
                  }}
                />
              </div>
            )}
          </div>

          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              padding: "28px",
              boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
              border: "1px solid #edf2f7",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                backgroundColor: "#fff1f2",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#f43f5e",
                marginBottom: "14px",
                fontSize: "22px",
              }}
            >
              🔍
            </div>
            <h3
              style={{
                margin: "0 0 6px 0",
                fontSize: "18px",
                fontWeight: 600,
                color: "#1a202c",
              }}
            >
              Phát hiện mụn chi tiết
            </h3>
            <p
              style={{
                margin: "0 0 20px 0",
                fontSize: "13px",
                color: "#718096",
              }}
            >
              Tải lên ảnh da để phát hiện và đánh dấu các nốt mụn
            </p>

            {!acnePreview ? (
              <label
                style={{
                  width: "100%",
                  border: "2px dashed #cbd5e1",
                  borderRadius: "12px",
                  padding: "32px 16px",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "10px",
                  backgroundColor: "#fafafa",
                  transition: "all 0.2s",
                }}
              >
                <span style={{ fontSize: "28px" }}>☁️</span>
                <span
                  style={{
                    fontSize: "14px",
                    fontWeight: 500,
                    color: "#475569",
                  }}
                >
                  Kéo & thả ảnh da vào đây
                </span>
                <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                  Hỗ trợ: JPG, PNG (tối đa 5MB)
                </span>
                <span
                  style={{
                    padding: "8px 16px",
                    background: "#ffffff",
                    border: "1px solid #cbd5e1",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "#334155",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                  }}
                >
                  Chọn tệp
                </span>
                <input
                  type="file"
                  accept="image/jpeg, image/png"
                  onChange={handleAcneFileChange}
                  style={{ display: "none" }}
                />
              </label>
            ) : (
              <div
                style={{
                  width: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <div
                  style={{
                    color: "#10b981",
                    fontSize: "13px",
                    fontWeight: 500,
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <span>✅</span> Ảnh đã sẵn sàng để phát hiện mụn
                </div>
                <img
                  src={acnePreview}
                  alt="Ảnh tải lên"
                  style={{
                    width: "140px",
                    height: "140px",
                    objectFit: "cover",
                    borderRadius: "12px",
                    border: "1px solid #cbd5e1",
                  }}
                />

                <div
                  style={{
                    display: "flex",
                    gap: "10px",
                    width: "100%",
                    marginTop: "8px",
                  }}
                >
                  <button
                    onClick={handleRetake}
                    style={{
                      flex: 1,
                      padding: "10px",
                      background: "#ffffff",
                      border: "1px solid #cbd5e1",
                      borderRadius: "8px",
                      fontWeight: 500,
                      fontSize: "13px",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    🔄 Chụp lại
                  </button>
                  <button
                    onClick={detectAcne}
                    disabled={acneLoading}
                    style={{
                      flex: 1,
                      padding: "10px",
                      background: "#6366f1",
                      border: "none",
                      borderRadius: "8px",
                      fontWeight: 500,
                      fontSize: "13px",
                      color: "#ffffff",
                      cursor: "pointer",
                      boxShadow: "0 2px 4px rgba(99,102,241,0.3)",
                    }}
                  >
                    {acneLoading ? "Đang phân tích..." : "🔍 Phát hiện mụn"}
                  </button>
                </div>
              </div>
            )}

            {acneError && (
              <div
                style={{
                  color: "#ef4444",
                  fontSize: "13px",
                  marginTop: "12px",
                }}
              >
                {acneError}
              </div>
            )}
          </div>
        </div>

        {textResult && (
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              padding: "28px",
              boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
              border: "1px solid #edf2f7",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginBottom: "16px",
                color: "#1e293b",
                fontWeight: 600,
                fontSize: "18px",
              }}
            >
              <span>🧬</span> Tiền xử lý UniFace & Phân tích khuôn mặt (Bước 1)
            </div>

            {textResult.warnings && textResult.warnings.length > 0 && (
              <div
                style={{
                  background: "#fffbeb",
                  border: "1px solid #fef3c7",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  marginBottom: "20px",
                  color: "#b45309",
                  fontSize: "13px",
                }}
              >
                <b>⚠️ Cảnh báo chất lượng ảnh / điều kiện:</b>
                <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
                  {textResult.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px",
              }}
            >
              <div
                style={{
                  background: "#f8fafc",
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    marginBottom: "6px",
                  }}
                >
                  CHẤT LƯỢNG & ĐIỂM KHUÔN MẶT
                </div>
                <div
                  style={{
                    fontSize: "16px",
                    fontWeight: 700,
                    color: "#0f172a",
                  }}
                >
                  {textResult.quality_score
                    ? `${(textResult.quality_score * 100).toFixed(1)}%`
                    : "N/A"}
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: textResult.valid ? "#10b981" : "#f59e0b",
                    marginTop: "4px",
                  }}
                >
                  Trạng thái:{" "}
                  {textResult.valid ? "✅ Hợp lệ" : "⚠️ Cần cải thiện"}
                </div>
              </div>

              <div
                style={{
                  background: "#f8fafc",
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    marginBottom: "6px",
                  }}
                >
                  GÓC QUAY ĐẦU (PITCH / YAW / ROLL)
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "#0f172a",
                  }}
                >
                  {textResult.head_pose
                    ? `${textResult.head_pose.pitch.toFixed(1)}°, ${textResult.head_pose.yaw.toFixed(1)}°, ${textResult.head_pose.roll.toFixed(1)}°`
                    : "N/A"}
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginTop: "4px",
                  }}
                >
                  Góc chụp khuôn mặt
                </div>
              </div>

              <div
                style={{
                  background: "#f8fafc",
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    marginBottom: "6px",
                  }}
                >
                  ĐẶC ĐIỂM NHÂN KHẨU HỌC (FAIRFACE)
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "#0f172a",
                  }}
                >
                  {textResult.demographics
                    ? `${textResult.demographics.gender}, ${textResult.demographics.age_group}`
                    : "N/A"}
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "#64748b",
                    marginTop: "4px",
                  }}
                >
                  Chủng tộc: {textResult.demographics?.race || "N/A"}
                </div>
              </div>

              <div
                style={{
                  background: "#f8fafc",
                  padding: "16px",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#64748b",
                    marginBottom: "6px",
                  }}
                >
                  TRẠNG THÁI KHUÔN MẶT & ĐỒ BẢO VỆ
                </div>
                <div
                  style={{
                    fontSize: "13px",
                    color: "#0f172a",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div>
                    Khẩu trang:{" "}
                    {textResult.face_states?.mask > 0.5 ? "🔴 Có" : "🟢 Không"}
                  </div>
                  <div>
                    Kính râm:{" "}
                    {textResult.face_states?.sunglasses > 0.5
                      ? "🔴 Có"
                      : "🟢 Không"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {acneResult && (
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              padding: "28px",
              boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
              border: "1px solid #edf2f7",
              display: "flex",
              flexDirection: "column",
              gap: "24px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                color: "#6366f1",
                fontWeight: 600,
                fontSize: "18px",
              }}
            >
              <span>🔍</span> Acne Detection Results
            </div>

            <div
              style={{
                background: "#f8fafc",
                borderRadius: "16px",
                padding: "20px",
                border: "1px solid #e2e8f0",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: "14px",
                  color: "#1e293b",
                  marginBottom: "14px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span>🖼️</span> Full Analysis
              </div>
              <div
                style={{
                  position: "relative",
                  maxWidth: "100%",
                  borderRadius: "12px",
                  overflow: "hidden",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#0f172a",
                }}
              >
                <img
                  src={acneResult.annotated_image || acnePreview}
                  alt="Full Analysis"
                  style={{
                    display: "block",
                    maxHeight: "520px",
                    width: "auto",
                    margin: "0 auto",
                  }}
                />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#f1f5f9",
                padding: "16px 24px",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                flexWrap: "wrap",
                gap: "12px",
              }}
            >
              <div
                style={{ fontSize: "15px", fontWeight: 600, color: "#1e293b" }}
              >
                📊 Total Acne:{" "}
                <span style={{ color: "#ef4444" }}>{totalAcne}</span>
              </div>
              <div
                style={{ fontSize: "15px", fontWeight: 600, color: "#1e293b" }}
              >
                🏷️ Overall Severity:{" "}
                <span
                  style={{
                    color:
                      overallSeverity === "Healthy"
                        ? "#10b981"
                        : overallSeverity === "Mild"
                          ? "#f59e0b"
                          : "#ef4444",
                  }}
                >
                  {overallSeverity}
                </span>
              </div>
            </div>

            <div>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: "15px",
                  color: "#1e293b",
                  marginBottom: "16px",
                  textAlign: "center",
                }}
              >
                📌 Region Analysis (3x3 Grid)
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "16px",
                }}
              >
                {regionsList.map((reg) => {
                  const stat = regionStats[reg.key] || {
                    count: 0,
                    severity: "Healthy",
                  };
                  const regionImage = acneResult.region_images?.find(
                    (item) => item.name === reg.key,
                  );
                  return (
                    <div
                      key={reg.key}
                      style={{
                        background: "#ffffff",
                        borderRadius: "12px",
                        padding: "16px",
                        border: "1px solid #e2e8f0",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        textAlign: "center",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
                      }}
                    >
                      <div
                        style={{
                          width: "150px",
                          height: "110px",
                          borderRadius: "8px",
                          overflow: "hidden",
                          border: "1px solid #cbd5e1",
                          marginBottom: "10px",
                          backgroundColor: "#f8fafc",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {regionImage?.image ? (
                          <img
                            src={regionImage.image}
                            alt={`${reg.label} acne analysis`}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        ) : (
                          <span style={{ color: "#94a3b8", fontSize: "12px" }}>
                            Not detected
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: "14px",
                          color: "#1e293b",
                          marginBottom: "4px",
                        }}
                      >
                        {reg.label}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          color: "#64748b",
                          marginBottom: "2px",
                        }}
                      >
                        Acne: {stat.count}
                      </div>
                      <div
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color:
                            stat.severity === "Healthy"
                              ? "#10b981"
                              : stat.severity === "Mild"
                                ? "#f59e0b"
                                : "#ef4444",
                        }}
                      >
                        {stat.severity}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: "15px",
                  color: "#1e293b",
                  marginBottom: "12px",
                }}
              >
                📋 Severity Table
              </div>
              <div
                style={{
                  overflowX: "auto",
                  border: "1px solid #e2e8f0",
                  borderRadius: "12px",
                }}
              >
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left",
                    fontSize: "13px",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        color: "#475569",
                      }}
                    >
                      <th style={{ padding: "12px 16px", fontWeight: 600 }}>
                        Vùng
                      </th>
                      <th style={{ padding: "12px 16px", fontWeight: 600 }}>
                        Số lượng Mụn
                      </th>
                      <th style={{ padding: "12px 16px", fontWeight: 600 }}>
                        Tinh trạng
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {regionsList.map((reg, idx) => {
                      const stat = regionStats[reg.key] || {
                        count: 0,
                        severity: "Healthy",
                      };
                      return (
                        <tr
                          key={reg.key}
                          style={{
                            borderBottom:
                              idx < regionsList.length - 1
                                ? "1px solid #f1f5f9"
                                : "none",
                          }}
                        >
                          <td
                            style={{
                              padding: "12px 16px",
                              fontWeight: 500,
                              color: "#1e293b",
                            }}
                          >
                            {reg.label}
                          </td>
                          <td
                            style={{ padding: "12px 16px", color: "#475569" }}
                          >
                            {stat.count}
                          </td>
                          <td
                            style={{
                              padding: "12px 16px",
                              fontWeight: 600,
                              color:
                                stat.severity === "Healthy"
                                  ? "#10b981"
                                  : stat.severity === "Mild"
                                    ? "#f59e0b"
                                    : "#ef4444",
                            }}
                          >
                            {stat.severity}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            background: "#ffffff",
            borderRadius: "16px",
            padding: "28px",
            boxShadow: "0 4px 20px rgba(0,0,0,0.03)",
            border: "1px solid #edf2f7",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <h3
            style={{
              margin: "0 0 6px 0",
              fontSize: "18px",
              fontWeight: 600,
              color: "#1a202c",
            }}
          >
            Chụp trực tiếp qua Webcam
          </h3>
          <p
            style={{ margin: "0 0 20px 0", fontSize: "13px", color: "#718096" }}
          >
            Sử dụng webcam để phân đoạn và phân tích 9 vùng khuôn mặt theo thời
            gian thực
          </p>

          <div
            style={{
              display: "flex",
              gap: "12px",
              marginBottom: "20px",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            {!streamActive ? (
              <button
                onClick={startCamera}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  background: "#6366f1",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: 500,
                  fontSize: "14px",
                  cursor: "pointer",
                  boxShadow: "0 2px 4px rgba(99,102,241,0.3)",
                }}
              >
                📹 Bật Camera trực tiếp
              </button>
            ) : (
              <button
                onClick={stopCamera}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  background: "#ef4444",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: 500,
                  fontSize: "14px",
                  cursor: "pointer",
                  boxShadow: "0 2px 4px rgba(239,68,68,0.3)",
                }}
              >
                🛑 Dừng Camera
              </button>
            )}
            <button
              onClick={restartCamera}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 20px",
                background: "#ffffff",
                color: "#334155",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                fontWeight: 500,
                fontSize: "14px",
                cursor: "pointer",
                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
              }}
            >
              🔄 Khởi động lại
            </button>
            {streamActive && (
              <button
                onClick={captureLiveFrame}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 20px",
                  background: "#10b981",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: 500,
                  fontSize: "14px",
                  cursor: "pointer",
                  boxShadow: "0 2px 4px rgba(16,185,129,0.3)",
                }}
              >
                📸 Chụp & Phân tích khung hình
              </button>
            )}
          </div>

          <div
            style={{ fontSize: "13px", color: "#64748b", marginBottom: "16px" }}
          >
            {liveStatus}
          </div>

          <div
            style={{
              width: "100%",
              maxWidth: "640px",
              background: "#0f172a",
              borderRadius: "12px",
              overflow: "hidden",
              position: "relative",
              minHeight: "360px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <video
              ref={videoRef}
              style={{
                width: "100%",
                maxHeight: "400px",
                objectFit: "cover",
                display: streamActive ? "block" : "none",
              }}
              playsInline
              muted
            />
            {!streamActive && (
              <div style={{ color: "#94a3b8", fontSize: "14px" }}>
                Khung hình phân tích đầy đủ (Camera chưa được kích hoạt)
              </div>
            )}
            <canvas ref={canvasRef} style={{ display: "none" }} />
          </div>

          {capturedFrame && (
            <div
              style={{
                marginTop: "20px",
                width: "100%",
                maxWidth: "640px",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  fontWeight: 600,
                  fontSize: "14px",
                  marginBottom: "8px",
                  color: "#1e293b",
                }}
              >
                Ảnh chụp từ khung hình thực tế:
              </div>
              <img
                src={capturedFrame}
                alt="Ảnh chụp"
                style={{
                  width: "100%",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
