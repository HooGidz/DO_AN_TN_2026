import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import RichTextEditor from '../../../component/RichTextEditor';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function CreateBlog() {
  const navigate = useNavigate();

  // States quản lý dữ liệu form
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    detail: '',
    isactive: true,
  });

  const [image, setImage] = useState(null); // File ảnh được chọn
  const [previewImage, setPreviewImage] = useState(''); // Đường dẫn xem trước ảnh
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Xử lý thay đổi dữ liệu trong ô input text / checkbox
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // Xử lý chọn file ảnh mới
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImage(file);
      setPreviewImage(URL.createObjectURL(file)); // Hiển thị preview ảnh
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage('');

    try {
      const data = new FormData();
      data.append('title', formData.title);
      data.append('description', formData.description);
      data.append('detail', formData.detail);
      data.append('isactive', formData.isactive ? 1 : 0);
      
      if (image) {
        data.append('image', image);
      }

      const response = await fetch(`${API_URL}/api/blog`, {
        method: 'POST',
        body: data, // Không cần gán Content-Type header khi dùng FormData
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Không thể thêm bài viết mới');

      navigate('/admin/blog');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Thêm bài viết</h1>
      </div>

      <div style={{ padding: '0px 15px' }}>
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
                  style={{ height: '150px', width: '400px', objectFit: 'cover', borderRadius: '6px' }}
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
              onChange={(value) => setFormData((prev) => ({ ...prev, detail: value }))}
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
              {isSubmitting ? 'Đang thêm...' : 'Thêm bài viết'}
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