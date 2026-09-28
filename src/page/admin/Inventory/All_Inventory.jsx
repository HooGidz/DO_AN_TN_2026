import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const tabs = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'IMPORT', label: 'Phiếu nhập' },
  { value: 'EXPORT', label: 'Phiếu xuất' },
];
const statusLabels = {
  COMPLETED: { label: 'Hoàn tất', className: 'bg-label-success' },
  PENDING: { label: 'Chờ xử lý', className: 'bg-label-warning' },
  CANCELLED: { label: 'Đã hủy', className: 'bg-label-secondary' },
};
const reasonLabels = {
  DAMAGED: 'Hàng hư hỏng',
  PURCHASE: 'Nhập mua hàng',
  SALE: 'Xuất bán hàng',
};

const getReasonLabel = (reason) => {
  if (!reason) return '—';
  return reasonLabels[String(reason).trim().toUpperCase()] || reason;
};

export default function AllInventory() {
  const [filter, setFilter] = useState('ALL');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('danger');

  useEffect(() => {
    let active = true;
    const query = filter === 'ALL' ? '' : `?type=${filter}`;
    fetch(`${API_URL}/api/inventory${query}`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách phiếu kho');
        return data;
      })
      .then((data) => { if (active) setTransactions(Array.isArray(data) ? data : []); })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter]);

  const handleFilterChange = (nextFilter) => {
    setLoading(true);
    setMessage('');
    setFilter(nextFilter);
  };

  const handleDelete = async (transaction) => {
    if (!window.confirm(`Xóa phiếu ${transaction.transactioncode}? Tồn kho sẽ được hoàn lại nếu phiếu đã hoàn tất.`)) return;
    try {
      const response = await fetch(`${API_URL}/api/inventory/${transaction.transaction_id}`, { method: 'DELETE' });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Xóa phiếu thất bại');
      setTransactions((current) => current.filter((item) => item.transaction_id !== transaction.transaction_id));
      setMessageType('success');
      setMessage(result?.message || 'Đã xóa phiếu kho');
    } catch (error) {
      setMessageType('danger');
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="mb-0">Quản lý tồn kho</h1>
        <Link to={`/admin/inventory/new${filter === 'ALL' ? '' : `?type=${filter}`}`} className="btn btn-primary">Tạo phiếu</Link>
      </div>
      <div className="btn-group mb-3" role="group" aria-label="Lọc loại phiếu kho">
        {tabs.map((tab) => (
          <button key={tab.value} type="button" className={`btn ${filter === tab.value ? 'btn-primary' : 'btn-outline-primary'}`} aria-pressed={filter === tab.value} onClick={() => handleFilterChange(tab.value)}>
            {tab.label}
          </button>
        ))}
      </div>
      {message && <div className={`alert alert-${messageType}`} role="alert">{message}</div>}
      <div className="table-responsive">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>Mã phiếu</th>
              <th>Loại</th>
              <th>Lý do</th>
              <th>Sản phẩm</th>
              <th>Số dòng</th>
              <th>Nhà cung cấp</th>
              <th>Người tạo</th>
              <th>Ngày tạo</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="12" className="text-center">Đang tải dữ liệu...</td></tr>
            ) : transactions.length === 0 ? (
              <tr><td colSpan="12" className="text-center">Chưa có phiếu kho.</td></tr>
            ) : transactions.map((transaction, index) => (
              <tr key={transaction.transaction_id}>
                <td>{index + 1}</td>
                <td><strong>{transaction.transactioncode}</strong></td>
                <td>{transaction.transactiontype === 'IMPORT' ? <span className="badge bg-label-success">Nhập</span> : <span className="badge bg-label-warning">Xuất</span>}</td>
                <td>{getReasonLabel(transaction.reason)}</td>
                <td className="text-wrap" style={{ minWidth: 180, maxWidth: 280 }}>{transaction.product_names || '—'}</td>
                <td>{transaction.line_count}</td>
                <td>{transaction.providername || '—'}</td>
                <td>{transaction.account_fullname || transaction.account_username || '—'}</td>
                <td>{transaction.createdat ? new Date(transaction.createdat).toLocaleString('vi-VN') : '—'}</td>
                <td>{Number(transaction.totalamount || 0).toLocaleString('vi-VN')} đ</td>
                <td><span className={`badge ${statusLabels[transaction.status]?.className || 'bg-label-secondary'}`}>{statusLabels[transaction.status]?.label || 'Không xác định'}</span></td>
                <td>
                  <div className="d-flex gap-2">
                    <Link to={`/admin/inventory/${transaction.transaction_id}/edit`} className="btn btn-sm btn-outline-primary">Sửa</Link>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(transaction)}>Xóa</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
