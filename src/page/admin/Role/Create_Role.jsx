import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function CreateRole() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    rolename: "",
    description: "",
    status: true,
  });
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, status: form.status ? 1 : 0 }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể thêm vai trò");
      navigate("/admin/role");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Thêm vai trò</h1>
      </div>
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="row">
          <div className="col-md-6 pb-3">
            <label htmlFor="rolename" className="form-label">
              Tên vai trò
            </label>
            <input
              id="rolename"
              name="rolename"
              className="form-control"
              value={form.rolename}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  rolename: event.target.value,
                }))
              }
              autoFocus
              required
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="status" className="form-label">
              Trạng thái
            </label>
            <select
              id="status"
              name="status"
              className="form-select"
              value={form.status ? "1" : "0"}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value === "1",
                }))
              }
            >
              <option value="1">Hoạt động</option>
              <option value="0">Ngừng hoạt động</option>
            </select>
          </div>
          <div className="col-12 pb-3">
            <label htmlFor="description" className="form-label">
              Mô tả
            </label>
            <textarea
              id="description"
              name="description"
              className="form-control"
              rows="3"
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </div>
        </div>
        <div className="d-flex gap-2 mt-2">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Đang thêm..." : "Thêm vai trò"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/admin/role")}
          >
            Quay lại
          </button>
        </div>
      </form>
    </div>
  );
}
