import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllBlog() {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(blogs);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  useEffect(() => {
    let isMounted = true;
    fetch(`${API_URL}/api/blog`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách bài viết");
        return data;
      })
      .then((data) => {
        if (isMounted) setBlogs(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (isMounted) setMessage(err.message);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleDelete = async (blogId) => {
    const confirmed = window.confirm(
      "Bạn có chắc chắn muốn xoá bài viết này không?",
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/api/blog/${blogId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Xoá bài viết thất bại");
      }

      setBlogs((prev) =>
        prev.filter((item) => (item.blog_id ?? item.Blog_ID) !== blogId),
      );
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý bài viết</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-blog" className="btn btn-primary">
            Thêm mới
          </Link>
        </div>
      </div>

      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tiêu đề, mô tả hoặc trạng thái bài viết..."
      />

      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      <div className="card table-responsive text-nowrap">
        <table className="table text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tiêu đề</th>
              <th>Ảnh</th>
              <th>Mô tả</th>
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
            ) : blogs.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center">
                  Chưa có bài viết.
                </td>
              </tr>
            ) : (
              pageItems.map((blog, index) => {
                const blogId = blog.blog_id ?? blog.Blog_ID;
                const title = blog.title ?? blog.Title;
                const image = blog.image ?? blog.Image;
                const description = blog.description ?? blog.Description;
                const isActive = blog.isactive ?? blog.IsActive;

                return (
                  <tr key={blogId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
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
                            height: "125px",
                            width: "250px",
                            objectFit: "cover",
                            borderRadius: "6px",
                          }}
                        />
                      ) : (
                        <span className="text-muted">Chưa có ảnh</span>
                      )}
                    </td>
                    <td className="text-wrap" style={{ maxWidth: "360px" }}>
                      {description || "—"}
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
                          to={`/admin/edit-blog/${blogId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(blogId)}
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
        itemLabel="bài viết"
      />
    </div>
  );
}
