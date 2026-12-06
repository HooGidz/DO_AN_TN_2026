import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllBlogComment() {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(comments);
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
    fetch(`${API_URL}/api/blog-comment`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách bình luận");
        return data;
      })
      .then((data) => {
        if (active) setComments(Array.isArray(data) ? data : []);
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
  }, []);

  const handleDelete = async (commentId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa bình luận này không?"))
      return;
    try {
      const response = await fetch(`${API_URL}/api/blog-comment/${commentId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Xóa bình luận thất bại");
      setComments((current) =>
        current.filter((item) => String(item.comment_id) !== String(commentId)),
      );
    } catch (error) {
      window.alert(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý bình luận bài viết</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          {/* <Link to="/admin/create-blog-comment" className="btn btn-primary">
            Thêm bình luận
          </Link> */}
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm bài viết, người bình luận hoặc nội dung..."
      />
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}
      <div className="card table-responsive">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>Bài viết</th>
              <th>Người bình luận</th>
              <th>Nội dung</th>
              <th>Ngày tạo</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : comments.length === 0 ? (
              <tr>
                <td colSpan="8" className="text-center">
                  Chưa có bình luận.
                </td>
              </tr>
            ) : (
              pageItems.map((comment, index) => (
                <tr key={comment.comment_id}>
                  <td>{startIndex + index + 1}</td>
                  <td>
                    {comment.blog_title || `Bài viết #${comment.blog_id}`}
                  </td>
                  <td>{comment.name}</td>
                  <td
                    className="text-wrap"
                    style={{ minWidth: "220px", maxWidth: "360px" }}
                  >
                    {comment.detail}
                  </td>
                  <td>
                    {comment.createddate
                      ? new Date(comment.createddate).toLocaleString("vi-VN")
                      : "—"}
                  </td>
                  <td>
                    {comment.isactive ? (
                      <span className="badge bg-label-primary">Hiển thị</span>
                    ) : (
                      <span className="badge bg-label-secondary">Ẩn</span>
                    )}
                  </td>
                  <td>
                    <div className="d-flex justify-content-center gap-2">
                      {/* <Link
                        to={`/admin/edit-blog-comment/${comment.comment_id}`}
                        className="btn btn-sm btn-outline-primary"
                      >
                        Sửa
                      </Link> */}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(comment.comment_id)}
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
        itemLabel="bình luận"
      />
    </div>
  );
}
