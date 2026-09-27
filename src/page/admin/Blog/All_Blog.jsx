import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllBlog() {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let isMounted = true;
    fetch(`${API_URL}/api/blog`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách bài viết');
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
    const confirmed = window.confirm('Bạn có chắc chắn muốn xoá bài viết này không?');
    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/api/blog/${blogId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Xoá bài viết thất bại');
      }

      setBlogs((prev) => prev.filter((item) => (item.blog_id ?? item.Blog_ID) !== blogId));
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý bài viết</h1>
        <Link to="/admin/create-blog">
          <button type="button" className="btn btn-primary">
            Thêm mới
          </button>
        </Link>
      </div>

      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      <div className="table-responsive text-nowrap">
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
              blogs.map((blog, index) => {
                const blogId = blog.blog_id ?? blog.Blog_ID;
                const title = blog.title ?? blog.Title;
                const image = blog.image ?? blog.Image;
                const description = blog.description ?? blog.Description;
                const isActive = blog.isactive ?? blog.IsActive;

                return (
                  <tr key={blogId}>
                    <td>{index + 1}</td>
                    <td>
                      <strong>{title}</strong>
                    </td>
                    <td>
                      {image ? (
                        <img
                          src={image.startsWith('/') ? `${API_URL}${image.replace('/uploads/banners/', '/media/banners/')}` : `${API_URL}/media/banners/${image}`}
                          alt={title}
                          style={{ height: '125px', width: '250px', objectFit: 'cover', borderRadius: '6px' }}
                        />
                      ) : (
                        <span className="text-muted">Chưa có ảnh</span>
                      )}
                    </td>
                    <td className="text-wrap" style={{ maxWidth: '360px' }}>{description || '—'}</td>
                    <td>
                      {isActive == 1 || isActive === true ? (
                        <span className="badge bg-label-primary me-1">Hoạt động</span>
                      ) : (
                        <span className="badge bg-label-danger me-1">Ngừng hoạt động</span>
                      )}
                    </td>
                    <td>
                      <div className="dropdown">
                        <button
                          type="button"
                          className="btn p-0 dropdown-toggle hide-arrow"
                          data-bs-toggle="dropdown"
                        >
                          <i className="bx bx-dots-vertical-rounded"></i>
                        </button>
                        <div className="dropdown-menu">
                          <Link to={`/admin/edit-blog/${blogId}`} className="dropdown-item">
                            <i className="bx bx-edit-alt me-1"></i> Sửa
                          </Link>
                          <button
                            type="button"
                            className="dropdown-item"
                            onClick={() => handleDelete(blogId)}
                          >
                            <i className="bx bx-trash me-1"></i> Xoá
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}