import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const getImageUrl = (imagePath) => {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  return `${API_URL}${imagePath.startsWith('/') ? imagePath : `/${imagePath}`}`;
};

const toDateTimeLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function EditProductReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [options, setOptions] = useState({ products: [], services: [], accounts: [], orders: [] });
  const [targetType, setTargetType] = useState('product');
  const [formData, setFormData] = useState({ product_id: '', service_id: '', account_id: '', order_id: '', reviewername: '', phone: '', email: '', createddate: '', reviewcontent: '', isverifiedpurchase: false, reply: '', replydate: '', star: '', isactive: true });
  const [imageFile, setImageFile] = useState(null);
  const [storedImage, setStoredImage] = useState('');
  const [previewImage, setPreviewImage] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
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
      fetch(`${API_URL}/api/product-review/options`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải dữ liệu lựa chọn');
        return data;
      }),
    ])
      .then(([review, availableOptions]) => {
        if (!active) return;
        const isService = Boolean(review.service_id);
        setTargetType(isService ? 'service' : 'product');
        setFormData({
          product_id: String(review.product_id ?? ''),
          service_id: String(review.service_id ?? ''),
          account_id: String(review.account_id ?? ''),
          order_id: String(review.order_id ?? ''),
          reviewername: review.reviewername ?? '',
          phone: review.phone ?? '',
          email: review.email ?? '',
          createddate: toDateTimeLocal(review.createddate),
          reviewcontent: review.reviewcontent ?? '',
          isverifiedpurchase: review.isverifiedpurchase === null || review.isverifiedpurchase === undefined ? '' : review.isverifiedpurchase ? '1' : '0',
          reply: review.reply ?? '',
          replydate: review.replydate ?? '',
          star: review.star === null || review.star === undefined ? '' : String(review.star),
          isactive: review.isactive === true || Number(review.isactive) === 1,
        });
        setStoredImage(review.images ?? '');
        setPreviewImage(getImageUrl(review.images));
        setOptions({ products: availableOptions.products || [], services: availableOptions.services || [], accounts: availableOptions.accounts || [], orders: availableOptions.orders || [] });
      })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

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
      Object.entries({ ...formData, isactive: formData.isactive ? 1 : 0, remove_image: removeImage ? 1 : 0 }).forEach(([key, value]) => {
        payload.append(key, value ?? '');
      });
      if (imageFile) payload.append('image', imageFile);
      const response = await fetch(`${API_URL}/api/product-review/${id}`, {
        method: 'PUT',
        body: payload,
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
      <h1 className="mb-3">Sửa đánh giá</h1>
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
            <select id="product_id" name="product_id" className="form-select" value={formData.product_id} onChange={handleChange}>
              <option value="">-- Chọn sản phẩm --</option>
              {options.products.map((product) => <option key={product.product_id} value={product.product_id}>{product.name}</option>)}
            </select>
          </div>
        ) : (
          <div className="pb-3">
            <label htmlFor="service_id" className="form-label">Dịch vụ</label>
            <select id="service_id" name="service_id" className="form-select" value={formData.service_id} onChange={handleChange}>
              <option value="">-- Chọn dịch vụ --</option>
              {options.services?.map((service) => <option key={service.service_id} value={service.service_id}>{service.servicename}</option>)}
            </select>
          </div>
        )}

        <div className="pb-3">
          <label htmlFor="account_id" className="form-label">Tài khoản</label>
          <select id="account_id" name="account_id" className="form-select" value={formData.account_id} onChange={handleChange}>
            <option value="">-- Không liên kết tài khoản --</option>
            {options.accounts.map((account) => <option key={account.account_id} value={account.account_id}>{account.fullname || account.username}</option>)}
          </select>
        </div>
        <div className="pb-3">
          <label htmlFor="order_id" className="form-label">Đơn hàng</label>
          <select id="order_id" name="order_id" className="form-select" value={formData.order_id} onChange={handleChange}>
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
          <div className="col-md-8 pb-3">
            <label htmlFor="createddate" className="form-label">Ngày tạo</label>
            <input id="createddate" name="createddate" type="datetime-local" className="form-control" value={formData.createddate} onChange={handleChange} />
          </div>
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
            setRemoveImage(false);
            setPreviewImage(file ? URL.createObjectURL(file) : getImageUrl(storedImage));
          }} />
          {previewImage && <img src={previewImage} alt="Ảnh đánh giá" className="mt-3" style={{ width: 180, height: 180, objectFit: 'cover', borderRadius: 4 }} />}
          {storedImage && !imageFile && <div className="form-check mt-2">
            <input id="remove_image" className="form-check-input" type="checkbox" checked={removeImage} onChange={(event) => setRemoveImage(event.target.checked)} />
            <label htmlFor="remove_image" className="form-check-label">Xóa ảnh hiện tại khi lưu</label>
          </div>}
          <div className="form-text">Chỉ nhận tệp ảnh, tối đa 5 MB. Để trống nếu giữ ảnh hiện tại.</div>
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
          {formData.replydate && <div className="form-text">Ngày phản hồi: {new Date(formData.replydate).toLocaleString('vi-VN')}</div>}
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