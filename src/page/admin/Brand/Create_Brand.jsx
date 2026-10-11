import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function CreateBrand() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ brandname: '', description: '', isactive: true });
  const [logo, setLogo] = useState(null);
  const [previewLogo, setPreviewLogo] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => () => {
    if (previewLogo.startsWith('blob:')) URL.revokeObjectURL(previewLogo);
  }, [previewLogo]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0] || null;
    setLogo(file);
    setPreviewLogo(file ? URL.createObjectURL(file) : '');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');
    try {
      const data = new FormData();
      data.append('brandname', formData.brandname);
      data.append('description', formData.description);
      data.append('isactive', formData.isactive ? '1' : '0');
      if (logo) data.append('logo', logo);
      const response = await fetch(`${API_URL}/api/brand`, { method: 'POST', body: data });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Không thể thêm thương hiệu');
      navigate('/admin/brand');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <h1 className="pb-2">Thêm thương hiệu</h1>
      <div style={{ padding: '0 15px' }}>
        {message && <div className="alert alert-danger" role="alert">{message}</div>}
        <form onSubmit={handleSubmit} encType="multipart/form-data">
          <div className="pb-3">
            <label htmlFor="brandname" className="form-label">Tên thương hiệu</label>
            <input id="brandname" name="brandname" className="form-control" value={formData.brandname} onChange={handleChange} required />
          </div>
          <div className="pb-3">
            <label htmlFor="description" className="form-label">Mô tả</label>
            <textarea id="description" name="description" className="form-control" rows="3" value={formData.description} onChange={handleChange} />
          </div>
          <div className="pb-3">
            <label htmlFor="logo" className="form-label">Logo</label>
            <input id="logo" name="logo" type="file" className="form-control" accept="image/*" onChange={handleLogoChange} />
            {previewLogo && <img src={previewLogo} alt="Xem trước logo thương hiệu" className="mt-3" style={{ width: 140, height: 140, objectFit: 'contain' }} />}
          </div>
          <div className="pb-3">
            <input id="isactive" name="isactive" className="form-check-input me-2" type="checkbox" checked={formData.isactive} onChange={handleChange} />
            <label htmlFor="isactive" className="form-check-label">Đang hoạt động</label>
          </div>
          <div className="d-flex gap-2 mt-3">
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Đang thêm...' : 'Thêm thương hiệu'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Quay lại</button>
          </div>
        </form>
      </div>
    </div>
  );
}
