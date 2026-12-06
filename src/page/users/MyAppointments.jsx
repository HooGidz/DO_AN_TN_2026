import { useCallback, useEffect, useState } from "react";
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

const STATUS_LABELS = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã hủy",
};

const formatAppointmentDate = (value) => {
  const [year, month, day] = String(value || "").slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year.slice(-2)}` : "—";
};

const formatPrice = (value) =>
  `${Number(value || 0).toLocaleString("vi-VN")} đ`;

export default function MyAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelingId, setCancelingId] = useState(null);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/appointment/my`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Không thể tải lịch hẹn");
      }
      setAppointments(Array.isArray(result.data) ? result.data : []);
    } catch (loadError) {
      console.error("Load personal appointments error:", loadError);
      setError(loadError.message || "Không thể tải lịch hẹn");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadAppointments, 0);
    return () => window.clearTimeout(timer);
  }, [loadAppointments]);

  const handleCancelAppointment = async (appointment) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn hủy lịch hẹn "${appointment.service_name}" vào ${formatAppointmentDate(appointment.appointment_date)} lúc ${appointment.appointment_time}?`,
      )
    ) {
      return;
    }

    setCancelingId(appointment.appointment_id);
    setCancelError("");
    try {
      const response = await fetch(
        `${API_URL}/api/appointment/${appointment.appointment_id}/cancel`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Không thể hủy lịch hẹn");
      }

      setAppointments((currentAppointments) =>
        currentAppointments.map((currentAppointment) =>
          currentAppointment.appointment_id === appointment.appointment_id
            ? { ...currentAppointment, status: "CANCELLED", can_cancel: false }
            : currentAppointment,
        ),
      );
    } catch (cancelRequestError) {
      console.error("Cancel personal appointment error:", cancelRequestError);
      setCancelError(
        cancelRequestError.message || "Không thể hủy lịch hẹn",
      );
    } finally {
      setCancelingId(null);
    }
  };

  return (
    <div className="my-orders-layout my-appointments-layout">
      <div className="order-detail-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep">›</span>
        <span>Lịch hẹn của tôi</span>
      </div>

      <div className="my-orders-container">
        <div className="my-orders-sidebar-col">
          <AccountSidebar />
        </div>

        <main className="my-orders-main-col">
          <header className="my-orders-header-card my-appointments-header">
            <div>
              <h1 className="my-orders-title">Lịch hẹn của tôi</h1>
              <p>Theo dõi và quản lý các lịch hẹn dịch vụ tại HOOGI.</p>
            </div>
            <Link
              to="/user/clinic-services"
              className="my-appointments-book-link"
            >
              Đặt lịch mới
            </Link>
          </header>

          {cancelError && (
            <div className="my-appointments-error" role="alert">
              {cancelError}
            </div>
          )}

          {loading ? (
            <div className="my-appointments-state" role="status">
              Đang tải lịch hẹn...
            </div>
          ) : error ? (
            <div className="my-appointments-state my-appointments-state-error">
              <p>{error}</p>
              <button type="button" onClick={loadAppointments}>
                Thử tải lại
              </button>
            </div>
          ) : appointments.length === 0 ? (
            <div className="my-appointments-state">
              <h2>Bạn chưa có lịch hẹn nào</h2>
              <p>Các lịch hẹn dịch vụ của bạn sẽ hiển thị tại đây.</p>
              <Link to="/user/clinic-services">Khám phá dịch vụ</Link>
            </div>
          ) : (
            <div className="my-appointments-list">
              {appointments.map((appointment) => {
                const status = String(appointment.status || "PENDING").toUpperCase();
                return (
                  <article
                    className="my-appointment-card"
                    key={appointment.appointment_id}
                  >
                    <header className="my-appointment-card-header">
                      <div>
                        <span className="my-appointment-eyebrow">
                          LỊCH HẸN #{appointment.appointment_id}
                        </span>
                        <h2>{appointment.service_name || "Dịch vụ HOOGI"}</h2>
                      </div>
                      <span
                        className={`my-appointment-status is-${status.toLowerCase()}`}
                      >
                        {STATUS_LABELS[status] || status}
                      </span>
                    </header>

                    <div className="my-appointment-details">
                      <div>
                        <span>Ngày hẹn</span>
                        <strong>
                          {formatAppointmentDate(appointment.appointment_date)}
                        </strong>
                      </div>
                      <div>
                        <span>Giờ hẹn</span>
                        <strong>{appointment.appointment_time || "—"}</strong>
                      </div>
                      <div>
                        <span>Chi phí dự kiến</span>
                        <strong>{formatPrice(appointment.total_price)}</strong>
                      </div>
                      <div>
                        <span>Người đặt</span>
                        <strong>{appointment.customer_name || "—"}</strong>
                      </div>
                      <div>
                        <span>Số điện thoại</span>
                        <strong>{appointment.customer_phone || "—"}</strong>
                      </div>
                    </div>

                    {appointment.note && (
                      <p className="my-appointment-note">
                        <strong>Ghi chú:</strong> {appointment.note}
                      </p>
                    )}

                    {appointment.can_cancel && (
                      <footer className="my-appointment-actions">
                        <button
                          type="button"
                          onClick={() => handleCancelAppointment(appointment)}
                          disabled={cancelingId === appointment.appointment_id}
                        >
                          {cancelingId === appointment.appointment_id
                            ? "Đang hủy..."
                            : "Hủy lịch hẹn"}
                        </button>
                      </footer>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>
      <div className="account-card" style={{ marginTop: "20px" }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
