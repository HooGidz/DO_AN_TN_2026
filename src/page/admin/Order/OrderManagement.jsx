import { useEffect, useState } from 'react';
import { authFetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const formatMoney = (value) => `${Number(value || 0).toLocaleString('vi-VN')} đ`;
const formatDate = (value) => value ? new Date(value).toLocaleString('vi-VN') : '—';
const statusClass = (status) => {
  if (status === 'Hoàn thành') return 'bg-label-success';
  if (status === 'Đã hủy') return 'bg-label-danger';
  if (status === 'Đang giao hàng') return 'bg-label-info';
  if (status === 'Đã xác nhận' || status === 'Đang xử lý') return 'bg-label-primary';
  return 'bg-label-warning';
};

async function readResponse(response, fallback) {
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || fallback);
  return result;
}

export default function OrderManagement() {
  const [orders, setOrders] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [description, setDescription] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ page: String(page), limit: '10', search, status: statusFilter });
    authFetch(`${API_URL}/api/order?${query}`)
      .then((response) => readResponse(response, 'Không thể tải danh sách đơn hàng'))
      .then((result) => {
        if (!active) return;
        setOrders(result.orders || []);
        setStatuses(result.statuses || []);
        setTotal(Number(result.total || 0));
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, search, statusFilter, refreshVersion]);

  const reloadOrders = () => {
    setLoading(true);
    setError('');
    setRefreshVersion((current) => current + 1);
  };

  const openOrder = async (orderId) => {
    setSelected(null);
    setDetailLoading(true);
    setError('');
    try {
      const response = await authFetch(`${API_URL}/api/order/${orderId}`);
      const result = await readResponse(response, 'Không thể tải chi tiết đơn hàng');
      setSelected(result);
      setNextStatus(result.order.status_name || 'Chờ xác nhận');
      setDescription('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const updateStatus = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setSavingStatus(true);
    setError('');
    setNotice('');
    try {
      const response = await authFetch(`${API_URL}/api/order/${selected.order.order_id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, description }),
      });
      const result = await readResponse(response, 'Không thể cập nhật trạng thái đơn hàng');
      setNotice(result.message || 'Đã cập nhật trạng thái đơn hàng');
      await openOrder(selected.order.order_id);
      setOrders((current) => current.map((order) => order.order_id === selected.order.order_id ? { ...order, status_name: nextStatus } : order));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingStatus(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / 10));

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h1 className="mb-1">Quản lý đơn hàng</h1>
          <div className="text-muted pt-2">
            <h4>
              Tổng: {total.toLocaleString('vi-VN')} đơn hàng
            </h4>
            </div>
        </div>
        <button type="button" className="btn btn-outline-secondary" onClick={reloadOrders} disabled={loading} aria-label="Tải lại danh sách">
          <i className="bx bx-refresh me-1"></i>Tải lại
        </button>
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      <div className="card mb-3">
        <div className="card-body">
          <form className="row g-2 align-items-end" onSubmit={(event) => { event.preventDefault(); setLoading(true); setError(''); setPage(1); setSearch(searchInput.trim()); }}>
            <div className="col-md-6">
              <label htmlFor="order-search" className="form-label">Tìm đơn hàng</label>
              <input id="order-search" className="form-control" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Mã đơn, tên khách hoặc số điện thoại" />
            </div>
            <div className="col-md-4">
              <label htmlFor="order-status-filter" className="form-label">Trạng thái</label>
              <select id="order-status-filter" className="form-select" value={statusFilter} onChange={(event) => { setLoading(true); setStatusFilter(event.target.value); setPage(1); }}>
                <option value="">Tất cả trạng thái</option>
                {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
            <div className="col-md-2 d-grid">
              <button type="submit" className="btn btn-primary"><i className="bx bx-search me-1"></i>Tìm kiếm</button>
            </div>
          </form>
        </div>
      </div>

      <div className="card text-center">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="ps-4">Mã đơn</th>
                <th>Khách hàng</th>
                <th>Ngày đặt</th>
                <th className="text-center">Sản phẩm</th>
                <th className="text-center">Tổng tiền</th>
                <th>Trạng thái</th>
                <th className="text-end pe-4">Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan="7" className="text-center py-4">Đang tải đơn hàng...</td></tr> : orders.length === 0 ? <tr><td colSpan="7" className="text-center text-muted py-4">Không tìm thấy đơn hàng.</td></tr> : orders.map((order) => (
                <tr key={order.order_id}>
                  <td className="ps-4 fw-semibold">#{order.order_id}</td>
                  <td><div className="fw-semibold">{order.customername || 'Khách hàng'}</div><small className="text-muted">{order.phone || 'Chưa có số điện thoại'}</small></td>
                  <td>{formatDate(order.createddate)}</td>
                  <td className="text-center">{order.quantity} cái</td>
                  <td className="fw-semibold">{formatMoney(order.totalamount)}</td>
                  <td><span className={`badge ${statusClass(order.status_name)}`}>{order.status_name || 'Chưa cập nhật'}</span></td>
                  <td className="text-end pe-4"><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openOrder(order.order_id)}><i className="bx bx-show me-1"></i>Xem</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-body d-flex justify-content-between align-items-center border-top">
          <small className="text-muted">Trang {page} / {pageCount}</small>
          <div className="btn-group" role="group" aria-label="Phân trang đơn hàng">
            <button type="button" className="btn btn-outline-secondary" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((current) => current - 1); }}>Trước</button>
            <button type="button" className="btn btn-outline-secondary" disabled={page >= pageCount || loading} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Sau</button>
          </div>
        </div>
      </div>

      {detailLoading && <div className="modal-backdrop fade show"></div>}
      {detailLoading && (
        <div className="modal fade show" role="dialog" aria-modal="true" style={{ display: 'block' }}>
          <div className="modal-dialog modal-dialog-centered"><div className="modal-content"><div className="modal-body text-center py-5">Đang tải chi tiết đơn hàng...</div></div></div>
        </div>
      )}
      {selected && (
        <>
          <div className="modal fade show" role="dialog" aria-modal="true" aria-labelledby="order-detail-title" style={{ display: 'block' }}>
            <div className="modal-dialog modal-lg modal-dialog-scrollable">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 id="order-detail-title" className="modal-title">Chi tiết đơn hàng #{selected.order.order_id}</h5>
                  <button type="button" className="btn-close" aria-label="Đóng" onClick={() => setSelected(null)}></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3 mb-4">
                    <div className="col-sm-6"><small className="text-muted d-block">Khách hàng</small><strong>{selected.order.customername || '—'}</strong></div>
                    <div className="col-sm-6"><small className="text-muted d-block">Số điện thoại</small><strong>{selected.order.phone || '—'}</strong></div>
                    <div className="col-sm-6"><small className="text-muted d-block">Địa chỉ giao hàng</small><span>{selected.order.address || '—'}</span></div>
                    <div className="col-sm-6"><small className="text-muted d-block">Ngày đặt</small><span>{formatDate(selected.order.createddate)}</span></div>
                  </div>

                  <h6 className="fw-semibold">Sản phẩm</h6>
                  <div className="table-responsive mb-4">
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Sản phẩm</th><th className="text-center">Số lượng</th><th className="text-end">Đơn giá</th><th className="text-end">Thành tiền</th></tr></thead>
                      <tbody>
                        {selected.details.length ? selected.details.map((detail) => <tr key={detail.orderdetail_id}><td>{detail.product_name}</td><td className="text-center">{detail.quantity}</td><td className="text-end">{formatMoney(detail.price)}</td><td className="text-end">{formatMoney(Number(detail.price) * Number(detail.quantity))}</td></tr>) : <tr><td colSpan="4" className="text-center text-muted">Đơn hàng chưa có sản phẩm chi tiết.</td></tr>}
                      </tbody>
                      <tfoot><tr><th colSpan="3" className="text-end">Tổng cộng</th><th className="text-end">{formatMoney(selected.order.totalamount)}</th></tr></tfoot>
                    </table>
                  </div>

                  <h6 className="fw-semibold">Lịch sử trạng thái</h6>
                  {selected.status_history.length ? <ul className="list-group mb-4">{selected.status_history.map((item, index) => <li className="list-group-item d-flex justify-content-between gap-3" key={`${item.statusdate}-${index}`}><div><span className={`badge ${statusClass(item.name)} me-2`}>{item.name}</span>{item.description && <small className="text-muted">{item.description}</small>}</div><small className="text-muted text-nowrap">{formatDate(item.statusdate)}</small></li>)}</ul> : <p className="text-muted mb-4">Chưa có lịch sử trạng thái.</p>}

                  <form onSubmit={updateStatus}>
                    <h6 className="fw-semibold">Cập nhật trạng thái</h6>
                    <div className="row g-2">
                      <div className="col-md-5"><label className="form-label" htmlFor="next-order-status">Trạng thái mới</label><select id="next-order-status" className="form-select" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></div>
                      <div className="col-md-7"><label className="form-label" htmlFor="order-status-note">Ghi chú</label><input id="order-status-note" className="form-control" maxLength="500" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ghi chú cho lần cập nhật này" /></div>
                    </div>
                    <div className="d-flex justify-content-end mt-3"><button type="submit" className="btn btn-primary" disabled={savingStatus || nextStatus === selected.order.status_name}>{savingStatus ? 'Đang cập nhật...' : 'Lưu trạng thái'}</button></div>
                  </form>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" onClick={() => setSelected(null)}></div>
        </>
      )}
    </div>
  );
}