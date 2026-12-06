import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const getImageUrl = (imagePath) => {
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  return `${API_URL}${imagePath.startsWith("/") ? imagePath : `/${imagePath}`}`;
};

export default function AllProductReview() {
  const [reviews, setReviews] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [visibilityUpdatingId, setVisibilityUpdatingId] = useState(null);
  const { filteredItems, setSearchTerm } = useAdminSearch(reviews);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  useEffect(() => {
    let active = true;
    const query = filter === "ALL" ? "" : `?type=${filter}`;
    fetch(`${API_URL}/api/product-review${query}`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách đánh giá");
        return data;
      })
      .then((data) => {
        if (active) setReviews(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  const handleFilterChange = (nextFilter) => {
    setLoading(true);
    setMessage("");
    setFilter(nextFilter);
  };

  const handleDelete = async (reviewId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa đánh giá này không?"))
      return;
    try {
      const response = await fetch(
        `${API_URL}/api/product-review/${reviewId}`,
        { method: "DELETE" },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Xóa đánh giá thất bại");
      setReviews((current) =>
        current.filter(
          (item) => String(item.productreview_id) !== String(reviewId),
        ),
      );
    } catch (error) {
      window.alert(error.message);
    }
  };

  const handleToggleVisibility = async (review) => {
    const isActive = review.isactive === true || review.isactive === 1;
    const nextIsActive = !isActive;
    const action = nextIsActive ? "hiển thị" : "ẩn";
    if (!window.confirm(`Bạn có chắc chắn muốn ${action} đánh giá này không?`))
      return;

    setVisibilityUpdatingId(review.productreview_id);
    setMessage("");
    try {
      const response = await fetch(
        `${API_URL}/api/product-review/${review.productreview_id}/visibility`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isactive: nextIsActive }),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || `Không thể ${action} đánh giá`);
      setReviews((current) =>
        current.map((item) =>
          String(item.productreview_id) === String(review.productreview_id)
            ? { ...item, isactive: result.isactive }
            : item,
        ),
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setVisibilityUpdatingId(null);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý đánh giá</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          {/* <Link to="/admin/create-product-review" className="btn btn-primary">
            Thêm đánh giá
          </Link> */}
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm sản phẩm, người đánh giá hoặc nội dung..."
      />
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}
      <div
        className="btn-group mb-3"
        role="group"
        aria-label="Lọc loại đánh giá"
      >
        {[
          { value: "ALL", label: "Tất cả" },
          { value: "product", label: "Sản phẩm" },
          { value: "service", label: "Dịch vụ" },
        ].map((tab) => (
          <button
            key={tab.value}
            type="button"
            className={`btn ${filter === tab.value ? "btn-primary" : "btn-outline-primary"}`}
            aria-pressed={filter === tab.value}
            onClick={() => handleFilterChange(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="card table-responsive">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>SẢN PHẨM / DỊCH VỤ</th>
              <th>Tài khoản</th>
              <th>Mã đơn hàng</th>
              {/* <th>Người đánh giá</th> */}
              <th>Ngày tạo</th>
              <th>Nội dung</th>
              <th>Ảnh</th>
              <th>Đã mua</th>
              <th>Phản hồi</th>
              <th>Điểm</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="16" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : reviews.length === 0 ? (
              <tr>
                <td colSpan="16" className="text-center">
                  Chưa có đánh giá.
                </td>
              </tr>
            ) : (
              pageItems.map((review, index) => (
                <tr key={review.productreview_id}>
                  <td>{startIndex + index + 1}</td>
                  <td>
                    <div className="fw-semibold">
                      {review.item_name ||
                        review.product_name ||
                        review.service_name ||
                        (review.product_id
                          ? `Sản phẩm #${review.product_id}`
                          : review.service_id
                            ? `Dịch vụ #${review.service_id}`
                            : "—")}
                    </div>
                    <div className="mt-1">
                      {review.service_id || review.target_type === "service" ? (
                        <span className="badge bg-label-info">Dịch vụ</span>
                      ) : (
                        <span className="badge bg-label-primary">Sản phẩm</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {review.account_fullname ||
                      review.account_username ||
                      (review.account_id
                        ? `Tài khoản #${review.account_id}`
                        : "—")}
                  </td>
                  <td>{review.order_id ? ` ${review.order_id}` : "—"}</td>
                  {/* <td>{review.reviewername || '—'}</td> */}
                  <td>
                    {review.createddate
                      ? new Date(review.createddate).toLocaleString("vi-VN")
                      : "—"}
                  </td>
                  <td
                    className="text-wrap"
                    style={{ minWidth: "220px", maxWidth: "360px" }}
                  >
                    {review.reviewcontent || "—"}
                  </td>
                  <td>
                    {review.images ? (
                      <img
                        src={getImageUrl(review.images)}
                        alt={`Ảnh đánh giá ${review.productreview_id}`}
                        style={{
                          width: 64,
                          height: 64,
                          objectFit: "cover",
                          borderRadius: 4,
                        }}
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{review.isverifiedpurchase ? "Có" : "Không"}</td>
                  <td
                    className="text-wrap"
                    style={{ minWidth: "180px", maxWidth: "300px" }}
                  >
                    {review.reply || "—"}
                    {review.replydate && (
                      <small className="d-block text-muted">
                        {new Date(review.replydate).toLocaleString("vi-VN")}
                      </small>
                    )}
                  </td>
                  <td>{review.star ?? "—"}</td>
                  <td>
                    {review.isactive ? (
                      <span className="badge bg-label-primary">Hiển thị</span>
                    ) : (
                      <span className="badge bg-label-secondary">Ẩn</span>
                    )}
                  </td>
                  <td>
                    <div className="d-flex justify-content-center gap-2">
                      <Link
                        to={`/admin/edit-product-review/${review.productreview_id}`}
                        className="btn btn-sm btn-outline-primary"
                      >
                        Xem
                      </Link>
                      <button
                        type="button"
                        className={`btn btn-sm ${review.isactive ? "btn-outline-warning" : "btn-outline-primary"}`}
                        onClick={() => handleToggleVisibility(review)}
                        disabled={
                          visibilityUpdatingId === review.productreview_id
                        }
                      >
                        {visibilityUpdatingId === review.productreview_id
                          ? "Đang cập nhật..."
                          : review.isactive
                            ? "Ẩn"
                            : "Hiện"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(review.productreview_id)}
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
        itemLabel="đánh giá"
      />
    </div>
  );
}
