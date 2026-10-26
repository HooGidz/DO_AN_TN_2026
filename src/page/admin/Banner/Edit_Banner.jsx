import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditBanner() {
  const { id } = useParams(); // Lấy Banner_ID từ URL
  const navigate = useNavigate();

  // States quản lý dữ liệu form
  const [formData, setFormData] = useState({
    title: '',
    position: '',
    isactive: true,
  });

  const [image, setImage] = useState(null); // File ảnh mới được chọn
  const [previewImage, setPreviewImage] = useState(''); // Đường dẫn xem trước ảnh
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Lấy dữ liệu banner chi tiết khi load trang
  useEffect(() => {
    const fetchBannerDetail = async () => {
      try {
        const response = await fetch(`${API_URL}/api/banner/${id}`);
        if (!response.ok) {
          throw new Error('Không thể tải thông tin banner');
        }

        const data = await response.json();

        setFormData({
          title: data.title || data.Title || '',
          position: data.position || data.Position || '',
          isactive: data.isactive == 1 || data.IsActive == 1 || data.isactive === true,
        });

        // Hiển thị ảnh banner hiện tại từ server
        const currentImage = data.image || data.Image;
        if (currentImage) {
          setPreviewImage(currentImage.startsWith('/') ? `${API_URL}${currentImage.replace('/uploads/banners/', '/media/banners/')}` : `${API_URL}/media/banners/${currentImage}`);
        }
      } catch (err) {
        setMessage(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchBannerDetail();
  }, [id]);

  // Xử lý thay đổi dữ liệu text / checkbox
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
      setPreviewImage(URL.createObjectURL(file)); // Hiển thị preview ngay lập tức
    }
  };

  // Xử lý gửi Form cập nhật Banner
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage('');

    try {
      // Dùng FormData để hỗ trợ gửi file ảnh nếu có thay đổi
      const data = new FormData();
      data.append('title', formData.title);
      data.append('position', formData.position);
      data.append('isactive', formData.isactive ? 1 : 0);

      if (image) {
        data.append('image', image); // Chỉ gửi nếu chọn file ảnh mới
      }

      const response = await fetch(`${API_URL}/api/banner/${id}`, {
        method: 'PUT',
        body: data,
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Cập nhật banner thất bại');

      // Thành công -> Chuyển hướng về danh sách banner
      navigate('/admin/banner');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu banner...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa thông tin banner</h1>
      </div>

      <div style={{ padding: '0px 15px' }}>
        {/* Thông báo lỗi nếu có */}
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} encType="multipart/form-data">
          {/* Tiêu đề banner */}
          <div className="pb-3">
            <label htmlFor="title" className="form-label">
              Tiêu đề banner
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

          {/* Upload Ảnh & Xem trước */}
          <div className="pb-3">
            <label htmlFor="image" className="form-label">
              Ảnh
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
                  alt="Banner preview"
                  style={{
                    height: '150px',
                    width: '400px',
                    objectFit: 'cover',
                    borderRadius: '6px',
                  }}
                />
              </div>
            )}
          </div>

          {/* Vị trí */}
          <div className="pb-3">
            <label htmlFor="position" className="form-label">
              Vị trí
            </label>
            <input
              id="position"
              name="position"
              type="text"
              className="form-control"
              value={formData.position}
              onChange={handleChange}
              autoComplete="off"
            />
          </div>

          {/* Trạng thái hoạt động */}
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

          {/* Nút thao tác */}
          <div className="d-flex gap-2 mt-3">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật banner'}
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