import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function EditProductReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [formData, setFormData] = useState({ product_id: '', name: '', phone: '', email: '', detail: '', reply: '', star: '5', isactive: true });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_URL}/api/product-review/${id}`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải đánh giá');
        return data;
      }),
      fetch(`${API_URL}/api/product`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách sản phẩm');
        return data;
      }),
    ])
      .then(([review, productList]) => {
        if (!active) return;
        setFormData({
          product_id: String(review.product_id ?? ''),
          name: review.name ?? '',
          phone: review.phone ?? '',
          email: review.email ?? '',
          detail: review.detail ?? '',
          reply: review.reply ?? '',
          star: String(review.star ?? 5),
          isactive: review.isactive === true || Number(review.isactive) === 1,
        });
        setProducts(Array.isArray(productList) ? productList : []);
      })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');
    try {
      const response = await fetch(`${API_URL}/api/product-review/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, isactive: formData.isactive ? 1 : 0 }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Cập nhật đánh giá thất bại');
      navigate('/admin/product-review');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải đánh giá...</div>;

  return (
    <div className="p-3">
      <h1 className="mb-3">Sửa đánh giá sản phẩm</h1>
      {message && <div className="alert alert-danger" role="alert">{message}</div>}
      <form onSubmit={handleSubmit}>
        <div className="pb-3">
          <label htmlFor="product_id" className="form-label">Sản phẩm</label>
          <select id="product_id" name="product_id" className="form-select" value={formData.product_id} onChange={handleChange} required>
            <option value="">-- Chọn sản phẩm --</option>
            {products.map((product) => <option key={product.product_id} value={product.product_id}>{product.name}</option>)}
          </select>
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
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Đang cập nhật...' : 'Cập nhật đánh giá'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/product-review')}>Quay lại</button>
        </div>
      </form>
    </div>
  );
}