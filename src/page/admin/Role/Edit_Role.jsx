import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditRole() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    rolename: "",
    description: "",
    status: true,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/role/${id}`)
      .then(async (response) => {
        const role = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(role?.message || "Không thể tải thông tin vai trò");
        if (!active) return;
        setForm({
          rolename: role.rolename ?? role.RoleName ?? "",
          description: role.description ?? role.Description ?? "",
          status:
            (role.isactive ?? role.IsActive ?? role.status ?? role.Status) ===
              true ||
            Number(
              role.isactive ?? role.IsActive ?? role.status ?? role.Status,
            ) === 1,
        });
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/role/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, status: form.status ? 1 : 0 }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể cập nhật vai trò");
      navigate("/admin/role");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading)
    return <div className="p-3">Đang tải thông tin vai trò...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa vai trò</h1>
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
            {isSubmitting ? "Đang cập nhật..." : "Cập nhật vai trò"}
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
