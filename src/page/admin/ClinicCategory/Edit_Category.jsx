import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditClinicCategory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    position: "",
    isactive: true,
  });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const loadMenu = async () => {
      try {
        const response = await fetch(`${API_URL}/api/clinic-category/${id}`);
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            data?.message || "Không thể tải thông tin danh mục dịch vụ",
          );
        setFormData({
          name: data.categoryname ?? data.name ?? "",
          description: data.description || "",
          position: data.position ?? "",
          isactive: data.isactive === true || data.isactive === 1,
        });
      } catch (error) {
        setMessage(error.message);
      } finally {
        setLoading(false);
      }
    };
    loadMenu();
  }, [id]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/clinic-category/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description,
          position: formData.position,
          isactive: formData.isactive ? 1 : 0,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Cập nhật danh mục dịch vụ thất bại");
      navigate("/admin/clinic-category");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading)
    return <div className="p-3">Đang tải dữ liệu danh mục dịch vụ...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa danh mục dịch vụ</h1>
      </div>
      <div style={{ padding: "0px 15px" }}>
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="pb-3">
            <label htmlFor="name" className="form-label">
              Tên danh mục
            </label>
            <input
              id="name"
              name="name"
              type="text"
              className="form-control"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>
          <div className="pb-3">
            <label htmlFor="description" className="form-label">
              Mô tả
            </label>
            <input
              id="description"
              name="description"
              type="text"
              className="form-control"
              value={formData.description}
              onChange={handleChange}
            />
          </div>
          <div className="pb-3">
            <label htmlFor="position" className="form-label">
              Vị trí
            </label>
            <input
              id="position"
              name="position"
              type="number"
              min="0"
              step="1"
              className="form-control"
              value={formData.position}
              onChange={handleChange}
              required
            />
          </div>
          <div className="pb-3">
            <input
              id="isActiveCheck"
              name="isactive"
              className="form-check-input me-2"
              type="checkbox"
              checked={formData.isactive}
              onChange={handleChange}
            />
            <label className="form-check-label" htmlFor="isActiveCheck">
              Hoạt động
            </label>
          </div>
          <div className="d-flex gap-2 mt-3">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Đang cập nhật..." : "Cập nhật"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(-1)}
            >
              Quay lại
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
