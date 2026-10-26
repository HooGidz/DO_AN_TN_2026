import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function CreateMenu() {
  const navigate = useNavigate();

  // Khai báo state cho Form
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    position: '',
    parent_id: '',
    isactive: true,
  });

  const [allMenus, setAllMenus] = useState([]);
  const [loadingMenus, setLoadingMenus] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const loadMenus = async () => {
      try {
        const response = await fetch(`${API_URL}/api/menu`);
        const data = await response.json().catch(() => []);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách menu cha');
        setAllMenus(Array.isArray(data) ? data : []);
      } catch (error) {
        setMessage(error.message);
      } finally {
        setLoadingMenus(false);
      }
    };

    loadMenus();
  }, []);

  // Xử lý thay đổi dữ liệu trong ô input
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // Xử lý gửi Form tạo mới Menu
  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage('');

    try {
      const response = await fetch(`${API_URL}/api/menu`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description,
          position: formData.position,
          parent_id: formData.parent_id || null,
          isactive: formData.isactive ? 1 : 0,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.message || 'Không thể thêm menu mới');
      }

      // Thêm thành công, chuyển hướng về trang danh sách menu
      navigate('/admin/menu');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Thêm menu</h1>
      </div>

      <div style={{ padding: '0px 15px' }}>
        {/* Thông báo lỗi nếu có */}
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Tên menu */}
          <div className="pb-3">
            <label htmlFor="name" className="form-label">
              Tên menu
            </label>
            <input
              id="name"
              name="name"
              type="text"
              className="form-control"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>

          {/* Mô tả */}
          <div className="pb-3">
            <label htmlFor="description" className="form-label">
              Mô tả
            </label>
            <input
              id="description"
              name="description"
              type="text"
              className="form-control"
              value={formData.description}
              onChange={handleChange}
            />
          </div>

          {/* Vị trí */}
          <div className="pb-3">
            <label htmlFor="position" className="form-label">
              Vị trí
            </label>
            <input
              id="position"
              name="position"
              type="number"
              min="0"
              step="1"
              className="form-control"
              value={formData.position}
              onChange={handleChange}
              required
            />
          </div>

          {/* Menu cha */}
          <div className="pb-3">
            <label htmlFor="parent_id" className="form-label">
              Menu cha
            </label>
            <select
              id="parent_id"
              name="parent_id"
              className="form-select"
              value={formData.parent_id}
              onChange={handleChange}
              disabled={loadingMenus}
            >
              <option value="">-- Menu gốc --</option>
              {allMenus.map((menu) => {
                const menuId = menu.menu_id ?? menu.Menu_ID;
                return (
                  <option key={menuId} value={menuId}>
                    {menu.name ?? menu.Name}
                  </option>
                );
              })}
            </select>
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

          {/* Nút hành động */}
          <div className="d-flex gap-2 mt-3">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang thêm...' : 'Thêm danh mục'}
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