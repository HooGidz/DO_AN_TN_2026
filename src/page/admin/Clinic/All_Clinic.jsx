import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllClinicService() {
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(clinics);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  // Lấy danh sách clinic từ API Backend
  const fetchClinics = async () => {
    try {
      const response = await fetch(`${API_URL}/api/clinic`);
      if (!response.ok) {
        throw new Error("Không thể tải danh sách dịch vụ khám");
      }
      const data = await response.json();
      setClinics(Array.isArray(data) ? data : []);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClinics();
  }, []);

  // Xử lý Xóa Clinic
  const handleDelete = async (clinicId) => {
    const confirmed = window.confirm(
      "Bạn có chắc chắn muốn xoá clinic này không?",
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/api/clinic/${clinicId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Xoá clinic thất bại");
      }

      // Xoá thành công -> Cập nhật lại danh sách trên giao diện
      setClinics((prev) =>
        prev.filter(
          (item) =>
            (item.clinic_id ??
              item.Clinic_ID ??
              item.service_id ??
              item.Service_ID) !== clinicId,
        ),
      );
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý dịch vụ</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-clinic" className="btn btn-primary">
            Thêm mới
          </Link>
        </div>
      </div>

      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên, mã dịch vụ hoặc trạng thái..."
      />

      {/* Thông báo lỗi nếu có */}
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      {/* Bảng danh sách Clinic */}
      <div className="card table-responsive text-nowrap">
        <table className="table text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên dịch vụ</th>
              <th>Mã dịch vụ</th>
              <th>Ảnh</th>
              <th>Nổi bật</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {loading ? (
              <tr>
                <td colSpan="7" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : clinics.length === 0 ? (
              <tr>
                <td colSpan="7" className="text-center">
                  Chưa có dữ liệu clinic.
                </td>
              </tr>
            ) : (
              pageItems.map((clinic, index) => {
                const serviceId =
                  clinic.service_id ??
                  clinic.Service_ID ??
                  clinic.clinic_id ??
                  clinic.Clinic_ID;
                const name = clinic.servicename ?? clinic.ServiceName;
                const code = clinic.servicecode ?? clinic.ServiceCode;
                const image =
                  clinic.imagemain ??
                  clinic.ImageMain ??
                  clinic.image ??
                  clinic.Image;
                const isFeatured =
                  clinic.isfeatured ??
                  clinic.IsFeatured ??
                  clinic.position ??
                  clinic.Position;
                const isActive = clinic.isactive ?? clinic.IsActive;

                return (
                  <tr key={serviceId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <i className="fab fa-angular fa-lg text-danger me-3"></i>
                      <strong>{name}</strong>
                    </td>
                    <td>{code}</td>
                    <td>
                      {image ? (
                        <img
                          src={
                            image.startsWith("/")
                              ? `${API_URL}${image.replace("/uploads/banners/", "/media/banners/")}`
                              : `${API_URL}/media/banners/${image}`
                          }
                          alt={name}
                          style={{
                            height: "200px",
                            width: "200px",
                            objectFit: "contain",
                            borderRadius: "6px",
                          }}
                        />
                      ) : (
                        <span className="text-muted">Chưa có ảnh</span>
                      )}
                    </td>
                    <td>
                      {isFeatured == 1 || isFeatured === true ? (
                        <span className="badge bg-label-warning me-1">Có</span>
                      ) : (
                        <span className="badge bg-label-danger me-1">
                          Không
                        </span>
                      )}
                    </td>
                    <td>
                      {isActive == 1 || isActive === true ? (
                        <span className="badge bg-label-primary me-1">
                          Hoạt động
                        </span>
                      ) : (
                        <span className="badge bg-label-danger me-1">
                          Ngừng hoạt động
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-clinic/${serviceId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(serviceId)}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <PaginationFooter
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        pageSize={pageSize}
        total={filteredItems.length}
        itemLabel="dịch vụ"
      />
    </div>
  );
}
