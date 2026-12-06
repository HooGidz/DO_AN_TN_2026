import React, { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditAppointment() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [services, setServices] = useState([]);
  const [formData, setFormData] = useState({
    service_id: "",
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    appointment_date: "",
    appointment_time: "",
    total_price: "",
    status: "PENDING",
    note: "",
  });

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch(`${API_URL}/api/admin/appointments/${id}`);
        if (!response.ok) throw new Error("Không thể tải thông tin lịch hẹn");
        const result = await response.json();
        
        if (result.success && result.data) {
          const app = result.data;
          let formattedDate = "";
          if (app.appointment_date) {
            formattedDate = new Date(app.appointment_date).toISOString().split("T")[0];
          }

          let formattedTime = app.appointment_time || "";
          if (formattedTime.length > 5) {
            formattedTime = formattedTime.substring(0, 5);
          }

          setFormData({
            service_id: app.service_id || "",
            customer_name: app.customer_name || "",
            customer_phone: app.customer_phone || "",
            customer_email: app.customer_email || "",
            appointment_date: formattedDate,
            appointment_time: formattedTime,
            total_price: app.total_price || "",
            status: app.status || "PENDING",
            note: app.note || "",
          });
        }

        if (Array.isArray(result.services)) {
          setServices(result.services);
        }
      } catch (err) {
        setMessage(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === "service_id") {
        const selectedSvc = services.find((s) => String(s.service_id) === String(value));
        if (selectedSvc) {
          updated.total_price = selectedSvc.price || 0;
        }
      }
      return updated;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/api/admin/appointments/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || "Không thể cập nhật lịch hẹn");

      navigate("/admin/appointments");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };


  if (loading) {
    return (
      <div className="p-4 text-center">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Đang tải...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Chỉnh sửa lịch hẹn #{id}</h1>
        <Link to="/admin/appointments" className="btn btn-secondary">
          Quay lại
        </Link>
      </div>

      <div className="card mb-4">
        <div className="card-body">
          {message && (
            <div className="alert alert-danger" role="alert">
              {message}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="row">
              <div className="mb-3 col-md-6">
                <label htmlFor="service_id" className="form-label">
                  Dịch vụ khám <span className="text-danger">*</span>
                </label>
                <select
                  id="service_id"
                  name="service_id"
                  className="form-select"
                  value={formData.service_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Chọn dịch vụ khám</option>
                  {services.map((svc) => (
                    <option key={svc.service_id} value={svc.service_id}>
                      {svc.servicename} ({Number(svc.price || 0).toLocaleString("vi-VN")} đ)
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="status" className="form-label">
                  Trạng thái
                </label>
                <select
                  id="status"
                  name="status"
                  className="form-select"
                  value={formData.status}
                  onChange={handleChange}
                >
                  <option value="PENDING">Chờ xác nhận</option>
                  <option value="CONFIRMED">Đã xác nhận</option>
                  <option value="COMPLETED">Đã hoàn thành</option>
                  <option value="CANCELLED">Đã hủy</option>
                </select>
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="customer_name" className="form-label">
                  Tên khách hàng <span className="text-danger">*</span>
                </label>
                <input
                  id="customer_name"
                  name="customer_name"
                  type="text"
                  className="form-control"
                  value={formData.customer_name}
                  onChange={handleChange}
                  placeholder="Nhập họ tên khách hàng"
                  required
                  autoComplete="off"
                />
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="customer_phone" className="form-label">
                  Số điện thoại <span className="text-danger">*</span>
                </label>
                <input
                  id="customer_phone"
                  name="customer_phone"
                  type="text"
                  className="form-control"
                  value={formData.customer_phone}
                  onChange={handleChange}
                  placeholder="Nhập số điện thoại"
                  required
                  autoComplete="off"
                />
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="customer_email" className="form-label">
                  Email khách hàng
                </label>
                <input
                  id="customer_email"
                  name="customer_email"
                  type="email"
                  className="form-control"
                  value={formData.customer_email}
                  onChange={handleChange}
                  placeholder="Nhập email (tuỳ chọn)"
                  autoComplete="off"
                />
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="total_price" className="form-label">
                  Tổng tiền (VNĐ)
                </label>
                <input
                  id="total_price"
                  name="total_price"
                  type="number"
                  className="form-control"
                  value={formData.total_price}
                  onChange={handleChange}
                  placeholder="0"
                />
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="appointment_date" className="form-label">
                  Ngày hẹn <span className="text-danger">*</span>
                </label>
                <input
                  id="appointment_date"
                  name="appointment_date"
                  type="date"
                  className="form-control"
                  value={formData.appointment_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="mb-3 col-md-6">
                <label htmlFor="appointment_time" className="form-label">
                  Giờ hẹn <span className="text-danger">*</span>
                </label>
                <input
                  id="appointment_time"
                  name="appointment_time"
                  type="time"
                  className="form-control"
                  value={formData.appointment_time}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="mb-3 col-12">
                <label htmlFor="note" className="form-label">
                  Ghi chú
                </label>
                <textarea
                  id="note"
                  name="note"
                  className="form-control"
                  rows="3"
                  value={formData.note}
                  onChange={handleChange}
                  placeholder="Ghi chú thêm về lịch hẹn..."
                ></textarea>
              </div>
            </div>

            <div className="mt-4">
              <button
                type="submit"
                className="btn btn-primary me-2"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Đang xử lý..." : "Cập nhật lịch hẹn"}
              </button>
              <Link to="/admin/appointments" className="btn btn-outline-secondary">
                Hủy
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
