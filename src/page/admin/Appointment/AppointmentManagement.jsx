import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const formatMoney = (val) => `${Number(val || 0).toLocaleString("vi-VN")} đ`;
const formatDate = (val) => (val ? new Date(val).toLocaleDateString("vi-VN") : "—");

const getStatusBadge = (status) => {
  const s = String(status || "").trim().toUpperCase();
  if (s === "COMPLETED") return <span className="badge bg-label-success me-1">Đã hoàn thành</span>;
  if (s === "CANCELLED") return <span className="badge bg-label-danger me-1">Đã hủy</span>;
  if (s === "CONFIRMED") return <span className="badge bg-label-primary me-1">Đã xác nhận</span>;
  return <span className="badge bg-label-warning me-1">Chờ xác nhận</span>;
};

export default function AppointmentManagement() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");

  const { filteredItems, setSearchTerm } = useAdminSearch(appointments, [
    "customer_name",
    "customer_phone",
    "service_name",
  ]);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  const fetchAppointments = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/admin/appointments`);
      if (!response.ok) {
        throw new Error("Không thể tải danh sách lịch hẹn");
      }
      const data = await response.json();
      setAppointments(Array.isArray(data.data) ? data.data : []);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  const handleUpdateStatus = async (appointmentId, newStatus) => {
    let confirmMsg = "Bạn có chắc chắn muốn thay đổi trạng thái lịch hẹn này không?";
    if (newStatus === "CONFIRMED") {
      confirmMsg = "Bạn có chắc chắn muốn xác nhận lịch hẹn này không?";
    } else if (newStatus === "COMPLETED") {
      confirmMsg = "Bạn có chắc chắn muốn đánh dấu hoàn thành lịch hẹn này không?";
    } else if (newStatus === "CANCELLED") {
      confirmMsg = "Bạn có chắc chắn muốn hủy lịch hẹn này không?";
    }

    if (!window.confirm(confirmMsg)) return;

    try {
      const response = await fetch(`${API_URL}/api/admin/appointments/${appointmentId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!response.ok) throw new Error("Cập nhật trạng thái thất bại");
      setNotice("Cập nhật trạng thái thành công");
      fetchAppointments();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (appointmentId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa lịch hẹn này không?")) return;
    try {
      const response = await fetch(`${API_URL}/api/admin/appointments/${appointmentId}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Xóa lịch hẹn thất bại");
      setNotice("Xóa lịch hẹn thành công");
      setAppointments((prev) => prev.filter((item) => item.appointment_id !== appointmentId));
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý Lịch hẹn Dịch vụ Clinic</h1>
        <div className="admin-page-actions d-flex gap-2 align-items-center">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-appointment" className="btn btn-primary">
            Thêm mới
          </Link>
        </div>
      </div>

      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên khách hàng, số điện thoại hoặc dịch vụ..."
      />

      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      {notice && (
        <div className="alert alert-success" role="alert">
          {notice}
          <button
            type="button"
            className="btn-close float-end"
            onClick={() => setNotice("")}
          ></button>
        </div>
      )}

      <div className="card table-responsive text-nowrap">
        <table className="table text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>Khách hàng</th>
              <th>Dịch vụ khám</th>
              <th>Ngày & Giờ hẹn</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {loading ? (
              <tr>
                <td colSpan="7" className="text-center py-4">
                  Đang tải dữ liệu lịch hẹn...
                </td>
              </tr>
            ) : filteredItems.length === 0 ? (
              <tr>
                <td colSpan="7" className="text-center py-4 text-muted">
                  Chưa có dữ liệu lịch hẹn nào.
                </td>
              </tr>
            ) : (
              pageItems.map((item, index) => (
                <tr key={item.appointment_id}>
                  <td>{startIndex + index + 1}</td>
                  <td className="text-start">
                    <strong>{item.customer_name}</strong>
                    <div>
                      <small className="text-muted">
                        <i className="bx bx-phone me-1"></i>
                        {item.customer_phone}
                      </small>
                    </div>
                  </td>
                  <td className="text-start">
                    <span className="fw-semibold text-primary">
                      {item.service_name || `Dịch vụ #${item.service_id}`}
                    </span>
                  </td>
                  <td>
                    <div>{formatDate(item.appointment_date)}</div>
                    <span className="badge bg-label-secondary">
                      {item.appointment_time}
                    </span>
                  </td>
                  <td className="fw-bold text-success">
                    {formatMoney(item.total_price)}
                  </td>
                  <td>{getStatusBadge(item.status)}</td>
                  <td>
                    <div className="d-flex justify-content-center gap-1">
                      {item.status !== "CONFIRMED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          title="Xác nhận"
                          onClick={() =>
                            handleUpdateStatus(item.appointment_id, "CONFIRMED")
                          }
                        >
                          Xác nhận
                        </button>
                      )}
                      {item.status !== "COMPLETED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success"
                          title="Hoàn thành"
                          onClick={() =>
                            handleUpdateStatus(item.appointment_id, "COMPLETED")
                          }
                        >
                          Hoàn thành
                        </button>
                      )}
                      {item.status !== "CANCELLED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-warning"
                          title="Hủy"
                          onClick={() =>
                            handleUpdateStatus(item.appointment_id, "CANCELLED")
                          }
                        >
                          Hủy
                        </button>
                      )}
                      <Link
                        to={`/admin/edit-appointment/${item.appointment_id}`}
                        className="btn btn-sm btn-outline-secondary"
                        title="Sửa"
                      >
                        Sửa
                      </Link>

                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        title="Xóa"
                        onClick={() => handleDelete(item.appointment_id)}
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
      <PaginationFooter
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        pageSize={pageSize}
        total={filteredItems.length}
        itemLabel="lịch hẹn"
      />
    </div>
  );
}
