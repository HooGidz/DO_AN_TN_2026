import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllBanner() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(banners);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  // Lấy danh sách banner từ API Backend
  const fetchBanners = async () => {
    try {
      const response = await fetch(`${API_URL}/api/banner`);
      if (!response.ok) {
        throw new Error("Không thể tải danh sách banner");
      }
      const data = await response.json();
      setBanners(Array.isArray(data) ? data : []);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
  }, []);

  // Xử lý Xóa Banner
  const handleDelete = async (bannerId) => {
    const confirmed = window.confirm(
      "Bạn có chắc chắn muốn xoá banner này không?",
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/api/banner/${bannerId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Xoá banner thất bại");
      }

      // Xoá thành công -> Cập nhật lại danh sách trên giao diện
      setBanners((prev) =>
        prev.filter((item) => (item.banner_id ?? item.Banner_ID) !== bannerId),
      );
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý thanh banner</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-banner" className="btn btn-primary">
            Thêm mới
          </Link>
        </div>
      </div>

      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên banner, vị trí hoặc trạng thái..."
      />

      {/* Thông báo lỗi nếu có */}
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      {/* Bảng danh sách Banner */}
      <div className="card table-responsive text-nowrap">
        <table className="table text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên banner</th>
              <th>Ảnh</th>
              <th>Vị trí</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {loading ? (
              <tr>
                <td colSpan="6" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : banners.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center">
                  Chưa có dữ liệu banner.
                </td>
              </tr>
            ) : (
              pageItems.map((banner, index) => {
                const bannerId = banner.banner_id ?? banner.Banner_ID;
                const title = banner.title ?? banner.Title;
                const image = banner.image ?? banner.Image;
                const position = banner.position ?? banner.Position;
                const isActive = banner.isactive ?? banner.IsActive;

                return (
                  <tr key={bannerId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <i className="fab fa-angular fa-lg text-danger me-3"></i>
                      <strong>{title}</strong>
                    </td>
                    <td>
                      {image ? (
                        <img
                          src={
                            image.startsWith("/")
                              ? `${API_URL}${image.replace("/uploads/banners/", "/media/banners/")}`
                              : `${API_URL}/media/banners/${image}`
                          }
                          alt={title}
                          style={{
                            height: "150px",
                            width: "400px",
                            objectFit: "cover",
                            borderRadius: "6px",
                          }}
                        />
                      ) : (
                        <span className="text-muted">Chưa có ảnh</span>
                      )}
                    </td>
                    <td>{position}</td>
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
                          to={`/admin/edit-banner/${bannerId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(bannerId)}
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
        itemLabel="banner"
      />
    </div>
  );
}
