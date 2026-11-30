import React, { useEffect, useState } from "react";
import axios from "axios";

const API_BASE = (
  import.meta.env.VITE_AI_FACE_API_URL || "http://localhost:8001"
).replace(/\/+$/, "");

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "14px",
  padding: "20px",
  boxShadow: "0 4px 16px rgba(15, 23, 42, 0.04)",
};

const regionLabels = {
  forehead: "Trán",
  "between-eyes": "Giữa hai mắt",
  nose: "Mũi",
  "left-eye": "Mắt trái",
  "right-eye": "Mắt phải",
  mouth: "Miệng",
  "left-cheek": "Má trái",
  "right-cheek": "Má phải",
  chin: "Cằm",
};

const skinAttributeLabels = {
  "Acne Severity": "Mức độ mụn",
  Blackheads: "Mụn đầu đen",
  Whiteheads: "Mụn đầu trắng",
  "Open Pores": "Lỗ chân lông to",
  "Excessive Oil": "Da tiết nhiều dầu",
  "Skin Irritation": "Kích ứng da",
  "Skin Sensitivity": "Độ nhạy cảm của da",
  "Redness Severity": "Mức độ đỏ da",
  "Fine Line Around Eyes": "Nếp nhăn nhỏ quanh mắt",
  "Eye Puffiness": "Bọng mắt",
  "Dark Circles Around Eyes": "Quầng thâm mắt",
  "Wrinkles on Forehead": "Nếp nhăn trán",
  "Skin Elasticity (5-not elastic at all)": "Mức độ kém đàn hồi của da",
  "Dehydration (5-very dehydrated)": "Mức độ mất nước của da",
  "Dark Spots": "Đốm sẫm màu",
  "Post-Acne Marks": "Thâm sau mụn",
  "Uneven Skin": "Da không đều màu",
  Freckles: "Tàn nhang",
};

const getSkinAttributeLabel = (name) => skinAttributeLabels[name] || name;

function ResultCard({ title, children }) {
  return (
    <section style={cardStyle}>
      <h2 style={{ margin: "0 0 16px", color: "#172554", fontSize: "18px" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Metric({ label, value }) {
  return (
    <div
      style={{
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: "10px",
        padding: "12px",
      }}
    >
      <div style={{ color: "#64748b", fontSize: "12px" }}>{label}</div>
      <strong style={{ display: "block", color: "#0f172a", marginTop: "5px" }}>
        {value}
      </strong>
    </div>
  );
}

export default function AiFaceAgentTest() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [agent, setAgent] = useState("both");
  const [results, setResults] = useState({
    quality: null,
    uniface: null,
    acne: null,
    skin: null,
    fusion: null,
    groq: null,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return undefined;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const onFileChange = (event) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
      setError("Vui lòng chọn file ảnh.");
      return;
    }
    if (selectedFile.size > 5 * 1024 * 1024) {
      setError("Dung lượng ảnh tối đa là 5MB.");
      return;
    }

    setError("");
    setFile(selectedFile);
    setResults({
      quality: null,
      uniface: null,
      acne: null,
      skin: null,
      fusion: null,
      groq: null,
    });
  };

  const runTests = async () => {
    if (!file || loading) return;

    setLoading(true);
    setError("");
    setResults({
      quality: null,
      uniface: null,
      acne: null,
      skin: null,
      fusion: null,
      groq: null,
    });

    try {
      let qualityResult = null;
      let unifaceResult = null;
      let acneResult = null;
      let skinResult = null;
      const runQuality =
        agent === "quality" ||
        agent === "both" ||
        agent === "fusion" ||
        agent === "groq" ||
        agent === "all";
      const runFusion =
        agent === "fusion" || agent === "groq" || agent === "all";
      const runGroq = agent === "groq" || agent === "all";

      if (runQuality) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await axios.post(
          `${API_BASE}/api/v1/test/image-quality`,
          formData,
        );
        qualityResult = response.data;
        setResults((current) => ({ ...current, quality: qualityResult }));

        const unifaceForm = new FormData();
        unifaceForm.append("file", file);
        const unifaceResponse = await axios.post(
          `${API_BASE}/api/v1/step1/analyze`,
          unifaceForm,
        );
        unifaceResult = unifaceResponse.data;
        setResults((current) => ({ ...current, uniface: unifaceResult }));
      }

      if (
        agent === "acne" ||
        agent === "both" ||
        agent === "fusion" ||
        agent === "groq" ||
        agent === "all"
      ) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await axios.post(
          `${API_BASE}/api/v1/step2/detect-acne?use_sahi=false`,
          formData,
        );
        acneResult = response.data;
        setResults((current) => ({ ...current, acne: acneResult }));
      }

      if (
        agent === "skin" ||
        agent === "fusion" ||
        agent === "groq" ||
        agent === "all"
      ) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await axios.post(
          `${API_BASE}/api/v1/test/skin-attributes`,
          formData,
        );
        skinResult = response.data;
        setResults((current) => ({ ...current, skin: skinResult }));
      }

      if (runFusion) {
        const response = await axios.post(`${API_BASE}/api/v1/test/fusion`, {
          image_quality: qualityResult,
          acne: acneResult,
          skin_attributes: skinResult,
        });
        const fusionResult = response.data;
        setResults((current) => ({ ...current, fusion: fusionResult }));

        if (runGroq) {
          const groqResponse = await axios.post(
            `${API_BASE}/api/v1/test/groq-explanation`,
            fusionResult,
          );
          setResults((current) => ({ ...current, groq: groqResponse.data }));
        }
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          requestError.message ||
          "Không thể kết nối tới AI Face Service.",
      );
    } finally {
      setLoading(false);
    }
  };

  const quality = results.quality;
  const uniface = results.uniface;
  const acne = results.acne;
  const skin = results.skin;
  const fusion = results.fusion;
  const groq = results.groq;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f1f5f9",
        padding: "32px 16px 56px",
        color: "#0f172a",
        fontFamily: "Inter, sans-serif",
      }}
    >
      <div style={{ maxWidth: "1080px", margin: "0 auto" }}>
        <header style={{ marginBottom: "22px" }}>
          <div
            style={{
              color: "#4f46e5",
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            Developer test bench
          </div>
          <h1 style={{ margin: "7px 0", fontSize: "28px" }}>
            Kiểm thử AI phân tích da
          </h1>
          <p style={{ margin: 0, color: "#64748b" }}>
            Tải ảnh lên để kiểm tra các agent đã tích hợp. Ảnh được gửi tới
            backend AI Face Service tại {API_BASE}. Quality Agent và UniFace
            hiển thị kết quả riêng; UniFace bổ sung cảnh báo về góc mặt và khẩu
            trang như trang Face Analysis.
          </p>
        </header>

        <section
          style={{
            ...cardStyle,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "20px",
            alignItems: "start",
          }}
        >
          <div>
            <label
              htmlFor="agent-image"
              style={{ display: "block", fontWeight: 600, marginBottom: "8px" }}
            >
              Ảnh kiểm thử
            </label>
            <input
              id="agent-image"
              type="file"
              accept="image/*"
              onChange={onFileChange}
              style={{ width: "100%" }}
            />
            <p style={{ color: "#64748b", fontSize: "13px" }}>
              Chấp nhận ảnh JPG, PNG hoặc WebP; tối đa 5MB.
            </p>
            {file && (
              <div style={{ color: "#475569", fontSize: "13px" }}>
                {file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="agent-selector"
              style={{ display: "block", fontWeight: 600, marginBottom: "8px" }}
            >
              Agent cần chạy
            </label>
            <select
              id="agent-selector"
              value={agent}
              onChange={(event) => setAgent(event.target.value)}
              style={{
                width: "100%",
                padding: "10px",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                background: "white",
              }}
            >
              <option value="both">Quality + UniFace + Acne Agents</option>
              <option value="skin">Skin Attribute Agent</option>
              <option value="fusion">
                Fusion Agent (chạy 3 agent đầu vào)
              </option>
              <option value="groq">
                Groq Explanation Agent (chạy full pipeline)
              </option>
              <option value="all">Chạy full pipeline + Groq</option>
              <option value="quality">Quality Agent + UniFace</option>
              <option value="acne">Acne Agent (YOLOv8)</option>
            </select>
            <button
              type="button"
              disabled={!file || loading}
              onClick={runTests}
              style={{
                width: "100%",
                marginTop: "14px",
                padding: "12px",
                border: 0,
                borderRadius: "8px",
                color: "white",
                background: !file || loading ? "#94a3b8" : "#4f46e5",
                fontWeight: 700,
                cursor: !file || loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? "Đang chạy model..." : "Chạy kiểm thử"}
            </button>
          </div>

          {previewUrl && (
            <div>
              <div style={{ fontWeight: 600, marginBottom: "8px" }}>
                Ảnh đã chọn
              </div>
              <img
                src={previewUrl}
                alt="Ảnh đang kiểm thử"
                style={{
                  display: "block",
                  maxWidth: "100%",
                  maxHeight: "250px",
                  objectFit: "contain",
                  borderRadius: "8px",
                  background: "#e2e8f0",
                }}
              />
            </div>
          )}
        </section>

        {error && (
          <div
            role="alert"
            style={{
              marginTop: "16px",
              padding: "12px 16px",
              borderRadius: "8px",
              color: "#b91c1c",
              background: "#fef2f2",
              border: "1px solid #fecaca",
            }}
          >
            {error}
          </div>
        )}

        {quality && (
          <div style={{ marginTop: "18px" }}>
            <ResultCard title="Image Quality Agent">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                  gap: "10px",
                }}
              >
                <Metric
                  label="Chất lượng ảnh"
                  value={quality.acceptable ? "Đạt" : "Không đạt"}
                />
                <Metric
                  label="Khuôn mặt"
                  value={quality.face_detected ? "Đã phát hiện" : "Không thấy"}
                />
                <Metric
                  label="Kích thước"
                  value={`${quality.width} × ${quality.height}`}
                />
                <Metric label="Độ sáng" value={quality.brightness} />
                <Metric
                  label="Laplacian variance"
                  value={Number(quality.blur_score).toFixed(2)}
                />
              </div>
              {quality.warnings?.length > 0 && (
                <ul style={{ marginBottom: 0, color: "#b45309" }}>
                  {quality.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
            </ResultCard>
          </div>
        )}

        {uniface && (
          <div style={{ marginTop: "18px" }}>
            <ResultCard title="UniFace (Face Analysis)">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: "10px",
                }}
              >
                <Metric
                  label="Trạng thái"
                  value={uniface.valid ? "Hợp lệ" : "Cần cải thiện"}
                />
                <Metric label="Số khuôn mặt" value={uniface.face_count ?? 0} />
                <Metric
                  label="Điểm chất lượng UniFace"
                  value={
                    uniface.quality_score == null
                      ? "N/A"
                      : `${(Number(uniface.quality_score) * 100).toFixed(1)}%`
                  }
                />
                <Metric
                  label="Góc mặt (pitch / yaw / roll)"
                  value={
                    uniface.head_pose
                      ? `${Number(uniface.head_pose.pitch).toFixed(1)}° / ${Number(uniface.head_pose.yaw).toFixed(1)}° / ${Number(uniface.head_pose.roll).toFixed(1)}°`
                      : "N/A"
                  }
                />
                <Metric
                  label="Khẩu trang"
                  value={
                    uniface.face_states?.mask == null
                      ? "N/A"
                      : uniface.face_states.mask > 0.5
                        ? "Có"
                        : "Không"
                  }
                />
                <Metric
                  label="Kính râm"
                  value={
                    uniface.face_states?.sunglasses == null
                      ? "N/A"
                      : uniface.face_states.sunglasses > 0.5
                        ? "Có"
                        : "Không"
                  }
                />
              </div>
              {uniface.warnings?.length > 0 && (
                <ul style={{ marginBottom: 0, color: "#b45309" }}>
                  {uniface.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
            </ResultCard>
          </div>
        )}

        {acne && (
          <div style={{ marginTop: "18px" }}>
            <ResultCard title="Acne Agent (YOLOv8)">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: "10px",
                }}
              >
                <Metric
                  label="Tổng detection"
                  value={acne.total ?? acne.total_acne}
                />
                <Metric label="Mức độ" value={acne.overall_severity} />
                <Metric
                  label="Confidence trung bình"
                  value={`${(Number(acne.model_confidence || 0) * 100).toFixed(1)}%`}
                />
              </div>

              {acne.annotated_image && (
                <img
                  src={acne.annotated_image}
                  alt="Ảnh với các vùng phát hiện mụn"
                  style={{
                    display: "block",
                    maxWidth: "100%",
                    maxHeight: "500px",
                    objectFit: "contain",
                    margin: "18px auto",
                    borderRadius: "8px",
                  }}
                />
              )}

              <h3 style={{ fontSize: "15px", marginBottom: "10px" }}>
                Kết quả theo vùng
              </h3>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: "8px",
                }}
              >
                {Object.entries(acne.regions || {}).map(([name, stats]) => (
                  <Metric
                    key={name}
                    label={regionLabels[name] || name}
                    value={`${stats.count} · ${stats.severity}`}
                  />
                ))}
              </div>

              <details style={{ marginTop: "16px" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  Xem JSON response
                </summary>
                <pre
                  style={{
                    overflowX: "auto",
                    padding: "12px",
                    borderRadius: "8px",
                    background: "#0f172a",
                    color: "#e2e8f0",
                    fontSize: "12px",
                  }}
                >
                  {JSON.stringify(acne, null, 2)}
                </pre>
              </details>
            </ResultCard>
          </div>
        )}

        {skin && (
          <div style={{ marginTop: "18px" }}>
            <ResultCard title="Skin Attribute Agent (ResNet-50)">
              <p style={{ marginTop: 0, color: "#64748b" }}>
                Điểm dự đoán trên thang {skin.scale}; điểm càng cao thể hiện dấu
                hiệu càng rõ. Các thuộc tính có điểm cao nhất được liệt kê
                trước.
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "8px",
                }}
              >
                {skin.top_concern_attributes?.map(({ name, score }) => (
                  <Metric
                    key={name}
                    label={`Đáng chú ý · ${getSkinAttributeLabel(name)}`}
                    value={`${Number(score).toFixed(2)} / 5`}
                  />
                ))}
              </div>
              <h3 style={{ fontSize: "15px", margin: "18px 0 10px" }}>
                Toàn bộ 18 thuộc tính
              </h3>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "8px",
                }}
              >
                {Object.entries(skin.attributes || {}).map(([name, score]) => (
                  <Metric
                    key={name}
                    label={getSkinAttributeLabel(name)}
                    value={`${Number(score).toFixed(2)} / 5`}
                  />
                ))}
              </div>
              <details style={{ marginTop: "16px" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  Xem Skin Attribute JSON
                </summary>
                <pre
                  style={{
                    overflowX: "auto",
                    padding: "12px",
                    borderRadius: "8px",
                    background: "#0f172a",
                    color: "#e2e8f0",
                    fontSize: "12px",
                  }}
                >
                  {JSON.stringify(skin, null, 2)}
                </pre>
              </details>
            </ResultCard>
          </div>
        )}

        {fusion && (
          <div style={{ marginTop: "18px" }}>
            <ResultCard title="Fusion Agent">
              <p style={{ marginTop: 0, color: "#64748b" }}>
                Tổng hợp theo quy tắc từ chất lượng ảnh, YOLO và 18 thuộc tính;
                không sử dụng LLM.
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: "10px",
                }}
              >
                <Metric
                  label="Mức độ tổng hợp"
                  value={fusion.overall_severity}
                />
                <Metric label="Mức rủi ro" value={fusion.risk_level} />
                <Metric
                  label="Confidence (ước lượng)"
                  value={`${(Number(fusion.confidence || 0) * 100).toFixed(0)}%`}
                />
                <Metric
                  label="Khuyến nghị chuyên gia"
                  value={
                    fusion.requires_dermatologist ? "Nên cân nhắc" : "Chưa cần"
                  }
                />
              </div>
              {fusion.top_findings?.length > 0 && (
                <div style={{ marginTop: "16px" }}>
                  <strong>Phát hiện đáng chú ý</strong>
                  <ul style={{ marginBottom: 0 }}>
                    {fusion.top_findings.map((finding, index) => (
                      <li key={`${finding.source}-${finding.name}-${index}`}>
                        {finding.name}: {finding.severity}
                        {finding.score !== undefined
                          ? ` (${Number(finding.score).toFixed(2)} / 5)`
                          : ` (${finding.count} vùng mụn)`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {fusion.warnings?.length > 0 && (
                <ul style={{ color: "#b45309", marginBottom: 0 }}>
                  {fusion.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
            </ResultCard>
          </div>
        )}

        {groq && (
          <div style={{ marginTop: "18px" }}>
            <ResultCard title="Groq Explanation Agent">
              <p
                style={{
                  marginTop: 0,
                  color: "#334155",
                  lineHeight: 1.6,
                  whiteSpace: "pre-line",
                }}
              >
                {groq.summary}
              </p>
              {groq.recommendations?.length > 0 && (
                <>
                  <strong>Gợi ý</strong>
                  <ul>
                    {groq.recommendations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              )}
              {groq.lifestyle_advice?.length > 0 && (
                <>
                  <strong>Lưu ý sinh hoạt</strong>
                  <ul>
                    {groq.lifestyle_advice.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              )}
              {groq.follow_up_questions?.length > 0 && (
                <>
                  <strong>Câu hỏi thêm</strong>
                  <ul>
                    {groq.follow_up_questions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              )}
              <small style={{ color: "#64748b", whiteSpace: "pre-line" }}>
                {groq.safety?.message || groq.disclaimer}
              </small>
            </ResultCard>
          </div>
        )}

        {quality && (
          <details style={{ ...cardStyle, marginTop: "18px" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
              Xem Quality Agent JSON
            </summary>
            <pre style={{ overflowX: "auto", fontSize: "12px" }}>
              {JSON.stringify(quality, null, 2)}
            </pre>
          </details>
        )}
      </div>
    </main>
  );
}
