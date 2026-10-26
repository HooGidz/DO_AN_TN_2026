import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function CreateProductReview() {
  const navigate = useNavigate();
  const [options, setOptions] = useState({ products: [], services: [], accounts: [], orders: [] });
  const [targetType, setTargetType] = useState('product');
  const [formData, setFormData] = useState({ product_id: '', service_id: '', account_id: '', order_id: '', reviewername: '', phone: '', email: '', createddate: '', reviewcontent: '', isverifiedpurchase: '', reply: '', star: '5', isactive: true });
  const [imageFile, setImageFile] = useState(null);
  const [previewImage, setPreviewImage] = useState('');
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/product-review/options`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải dữ liệu lựa chọn');
        return data;
      })
      .then((data) => { if (active) setOptions({ products: data.products || [], services: data.services || [], accounts: data.accounts || [], orders: data.orders || [] }); })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoadingOptions(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (previewImage.startsWith('blob:')) URL.revokeObjectURL(previewImage);
  }, [previewImage]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');
    try {
      const payload = new FormData();
      Object.entries({ ...formData, isactive: formData.isactive ? 1 : 0 }).forEach(([key, value]) => {
        payload.append(key, value ?? '');
      });
      if (imageFile) payload.append('image', imageFile);
      const response = await fetch(`${API_URL}/api/product-review`, {
        method: 'POST',
        body: payload,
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
      <h1 className="pb-2">Thêm đánh giá</h1>
      {message && <div className="alert alert-danger" role="alert">{message}</div>}
      <form onSubmit={handleSubmit}>
        <div className="pb-3">
          <label className="form-label">Loại liên kết mục</label>
          <div className="d-flex gap-3">
            <div className="form-check">
              <input
                className="form-check-input"
                type="radio"
                name="targetType"
                id="target_product"
                value="product"
                checked={targetType === 'product'}
                onChange={() => {
                  setTargetType('product');
                  setFormData((c) => ({ ...c, service_id: '' }));
                }}
              />
              <label className="form-check-label" htmlFor="target_product">Sản phẩm</label>
            </div>
            <div className="form-check">
              <input
                className="form-check-input"
                type="radio"
                name="targetType"
                id="target_service"
                value="service"
                checked={targetType === 'service'}
                onChange={() => {
                  setTargetType('service');
                  setFormData((c) => ({ ...c, product_id: '' }));
                }}
              />
              <label className="form-check-label" htmlFor="target_service">Dịch vụ</label>
            </div>
          </div>
        </div>

        {targetType === 'product' ? (
          <div className="pb-3">
            <label htmlFor="product_id" className="form-label">Sản phẩm</label>
            <select id="product_id" name="product_id" className="form-select" value={formData.product_id} onChange={handleChange} disabled={loadingOptions}>
              <option value="">-- Chọn sản phẩm --</option>
              {options.products.map((product) => <option key={product.product_id} value={product.product_id}>{product.name}</option>)}
            </select>
          </div>
        ) : (
          <div className="pb-3">
            <label htmlFor="service_id" className="form-label">Dịch vụ</label>
            <select id="service_id" name="service_id" className="form-select" value={formData.service_id} onChange={handleChange} disabled={loadingOptions}>
              <option value="">-- Chọn dịch vụ --</option>
              {options.services?.map((service) => <option key={service.service_id} value={service.service_id}>{service.servicename}</option>)}
            </select>
          </div>
        )}

        <div className="pb-3">
          <label htmlFor="account_id" className="form-label">Tài khoản</label>
          <select id="account_id" name="account_id" className="form-select" value={formData.account_id} onChange={handleChange} disabled={loadingOptions}>
            <option value="">-- Không liên kết tài khoản --</option>
            {options.accounts.map((account) => <option key={account.account_id} value={account.account_id}>{account.fullname || account.username}</option>)}
          </select>
        </div>
        <div className="pb-3">
          <label htmlFor="order_id" className="form-label">Đơn hàng</label>
          <select id="order_id" name="order_id" className="form-select" value={formData.order_id} onChange={handleChange} disabled={loadingOptions}>
            <option value="">-- Không liên kết đơn hàng --</option>
            {options.orders.map((order) => <option key={order.order_id} value={order.order_id}>#{order.order_id} - {order.customername || 'Khách hàng'}{order.createddate ? ` (${new Date(order.createddate).toLocaleDateString('vi-VN')})` : ''}</option>)}
          </select>
        </div>
        <div className="pb-3">
          <label htmlFor="reviewername" className="form-label">Tên người đánh giá</label>
          <input id="reviewername" name="reviewername" className="form-control" value={formData.reviewername} onChange={handleChange} maxLength="255" />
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
            <select id="star" name="star" className="form-select" value={formData.star} onChange={handleChange}>
              <option value="">-- Chưa đánh giá --</option>
              {[5, 4, 3, 2, 1].map((star) => <option key={star} value={star}>{star}</option>)}
            </select>
          </div>
          {/* <div className="col-md-8 pb-3">
            <label htmlFor="createddate" className="form-label">Ngày tạo</label>
            <input id="createddate" name="createddate" type="datetime-local" className="form-control" value={formData.createddate} onChange={handleChange} />
          </div> */}
        </div>
        <div className="pb-3">
          <label htmlFor="reviewcontent" className="form-label">Nội dung đánh giá</label>
          <textarea id="reviewcontent" name="reviewcontent" className="form-control" rows="5" value={formData.reviewcontent} onChange={handleChange} />
        </div>
        <div className="pb-3">
          <label htmlFor="image" className="form-label">Ảnh đánh giá</label>
          <input id="image" name="image" type="file" accept="image/*" className="form-control" onChange={(event) => {
            const file = event.target.files?.[0] || null;
            setImageFile(file);
            setPreviewImage(file ? URL.createObjectURL(file) : '');
          }} />
          {previewImage && <img src={previewImage} alt="Xem trước ảnh đánh giá" className="mt-3" style={{ width: 180, height: 180, objectFit: 'cover', borderRadius: 4 }} />}
          <div className="form-text">Chỉ nhận tệp ảnh, tối đa 5 MB.</div>
        </div>
        <div className="form-check pb-3">
          <label htmlFor="isverifiedpurchase" className="form-label">Xác minh mua hàng</label>
          <select id="isverifiedpurchase" name="isverifiedpurchase" className="form-select" value={formData.isverifiedpurchase} onChange={handleChange}>
            <option value="">Chưa thiết lập</option>
            <option value="1">Có</option>
            <option value="0">Không</option>
          </select>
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
          <button type="submit" className="btn btn-primary" disabled={isSubmitting || loadingOptions}>{isSubmitting ? 'Đang thêm...' : 'Thêm đánh giá'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/product-review')}>Quay lại</button>
        </div>
      </form>
    </div>
  );
}