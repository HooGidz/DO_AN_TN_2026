import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function CreateProductReview() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [formData, setFormData] = useState({ product_id: '', name: '', phone: '', email: '', detail: '', reply: '', star: '5', isactive: true });
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/product`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách sản phẩm');
        return data;
      })
      .then((data) => { if (active) setProducts(Array.isArray(data) ? data : []); })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoadingProducts(false); });
    return () => { active = false; };
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');
    try {
      const response = await fetch(`${API_URL}/api/product-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, isactive: formData.isactive ? 1 : 0 }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Không thể thêm đánh giá');
      navigate('/admin/product-review');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <h1 className="mb-3">Thêm đánh giá sản phẩm</h1>
      {message && <div className="alert alert-danger" role="alert">{message}</div>}
      <form onSubmit={handleSubmit}>
        <div className="pb-3">
          <label htmlFor="product_id" className="form-label">Sản phẩm</label>
          <select id="product_id" name="product_id" className="form-select" value={formData.product_id} onChange={handleChange} required disabled={loadingProducts}>
            <option value="">-- Chọn sản phẩm --</option>
            {products.map((product) => <option key={product.product_id} value={product.product_id}>{product.name}</option>)}
          </select>
          {!loadingProducts && products.length === 0 && <div className="form-text">Cần có sản phẩm trước khi thêm đánh giá.</div>}
        </div>
        <div className="pb-3">
          <label htmlFor="name" className="form-label">Tên người đánh giá</label>
          <input id="name" name="name" className="form-control" value={formData.name} onChange={handleChange} required maxLength="255" />
        </div>
        <div className="row">
          <div className="col-md-6 pb-3">
            <label htmlFor="email" className="form-label">Email</label>
            <input id="email" name="email" type="email" className="form-control" value={formData.email} onChange={handleChange} />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="phone" className="form-label">Số điện thoại</label>
            <input id="phone" name="phone" type="tel" className="form-control" value={formData.phone} onChange={handleChange} />
          </div>
        </div>
        <div className="row">
          <div className="col-md-4 pb-3">
            <label htmlFor="star" className="form-label">Điểm đánh giá</label>
            <select id="star" name="star" className="form-select" value={formData.star} onChange={handleChange} required>
              {[5, 4, 3, 2, 1].map((star) => <option key={star} value={star}>{star}</option>)}
            </select>
          </div>
        </div>
        <div className="pb-3">
          <label htmlFor="detail" className="form-label">Nội dung đánh giá</label>
          <textarea id="detail" name="detail" className="form-control" rows="5" value={formData.detail} onChange={handleChange} required />
        </div>
        <div className="pb-3">
          <label htmlFor="reply" className="form-label">Phản hồi</label>
          <textarea id="reply" name="reply" className="form-control" rows="4" value={formData.reply} onChange={handleChange} />
        </div>
        <div className="form-check pb-3">
          <input id="isactive" name="isactive" className="form-check-input" type="checkbox" checked={formData.isactive} onChange={handleChange} />
          <label htmlFor="isactive" className="form-check-label">Hiển thị đánh giá</label>
        </div>
        <div className="d-flex gap-2">
          <button type="submit" className="btn btn-primary" disabled={isSubmitting || loadingProducts || products.length === 0}>{isSubmitting ? 'Đang thêm...' : 'Thêm đánh giá'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/product-review')}>Quay lại</button>
        </div>
      </form>
    </div>
  );
}