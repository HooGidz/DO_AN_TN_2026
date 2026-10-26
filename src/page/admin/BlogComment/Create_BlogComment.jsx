import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function CreateBlogComment() {
  const navigate = useNavigate();
  const [blogs, setBlogs] = useState([]);
  const [formData, setFormData] = useState({
    blog_id: "",
    name: "",
    phone: "",
    email: "",
    detail: "",
    isactive: true,
  });
  const [loadingBlogs, setLoadingBlogs] = useState(true);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/blog`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách bài viết");
        return data;
      })
      .then((data) => {
        if (active) setBlogs(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setLoadingBlogs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/blog-comment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          isactive: formData.isactive ? 1 : 0,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể thêm bình luận");
      navigate("/admin/blog-comment");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Thêm bình luận</h1>
      </div>
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="pb-3">
          <label htmlFor="blog_id" className="form-label">
            Bài viết
          </label>
          <select
            id="blog_id"
            name="blog_id"
            className="form-select"
            value={formData.blog_id}
            onChange={handleChange}
            required
            disabled={loadingBlogs}
          >
            <option value="">-- Chọn bài viết --</option>
            {blogs.map((blog) => (
              <option key={blog.blog_id} value={blog.blog_id}>
                {blog.title}
              </option>
            ))}
          </select>
          {!loadingBlogs && blogs.length === 0 && (
            <div className="form-text">
              Cần có bài viết trước khi thêm bình luận.
            </div>
          )}
        </div>
        <div className="pb-3">
          <label htmlFor="name" className="form-label">
            Tên người bình luận
          </label>
          <input
            id="name"
            name="name"
            className="form-control"
            value={formData.name}
            onChange={handleChange}
            required
            maxLength="255"
          />
        </div>
        <div className="row">
          <div className="col-md-6 pb-3">
            <label htmlFor="email" className="form-label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="form-control"
              value={formData.email}
              onChange={handleChange}
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="phone" className="form-label">
              Số điện thoại
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              className="form-control"
              value={formData.phone}
              onChange={handleChange}
            />
          </div>
        </div>
        <div className="pb-3">
          <label htmlFor="detail" className="form-label">
            Nội dung bình luận
          </label>
          <textarea
            id="detail"
            name="detail"
            className="form-control"
            rows="5"
            value={formData.detail}
            onChange={handleChange}
            required
          />
        </div>
        <div className="form-check pb-3">
          <input
            id="isactive"
            name="isactive"
            className="form-check-input"
            type="checkbox"
            checked={formData.isactive}
            onChange={handleChange}
          />
          <label htmlFor="isactive" className="form-check-label">
            Hiển thị bình luận
          </label>
        </div>
        <div className="d-flex gap-2">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting || loadingBlogs || blogs.length === 0}
          >
            {isSubmitting ? "Đang thêm..." : "Thêm bình luận"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/admin/blog-comment")}
          >
            Quay lại
          </button>
        </div>
      </form>
    </div>
  );
}
