import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const newDetail = () => ({ product_id: '', quantity: '1', unitprice: '0', batchnumber: '', expirydate: '' });
const toDateTimeLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function EditInventory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [options, setOptions] = useState({ products: [], providers: [], accounts: [], orders: [] });
  const [formData, setFormData] = useState({ transactioncode: '', transactiontype: 'IMPORT', reason: '', provider_id: '', account_id: '', order_id: '', note: '', status: 'COMPLETED', createdat: '', details: [newDetail()] });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_URL}/api/inventory/options`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải dữ liệu lựa chọn');
        return data;
      }),
      fetch(`${API_URL}/api/inventory/${id}`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải phiếu kho');
        return data;
      }),
    ])
      .then(([availableOptions, transaction]) => {
        if (!active) return;
        setOptions({ products: availableOptions.products || [], providers: availableOptions.providers || [], accounts: availableOptions.accounts || [], orders: availableOptions.orders || [] });
        setFormData({
          transactioncode: transaction.transactioncode || '',
          transactiontype: transaction.transactiontype || 'IMPORT',
          reason: transaction.reason || '',
          provider_id: String(transaction.provider_id ?? ''),
          account_id: String(transaction.account_id ?? ''),
          order_id: String(transaction.order_id ?? ''),
          note: transaction.note || '',
          status: transaction.status || 'COMPLETED',
          createdat: toDateTimeLocal(transaction.createdat),
          details: transaction.details?.length ? transaction.details.map((detail) => ({
            product_id: String(detail.product_id),
            quantity: String(detail.quantity),
            unitprice: String(detail.unitprice ?? '0'),
            batchnumber: detail.batchnumber || '',
            expirydate: detail.expirydate ? String(detail.expirydate).slice(0, 10) : '',
          })) : [newDetail()],
        });
      })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };
  const updateDetail = (index, name, value) => setFormData((current) => ({
    ...current,
    details: current.details.map((detail, detailIndex) => detailIndex === index ? { ...detail, [name]: value } : detail),
  }));
  const addDetail = () => setFormData((current) => ({ ...current, details: [...current.details, newDetail()] }));
  const removeDetail = (index) => setFormData((current) => ({ ...current, details: current.details.filter((_, detailIndex) => detailIndex !== index) }));
  const totalAmount = formData.details.reduce((total, detail) => total + (Number(detail.quantity) || 0) * (Number(detail.unitprice) || 0), 0);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');
    try {
      const payload = {
        ...formData,
        totalamount: totalAmount,
        details: formData.details.map((detail) => ({ ...detail, unitprice: detail.unitprice === '' ? 0 : Number(detail.unitprice) })),
      };
      const response = await fetch(`${API_URL}/api/inventory/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Cập nhật phiếu thất bại');
      navigate('/admin/inventory');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu phiếu kho...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3"><h1 className="mb-0">Sửa phiếu kho</h1><button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/inventory')}>Quay lại</button></div>
      {message && <div className="alert alert-danger" role="alert">{message}</div>}
      <form onSubmit={handleSubmit}>
        <div className="row">
          <div className="col-md-4 pb-3"><label htmlFor="transactiontype" className="form-label">Loại phiếu</label><select id="transactiontype" name="transactiontype" className="form-select" value={formData.transactiontype} onChange={handleChange}><option value="IMPORT">Phiếu nhập</option><option value="EXPORT">Phiếu xuất</option></select></div>
          <div className="col-md-4 pb-3"><label htmlFor="transactioncode" className="form-label">Mã phiếu</label><input id="transactioncode" name="transactioncode" className="form-control" value={formData.transactioncode} onChange={handleChange} required maxLength="255" /></div>
          <div className="col-md-4 pb-3"><label htmlFor="status" className="form-label">Trạng thái</label><select id="status" name="status" className="form-select" value={formData.status} onChange={handleChange}><option value="COMPLETED">Hoàn tất</option><option value="PENDING">Chờ xử lý</option><option value="CANCELLED">Đã hủy</option></select></div>
        </div>
        <div className="row">
          <div className="col-md-4 pb-3"><label htmlFor="provider_id" className="form-label">Nhà cung cấp</label><select id="provider_id" name="provider_id" className="form-select" value={formData.provider_id} onChange={handleChange}><option value="">Không chọn</option>{options.providers.map((provider) => <option key={provider.provider_id} value={provider.provider_id}>{provider.providername}</option>)}</select></div>
          <div className="col-md-4 pb-3"><label htmlFor="account_id" className="form-label">Người tạo</label><select id="account_id" name="account_id" className="form-select" value={formData.account_id} onChange={handleChange}><option value="">Không chọn</option>{options.accounts.map((account) => <option key={account.account_id} value={account.account_id}>{account.fullname || account.username}</option>)}</select></div>
          <div className="col-md-4 pb-3"><label htmlFor="order_id" className="form-label">Đơn hàng liên quan</label><select id="order_id" name="order_id" className="form-select" value={formData.order_id} onChange={handleChange}><option value="">Không chọn</option>{options.orders.map((order) => <option key={order.order_id} value={order.order_id}>#{order.order_id} - {order.customername}</option>)}</select></div>
        </div>
        <div className="row">
          <div className="col-md-6 pb-3"><label htmlFor="reason" className="form-label">Lý do</label><input id="reason" name="reason" className="form-control" value={formData.reason} onChange={handleChange} /></div>
          <div className="col-md-6 pb-3"><label htmlFor="createdat" className="form-label">Ngày tạo</label><input id="createdat" name="createdat" type="datetime-local" className="form-control" value={formData.createdat} onChange={handleChange} /></div>
        </div>
        <div className="pb-3"><label htmlFor="note" className="form-label">Ghi chú</label><textarea id="note" name="note" className="form-control" rows="3" value={formData.note} onChange={handleChange} /></div>
        <div className="d-flex justify-content-between align-items-center mb-2"><h2 className="h5 mb-0">Sản phẩm trong phiếu</h2><button type="button" className="btn btn-outline-primary btn-sm" onClick={addDetail}>Thêm sản phẩm</button></div>
        {formData.details.map((detail, index) => (
          <div className="border rounded p-3 mb-3" key={`detail-${index}`}>
            <div className="d-flex justify-content-between align-items-center mb-3"><strong>Dòng {index + 1}</strong><button type="button" className="btn btn-sm btn-outline-danger" onClick={() => removeDetail(index)} disabled={formData.details.length === 1}>Xóa dòng</button></div>
            <div className="row">
              <div className="col-lg-12 pb-3"><label htmlFor={`product-${index}`} className="form-label">Sản phẩm</label><select id={`product-${index}`} className="form-select" value={detail.product_id} onChange={(event) => updateDetail(index, 'product_id', event.target.value)} required><option value="">-- Chọn sản phẩm --</option>{options.products.map((product) => <option key={product.product_id} value={product.product_id}>{product.name} (tồn: {product.quantity})</option>)}</select></div>
              <div className="col-sm-4 col-lg-2 pb-3"><label htmlFor={`quantity-${index}`} className="form-label">Số lượng</label><input id={`quantity-${index}`} type="number" min="1" step="1" className="form-control" value={detail.quantity} onChange={(event) => updateDetail(index, 'quantity', event.target.value)} required /></div>
              <div className="col-sm-4 col-lg-2 pb-3"><label htmlFor={`unitprice-${index}`} className="form-label">Đơn giá</label><input id={`unitprice-${index}`} type="number" min="0" step="0.01" className="form-control" value={detail.unitprice} onChange={(event) => updateDetail(index, 'unitprice', event.target.value)} required /></div>
              <div className="col-sm-4 col-lg-2 pb-3"><label className="form-label">Thành tiền</label><div className="form-control bg-light">{((Number(detail.quantity) || 0) * (Number(detail.unitprice) || 0)).toLocaleString('vi-VN')} đ</div></div>
              <div className="col-md-6 col-lg-2 pb-3"><label htmlFor={`batch-${index}`} className="form-label">Lô</label><input id={`batch-${index}`} className="form-control" value={detail.batchnumber} onChange={(event) => updateDetail(index, 'batchnumber', event.target.value)} /></div>
              <div className="col-md-6 col-lg-2 pb-3"><label htmlFor={`expiry-${index}`} className="form-label">HSD</label><input id={`expiry-${index}`} type="date" className="form-control" value={detail.expirydate} onChange={(event) => updateDetail(index, 'expirydate', event.target.value)} /></div>
            </div>
          </div>
        ))}
        <div className="d-flex justify-content-end align-items-center gap-3 mb-3"><strong>Tổng phiếu: {totalAmount.toLocaleString('vi-VN')} đ</strong></div>
        <div className="d-flex gap-2"><button type="submit" className="btn btn-primary" disabled={isSubmitting || loading}>{isSubmitting ? 'Đang lưu...' : 'Cập nhật phiếu'}</button><button type="button" className="btn btn-secondary" onClick={() => navigate('/admin/inventory')}>Hủy</button></div>
      </form>
    </div>
  );
}
