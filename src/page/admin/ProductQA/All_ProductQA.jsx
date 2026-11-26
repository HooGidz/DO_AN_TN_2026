import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const PRODUCT_QA_API = `${API_URL}/api/admin/product-qa`;
const formatDate = (value) =>
  value ? new Date(value).toLocaleString("vi-VN") : "—";

export default function AllProductQA() {
  const [qas, setQas] = useState([]);
  const [filters, setFilters] = useState({
    search: "",
    isapproved: "",
    isactive: "",
    type: "ALL",
    page: 1,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [replyQa, setReplyQa] = useState(null);
  const [reply, setReply] = useState("");
  const [replyActive, setReplyActive] = useState(true);
  const [replySaving, setReplySaving] = useState(false);
  const [visibilityUpdatingId, setVisibilityUpdatingId] = useState(null);

  const loadQas = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: filters.page, limit: 20 });
      if (filters.search.trim()) params.set("search", filters.search.trim());
      if (filters.isapproved) params.set("isapproved", filters.isapproved);
      if (filters.isactive) params.set("isactive", filters.isactive);
      if (filters.type && filters.type !== "ALL")
        params.set("type", filters.type);
      const response = await fetch(`${PRODUCT_QA_API}?${params}`);
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể tải danh sách hỏi đáp");
      setQas(Array.isArray(data?.data) ? data.data : []);
      setPagination(data?.pagination || { page: 1, limit: 20, total: 0 });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const timer = setTimeout(loadQas, 0);
    return () => clearTimeout(timer);
  }, [loadQas]);

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa câu hỏi này không?")) return;
    const response = await fetch(`${PRODUCT_QA_API}/${id}`, {
      method: "DELETE",
    });
    const data = await response.json().catch(() => null);
    if (!response.ok)
      return setMessage(data?.message || "Xóa câu hỏi thất bại");
    loadQas();
  };

  const handleToggleVisibility = async (qa) => {
    const isActive = qa.isactive === true || qa.isactive === 1;
    const nextIsActive = !isActive;
    const action = nextIsActive ? "hiển thị" : "ẩn";
    if (!window.confirm(`Bạn có chắc chắn muốn ${action} câu hỏi này không?`)) {
      return;
    }

    setVisibilityUpdatingId(qa.qa_id);
    setMessage("");
    try {
      const response = await fetch(`${PRODUCT_QA_API}/${qa.qa_id}/visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isactive: nextIsActive }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || `Không thể ${action} câu hỏi`);
      }
      await loadQas();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setVisibilityUpdatingId(null);
    }
  };

  const openReply = (qa) => {
    setReplyQa(qa);
    setReply(qa.answer || "");
    setReplyActive(qa.isactive !== false && qa.isactive !== 0);
    setMessage("");
  };

  const closeReply = () => {
    if (replySaving) return;
    setReplyQa(null);
    setReply("");
  };

  const handleReply = async (event) => {
    event.preventDefault();
    if (!reply.trim()) {
      setMessage("Nội dung phản hồi không được để trống");
      return;
    }

    setReplySaving(true);
    setMessage("");
    try {
      const response = await fetch(`${PRODUCT_QA_API}/${replyQa.qa_id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answer: reply.trim(),
          isactive: replyActive,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.message || "Không thể gửi phản hồi");
      }
      closeReply();
      await loadQas();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setReplySaving(false);
    }
  };

  const totalPages = Math.max(
    1,
    Math.ceil(pagination.total / pagination.limit),
  );
  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý hỏi đáp</h1>
        <Link to="/admin/create-product-qa" className="btn btn-primary">
          Thêm câu hỏi
        </Link>
      </div>
      {message && <div className="alert alert-danger">{message}</div>}
      <div
        className="btn-group mb-3"
        role="group"
        aria-label="Lọc loại hỏi đáp"
      >
        {[
          { value: "ALL", label: "Tất cả" },
          { value: "product", label: "Sản phẩm" },
          { value: "service", label: "Dịch vụ" },
        ].map((tab) => (
          <button
            key={tab.value}
            type="button"
            className={`btn ${filters.type === tab.value ? "btn-primary" : "btn-outline-primary"}`}
            aria-pressed={filters.type === tab.value}
            onClick={() =>
              setFilters((current) => ({
                ...current,
                type: tab.value,
                page: 1,
              }))
            }
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="row g-2 mb-3">
        <div className="col-md-5">
          <input
            className="form-control"
            placeholder="Tìm sản phẩm, dịch vụ, người hỏi, nội dung..."
            value={filters.search}
            onChange={(e) =>
              setFilters((current) => ({
                ...current,
                search: e.target.value,
                page: 1,
              }))
            }
          />
        </div>
        {/* <div className="col-md-3">
          <select
            className="form-select"
            value={filters.isapproved}
            onChange={(e) =>
              setFilters((current) => ({
                ...current,
                isapproved: e.target.value,
                page: 1,
              }))
            }
          >
            <option value="">Tất cả duyệt</option>
            <option value="1">Đã duyệt</option>
            <option value="0">Chờ duyệt</option>
          </select>
        </div> */}
        <div className="col-md-3">
          <select
            className="form-select"
            value={filters.isactive}
            onChange={(e) =>
              setFilters((current) => ({
                ...current,
                isactive: e.target.value,
                page: 1,
              }))
            }
          >
            <option value="">Tất cả hiển thị</option>
            <option value="1">Đang hiển thị</option>
            <option value="0">Đang ẩn</option>
          </select>
        </div>
      </div>
      <div className="table-responsive">
        <table className="table align-middle text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>SẢN PHẨM / DỊCH VỤ</th>
              <th>Người hỏi</th>
              <th>Câu hỏi</th>
              <th>Phản hồi</th>
              <th>Trạng thái</th>
              <th>Ngày tạo</th>
              <th>Hành động</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : qas.length === 0 ? (
              <tr>
                <td colSpan="8" className="text-center">
                  Chưa có câu hỏi.
                </td>
              </tr>
            ) : (
              qas.map((qa, key) => (
                <tr key={qa.qa_id}>
                  <td>{key + 1}</td>
                  <td>
                    <div className="fw-semibold">
                      {qa.item_name ||
                        qa.product_name ||
                        qa.service_name ||
                        (qa.product_id
                          ? `Sản phẩm #${qa.product_id}`
                          : qa.service_id
                            ? `Dịch vụ #${qa.service_id}`
                            : "—")}
                    </div>
                    <div className="mt-1">
                      {qa.service_id || qa.target_type === "service" ? (
                        <span className="badge bg-label-info">Dịch vụ</span>
                      ) : (
                        <span className="badge bg-label-primary">Sản phẩm</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {qa.account_fullname ||
                      qa.username ||
                      qa.account_username ||
                      qa.email ||
                      "Khách"}
                  </td>
                  <td
                    className="text-wrap text-center"
                    style={{
                      minWidth: 220,
                      maxWidth: 320,
                      verticalAlign: "middle",
                    }}
                  >
                    {qa.question}
                  </td>
                  <td
                    className="text-wrap text-center"
                    style={{
                      minWidth: 220,
                      maxWidth: 320,
                      verticalAlign: "middle",
                    }}
                  >
                    {qa.answer || "Chưa phản hồi"}
                  </td>
                  <td className="text-center">
                    {/* <div>
                      {qa.isapproved ? (
                        <span className="badge bg-label-primary">Đã duyệt</span>
                      ) : (
                        <span className="badge bg-label-warning">
                          Chờ duyệt
                        </span>
                      )}
                    </div> */}
                    <div>
                      {qa.isactive ? (
                        <span className="badge bg-label-success">Hiển thị</span>
                      ) : (
                        <span className="badge bg-label-secondary">Ẩn</span>
                      )}
                    </div>
                  </td>
                  <td>{formatDate(qa.createddate)}</td>
                  <td className="text-center">
                    <div className="d-flex justify-content-center align-items-center flex-wrap gap-2">
                      {/* <Link
                        to={`/admin/edit-product-qa/${qa.qa_id}`}
                        className="btn btn-sm btn-outline-primary"
                      >
                        Sửa
                      </Link> */}
                      <button
                        type="button"
                        className={`btn btn-sm ${qa.isactive ? "btn-outline-warning" : "btn-outline-primary"}`}
                        onClick={() => handleToggleVisibility(qa)}
                        disabled={visibilityUpdatingId === qa.qa_id}
                      >
                        {visibilityUpdatingId === qa.qa_id
                          ? "Đang cập nhật..."
                          : qa.isactive
                            ? "Ẩn"
                            : "Hiện"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-success"
                        onClick={() => openReply(qa)}
                      >
                        Phản hồi
                      </button>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(qa.qa_id)}
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="d-flex justify-content-between align-items-center">
          <span>Tổng {pagination.total} câu hỏi</span>
          <div className="btn-group">
            <button
              className="btn btn-outline-secondary"
              disabled={pagination.page <= 1}
              onClick={() =>
                setFilters((current) => ({
                  ...current,
                  page: current.page - 1,
                }))
              }
            >
              Trước
            </button>
            <button
              className="btn btn-outline-secondary"
              disabled={pagination.page >= totalPages}
              onClick={() =>
                setFilters((current) => ({
                  ...current,
                  page: current.page + 1,
                }))
              }
            >
              Sau
            </button>
          </div>
        </div>
      )}
      {replyQa && (
        <div
          className="modal fade show d-block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="productQaReplyTitle"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeReply();
          }}
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title" id="productQaReplyTitle">
                  Phản hồi nhanh
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Đóng"
                  onClick={closeReply}
                  disabled={replySaving}
                />
              </div>
              <form onSubmit={handleReply}>
                <div className="modal-body">
                  <div className="mb-3">
                    <div className="text-muted small mb-1">
                      {replyQa.product_name ||
                        `Sản phẩm #${replyQa.product_id}`}
                    </div>
                    <div className="border rounded p-2 bg-light">
                      {replyQa.question}
                    </div>
                  </div>
                  <label
                    htmlFor="quick-product-qa-reply"
                    className="form-label"
                  >
                    Nội dung phản hồi
                  </label>
                  <textarea
                    id="quick-product-qa-reply"
                    className="form-control"
                    rows="5"
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    placeholder="Nhập câu trả lời cho khách hàng..."
                    autoFocus
                    required
                  />
                  <label className="form-check mt-3">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      checked={replyActive}
                      onChange={(event) => setReplyActive(event.target.checked)}
                    />
                    <span className="form-check-label">Hiển thị phản hồi</span>
                  </label>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={closeReply}
                    disabled={replySaving}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="btn btn-success"
                    disabled={replySaving || !reply.trim()}
                  >
                    {replySaving ? "Đang gửi..." : "Gửi phản hồi"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
