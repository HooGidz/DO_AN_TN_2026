import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import RichTextEditor from "../../../component/RichTextEditor";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditBlog() {
  const { id } = useParams();
  const navigate = useNavigate();

  // States quản lý dữ liệu form
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    detail: "",
    isactive: true,
  });

  const [image, setImage] = useState(null); // File ảnh mới được chọn
  const [previewImage, setPreviewImage] = useState(""); // Đường dẫn xem trước ảnh
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchBlogDetail = async () => {
      try {
        const response = await fetch(`${API_URL}/api/blog/${id}`);
        if (!response.ok) {
          throw new Error("Không thể tải thông tin bài viết");
        }

        const data = await response.json();

        setFormData({
          title: data.title ?? data.Title ?? "",
          description: data.description ?? data.Description ?? "",
          detail: data.detail ?? data.Detail ?? "",
          isactive:
            data.isactive == 1 || data.IsActive == 1 || data.isactive === true,
        });

        const currentImage = data.image || data.Image;
        if (currentImage) {
          setPreviewImage(
            currentImage.startsWith("/")
              ? `${API_URL}${currentImage}`
              : `${API_URL}/media/blog/${currentImage}`,
          );
        }
      } catch (err) {
        setMessage(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchBlogDetail();
  }, [id]);

  // Xử lý thay đổi dữ liệu text / checkbox
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  // Xử lý chọn file ảnh mới
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImage(file);
      setPreviewImage(URL.createObjectURL(file)); // Hiển thị preview ngay lập tức
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    try {
      const data = new FormData();
      data.append("title", formData.title);
      data.append("description", formData.description);
      data.append("detail", formData.detail);
      data.append("isactive", formData.isactive ? 1 : 0);

      if (image) {
        data.append("image", image);
      }

      const response = await fetch(`${API_URL}/api/blog/${id}`, {
        method: "PUT",
        body: data,
      });

      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Cập nhật bài viết thất bại");

      navigate("/admin/blog");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu bài viết...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa bài viết</h1>
      </div>

      <div style={{ padding: "0px 15px" }}>
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} encType="multipart/form-data">
          <div className="pb-3">
            <label htmlFor="title" className="form-label">
              Tiêu đề bài viết
            </label>
            <input
              id="title"
              name="title"
              type="text"
              className="form-control"
              value={formData.title}
              onChange={handleChange}
              autoComplete="off"
              required
            />
          </div>

          <div className="pb-3">
            <label htmlFor="image" className="form-label">
              Ảnh đại diện
            </label>
            <input
              id="image"
              name="image"
              type="file"
              className="form-control"
              accept="image/*"
              onChange={handleImageChange}
            />
            {previewImage && (
              <div className="mt-3">
                <img
                  src={previewImage}
                  alt="Xem trước ảnh bài viết"
                  style={{
                    height: "150px",
                    width: "400px",
                    objectFit: "cover",
                    borderRadius: "6px",
                  }}
                />
              </div>
            )}
          </div>

          <div className="pb-3">
            <label htmlFor="description" className="form-label">
              Mô tả ngắn
            </label>
            <textarea
              id="description"
              name="description"
              className="form-control"
              rows="3"
              value={formData.description}
              onChange={handleChange}
            />
          </div>

          <div className="pb-3">
            <label htmlFor="detail" className="form-label">
              Nội dung
            </label>
            <RichTextEditor
              id="detail"
              value={formData.detail}
              onChange={(value) =>
                setFormData((prev) => ({ ...prev, detail: value }))
              }
            />
          </div>

          <div className="pb-3">
            <input
              id="isActiveCheck"
              name="isactive"
              className="form-check-input me-2"
              type="checkbox"
              checked={formData.isactive}
              onChange={handleChange}
            />
            <label className="form-check-label" htmlFor="isActiveCheck">
              Hoạt động
            </label>
          </div>

          <div className="d-flex gap-2 mt-3">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Đang cập nhật..." : "Cập nhật bài viết"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(-1)}
            >
              Quay lại
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
