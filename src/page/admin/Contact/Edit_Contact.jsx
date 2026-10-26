import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditContact() {
  const { id } = useParams();
  const navigate = useNavigate();

  // States quản lý dữ liệu form
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    message: '',
    isread: false,
  });

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/contact/${id}`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải thông tin liên hệ');
        if (!active) return;
        setFormData({
          name: data.name ?? data.Name ?? '',
          phone: data.phone ?? data.Phone ?? '',
          email: data.email ?? data.Email ?? '',
          message: data.message ?? data.Message ?? '',
          isread: (data.isread ?? data.IsRead) === true || Number(data.isread ?? data.IsRead) === 1,
        });
      })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  // Xử lý thay đổi dữ liệu text / checkbox
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage('');

    try {
      const response = await fetch(`${API_URL}/api/contact/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, isread: formData.isread ? 1 : 0 }),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Cập nhật liên hệ thất bại');

      navigate('/admin/contact');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu liên hệ...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa thông tin liên hệ</h1>
      </div>

      <div style={{ padding: '0px 15px' }}>
        {/* Thông báo lỗi nếu có */}
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="pb-3">
            <label htmlFor="name" className="form-label">Họ tên</label>
            <input
              id="name"
              name="name"
              type="text"
              className="form-control"
              value={formData.name}
              onChange={handleChange}
              autoComplete="off"
            />
          </div>

          <div className="pb-3">
            <label htmlFor="phone" className="form-label">Số điện thoại</label>
            <input
              id="phone"
              name="phone"
              type="tel"
              className="form-control"
              value={formData.phone}
              onChange={handleChange}
            />
          </div>

          <div className="pb-3">
            <label htmlFor="email" className="form-label">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              className="form-control"
              value={formData.email}
              onChange={handleChange}
            />
          </div>

          <div className="pb-3">
            <label htmlFor="message" className="form-label">Nội dung liên hệ</label>
            <textarea id="message" name="message" className="form-control" rows="4" value={formData.message} onChange={handleChange} />
          </div>
          <div className="pb-3 form-check">
            <input
              id="isread"
              name="isread"
              className="form-check-input"
              type="checkbox"
              checked={formData.isread}
              onChange={handleChange}
            />
            <label className="form-check-label" htmlFor="isread">Đã đọc</label>
          </div>

          <div className="d-flex gap-2 mt-3">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật liên hệ'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/admin/contact')}
            >
              Quay lại
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}