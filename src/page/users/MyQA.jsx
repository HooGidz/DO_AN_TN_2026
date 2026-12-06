import React, { useState, useEffect, useCallback } from "react";
import Cookies from "js-cookie";
import { Link } from "react-router-dom";
import AccountSidebar from "../../component/AccountSidebar";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const getToken = () =>
  Cookies.get("userToken") ||
  localStorage.getItem("userToken") ||
  localStorage.getItem("HOOGI_user_token") ||
  "";

export default function MyQA() {
  const [qas, setQas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState("success");

  const showToast = (msg, type = "success") => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(""), 3500);
  };

  const fetchQas = useCallback(async () => {
    setLoading(true);
    try {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch(`${API_URL}/api/product-qa`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setQas(Array.isArray(data) ? data : []);
      else setQas([]);
    } catch (err) {
      setQas([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchQas, 0);
    return () => clearTimeout(timer);
  }, [fetchQas]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !question.trim()) {
      showToast("Vui lòng nhập đầy đủ tiêu đề và nội dung câu hỏi", "error");
      return;
    }
    try {
      const token = getToken();
      const content = `[Tiêu đề: ${title.trim()}]\n${question.trim()}`;
      const res = await fetch(`${API_URL}/api/product-qa`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: content }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast("Gửi câu hỏi thành công!", "success");
        setTitle("");
        setQuestion("");
        fetchQas();
      } else {
        showToast(data.message || "Gửi câu hỏi thất bại", "error");
      }
    } catch (err) {
      showToast("Có lỗi xảy ra khi gửi câu hỏi", "error");
    }
  };

  return (
    <div className="my-qa-layout">
      <div className="order-detail-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep">
          <img
            width="10"
            height="10"
            src="https://img.icons8.com/ios-filled/50/forward--v1.png"
            alt="forward--v1"
          />
        </span>
        <Link to="/user/hoi-dap">Hỏi đáp</Link>
      </div>
      <div className="home2-shell my-qa-container">
        <div className="my-qa-sidebar-col">
          <AccountSidebar />
        </div>
        <main className="my-qa-main-col">
          <div className="my-qa-main-card">
            <h1 className="my-qa-title">Hỏi đáp của tôi</h1>
            {toastMessage && (
              <div className={`my-qa-toast my-qa-toast--${toastType}`}>
                {toastMessage}
              </div>
            )}
            <div className="my-qa-list-section">
              {loading ? (
                <div className="my-qa-loading">Đang tải danh sách...</div>
              ) : qas.length === 0 ? (
                <div className="my-qa-empty">Bạn chưa có câu hỏi nào.</div>
              ) : (
                <div className="my-qa-list">
                  {qas.map((qa) => (
                    <div key={qa.qa_id} className="my-qa-item">
                      <div className="my-qa-item-header">
                        <span className="my-qa-date">
                          Ngày:{" "}
                          {qa.createddate
                            ? new Date(qa.createddate).toLocaleString("vi-VN")
                            : "—"}
                        </span>
                        <div
                          style={{
                            display: "flex",
                            gap: "8px",
                            alignItems: "center",
                          }}
                        >
                          <span
                            className="my-qa-status"
                            style={{
                              backgroundColor: qa.isactive
                                ? "#d1fae5"
                                : "#f3f4f6",
                              color: qa.isactive ? "#065f46" : "#4b5563",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              fontSize: "12px",
                              fontWeight: "500",
                            }}
                          >
                            {qa.isactive ? "Hiển thị" : "Đã ẩn"}
                          </span>
                          <span
                            className={`my-qa-status ${qa.answer ? "my-qa-status--answered" : "my-qa-status--pending"}`}
                          >
                            {qa.answer ? "Đã trả lời" : "Chờ trả lời"}
                          </span>
                        </div>
                      </div>
                      {qa.item_name && (
                        <div
                          className="my-qa-item-target"
                          style={{
                            fontSize: "13px",
                            color: "#4b5563",
                            marginBottom: "8px",
                          }}
                        >
                          <strong>
                            Tên{" "}
                            {qa.target_type === "service"
                              ? "Dịch vụ"
                              : "Sản phẩm"}
                            :
                          </strong>{" "}
                          {qa.item_name}
                        </div>
                      )}

                      <div className="my-qa-content">
                        <strong>Nội dung:</strong>
                        <div
                          style={{
                            whiteSpace: "pre-wrap",
                            marginTop: "4px",
                            color: "#1f2937",
                          }}
                        >
                          {qa.question}
                        </div>
                      </div>

                      {qa.answer ? (
                        <div
                          className="my-qa-reply"
                          style={{ marginTop: "12px" }}
                        >
                          <strong>Phản hồi từ quản trị viên:</strong>
                          <div
                            style={{
                              whiteSpace: "pre-wrap",
                              marginTop: "4px",
                              color: "#374151",
                            }}
                          >
                            {qa.answer}
                          </div>
                          {qa.answeredat && (
                            <div
                              className="my-qa-reply-date"
                              style={{ marginTop: "6px" }}
                            >
                              <small style={{ color: "#6b7280" }}>
                                Thời gian phản hồi:{" "}
                                {new Date(qa.answeredat).toLocaleString(
                                  "vi-VN",
                                )}
                              </small>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          style={{
                            marginTop: "10px",
                            fontSize: "13px",
                            color: "#d97706",
                            fontStyle: "italic",
                          }}
                        >
                          Câu hỏi của bạn đang chờ quản trị viên xem xét và phản
                          hồi.
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
      <div className="account-card" style={{ marginTop: "20px" }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
