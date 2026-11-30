import { useCallback, useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
} from 'chart.js';
import { Line, Doughnut, Pie } from 'react-chartjs-2';
import { authFetch } from './apiFetch';
import { getOrderStatusBadgeClass } from './orderStatus';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const formatMoney = (value) => Number(value || 0).toLocaleString('vi-VN');
const formatDateInput = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const defaultDateTo = formatDateInput(new Date());
const defaultDateFrom = formatDateInput(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
const formatDateTime = (value) => {
  if (!value) return 'Không có thời gian';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
};

const emptyDashboardData = {
  revenue: 0,
  new_order_count: 0,
  new_customers: 0,
  low_stock_count: 0,
  total_inventory_value: 0,
  stagnant_products: [],
  top_products: [],
  latest_orders: [],
  top_customers: [],
  revenue_by_day: [],
  category_stats: [],
  inventory_stats: { out_of_stock: 0, low_stock: 0, in_stock: 0 },
};
const requestDashboard = async (from, to) => {
  const response = await authFetch(`${API_URL}/api/dashboard?date_from=${encodeURIComponent(from)}&date_to=${encodeURIComponent(to)}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Unable to load dashboard data');
  return result;
};
const normalizeDashboardData = (result) => ({
  ...emptyDashboardData,
  ...result,
  inventory_stats: { ...emptyDashboardData.inventory_stats, ...result.inventory_stats },
});

// Đăng ký các thành phần cần thiết cho Chart.js
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

export default function AdminDashboard() {
  // State quản lý ngày lọc
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(defaultDateTo);
  const [dashboardData, setDashboardData] = useState(emptyDashboardData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (from, to) => {
    try {
      const result = await requestDashboard(from, to);
      setDashboardData(normalizeDashboardData(result));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    requestDashboard(defaultDateFrom, defaultDateTo)
      .then((result) => setDashboardData(normalizeDashboardData(result)))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  // Cấu hình Biểu đồ đường (Doanh thu)
  const lineChartData = {
    labels: (dashboardData.revenue_by_day || []).map((item) => new Date(item.date).toLocaleDateString('vi-VN')),
    datasets: [
      {
        label: 'Doanh thu (VNĐ)',
        data: (dashboardData.revenue_by_day || []).map((item) => Number(item.revenue || 0)),
        borderColor: '#4e73df',
        backgroundColor: 'rgba(78, 115, 223, 0.1)',
        fill: true,
        tension: 0.4,
      },
    ],
  };

  // Cấu hình Biểu đồ danh mục (Doughnut)
  const doughnutChartData = {
    labels: (dashboardData.category_stats || []).map((item) => item.name),
    datasets: [
      {
        data: (dashboardData.category_stats || []).map((item) => Number(item.quantity || 0)),
        backgroundColor: ['#4e73df', '#1cc88a', '#36b9cc', '#f6c23e'],
      },
    ],
  };

  // Cấu hình Biểu đồ Trạng thái hàng hóa (Pie)
  const pieChartData = {
    labels: ['Hết hàng', 'Sắp hết', 'Còn hàng'],
    datasets: [
      {
        data: [
          dashboardData.inventory_stats.out_of_stock,
          dashboardData.inventory_stats.low_stock,
          dashboardData.inventory_stats.in_stock,
        ],
        backgroundColor: ['#e74a3b', '#f6c23e', '#1cc88a'],
      },
    ],
  };

  // Hàm xử lý khi bấm nút Lọc Nhanh
  const handleFilterQuick = (type) => {
    setLoading(true);
    setError('');
    const to = new Date();
    let from = new Date();

    if (type === 'today') {
      from = to;
    } else if (type === '7days') {
      from.setDate(to.getDate() - 7);
    } else if (type === 'thisMonth') {
      from = new Date(to.getFullYear(), to.getMonth(), 1);
    }

    const formatDate = formatDateInput;
    setDateFrom(formatDate(from));
    setDateTo(formatDate(to));
    loadDashboard(formatDate(from), formatDate(to));
  };

  return (
    <div className="dashboard-container">
      {/* HEADER FILTER */}
      <div className="row align-items-center mb-4">
        <div className="col-md-5">
          <h3 className="fw-bold text-dark mb-1">Tổng quan kinh doanh</h3>
          <p className="text-muted small mb-0">{error || (loading ? 'Đang tải dữ liệu...' : 'Chào mừng trở lại! Đây là tình hình cửa hàng của bạn.')}</p>
        </div>
        <div className="col-md-7">
          <div className="d-flex flex-wrap gap-2 justify-content-md-end">
            <div className="btn-group shadow-sm">
              <button onClick={() => handleFilterQuick('today')} className="btn btn-white btn-sm border">Hôm nay</button>
              <button onClick={() => handleFilterQuick('7days')} className="btn btn-white btn-sm border">7 ngày qua</button>
              <button onClick={() => handleFilterQuick('thisMonth')} className="btn btn-white btn-sm border">Tháng này</button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setLoading(true); setError(''); loadDashboard(dateFrom, dateTo); }}>
              <div className="d-flex gap-1 align-items-center shadow-sm bg-white p-1 border rounded">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="form-control form-control-sm border-0"
                />
                <span className="text-muted">-</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="form-control form-control-sm border-0"
                />
                <button type="submit" className="btn btn-primary btn-sm px-3">Lọc</button>
              </div>
            </form>
            <button className="btn btn-success btn-sm shadow-sm">
              <i className="bx bx-export me-1"></i> Xuất File
            </button>
          </div>
        </div>
      </div>

      {/* STAT CARDS */}
      <div className="row mb-2">
        <div className="col-xl-3 col-md-6 mb-4">
          <div className="card shadow-sm h-100 py-2 border-start border-primary border-4">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <div className="text-xs fw-bold text-primary text-uppercase mb-1">Doanh thu</div>
                  <div className="h4 mb-0 fw-bold text-dark">{formatMoney(dashboardData.revenue)} VNĐ</div>
                </div>
                <div className="icon-box bg-primary text-white p-3 rounded-circle"><i className="bx bx-dollar-circle fs-3"></i></div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-3 col-md-6 mb-4">
          <div className="card shadow-sm h-100 py-2 border-start border-success border-4">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <div className="text-xs fw-bold text-success text-uppercase mb-1">Đơn hàng mới</div>
                  <div className="h4 mb-0 fw-bold text-dark">{dashboardData.new_order_count}</div>
                </div>
                <div className="icon-box bg-success text-white p-3 rounded-circle"><i className="bx bx-shopping-bag fs-3"></i></div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-3 col-md-6 mb-4">
          <div className="card shadow-sm h-100 py-2 border-start border-info border-4">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <div className="text-xs fw-bold text-info text-uppercase mb-1">Khách hàng mới</div>
                  <div className="h4 mb-0 fw-bold text-dark">{dashboardData.new_customers}</div>
                </div>
                <div className="icon-box bg-info text-white p-3 rounded-circle"><i className="bx bx-user-plus fs-3"></i></div>
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-3 col-md-6 mb-4">
          <div className="card shadow-sm h-100 py-2 border-start border-danger border-4">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <div className="text-xs fw-bold text-danger text-uppercase mb-1">Sắp hết hàng</div>
                  <div className="h4 mb-0 fw-bold text-dark">{dashboardData.low_stock_count}</div>
                  <div className="text-muted small mt-2">Cần nhập kho ngay</div>
                </div>
                <div className="icon-box bg-danger text-white p-3 rounded-circle"><i className="bx bx-error fs-3"></i></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CHARTS SECTION */}
      <div className="row mb-4">
        <div className="col-xl-8 col-lg-7 mb-4">
          <div className="card shadow h-100">
            <div className="card-header bg-white py-3">
              <h5 className="m-0 fw-bold text-primary">Biến động doanh thu</h5>
            </div>
            <div className="card-body">
              <div style={{ height: '300px' }}>
                <Line data={lineChartData} options={{ maintainAspectRatio: false }} />
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-4 col-lg-5 mb-4">
          <div className="card shadow h-100">
            <div className="card-header bg-white py-3">
              <h5 className="m-0 fw-bold text-primary">Phân loại danh mục</h5>
            </div>
            <div className="card-body">
              <div style={{ height: '300px' }}>
                <Doughnut data={doughnutChartData} options={{ maintainAspectRatio: false }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* INVENTORY & TOP PRODUCTS */}
      <div className="row mb-4">
        <div className="col-xl-4 mb-4">
          <div className="card shadow h-100">
            <div className="card-header bg-white py-3">
              <h5 className="m-0 fw-bold text-primary">Trạng thái hàng hóa</h5>
            </div>
            <div className="card-body">
              <div style={{ height: '280px' }}>
                <Pie data={pieChartData} options={{ maintainAspectRatio: false }} />
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-8 mb-4">
          <div className="card shadow h-100">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <h5 className="m-0 fw-bold text-primary">Sản phẩm tồn kho nhiều nhất</h5>
              <div className="text-end">
                <small className="text-muted d-block fs-7">TỔNG GIÁ TRỊ KHO</small>
                <span className="badge bg-primary text-white fw-bold fs-6">
                  {formatMoney(dashboardData.total_inventory_value)} VNĐ
                </span>
              </div>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover mb-0">
                  <thead className="table-light small text-muted">
                    <tr>
                      <th className="ps-4">Sản phẩm</th>
                      <th className="text-center">Số lượng tồn</th>
                      <th className="text-end pe-4">Giá trị tồn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboardData.stagnant_products || []).map((p) => (
                      <tr key={p.id}>
                        <td className="ps-4">
                          <div className="d-flex align-items-center">
                            <span className="small fw-bold">{p.name}</span>
                          </div>
                        </td>
                        <td className="text-center fw-bold">{p.quantity}</td>
                        <td className="text-end pe-4 fw-bold text-dark">
                          {formatMoney(Number(p.quantity) * Number(p.price))} VNĐ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TOP SELLERS & LATEST ORDERS */}
      <div className="row mb-4">
        <div className="col-lg-6 mb-4">
          <div className="card shadow h-100">
            <div className="card-header bg-white py-3">
              <h5 className="m-0 fw-bold text-primary">Top 5 Sản phẩm bán chạy</h5>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light text-muted small">
                    <tr>
                      <th className="ps-4">Sản phẩm</th>
                      <th className="text-center">Số lượng</th>
                      <th className="text-end pe-4">Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboardData.top_products || []).map((prod) => (
                      <tr key={prod.id}>
                        <td className="ps-4">{prod.name}</td>
                        <td className="text-center">{prod.total_sold}</td>
                        <td className="text-end pe-4 fw-bold">{formatMoney(prod.total_revenue)} VNĐ</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-6 mb-4">
          <div className="card shadow h-100">
            <div className="card-header bg-white py-3">
              <h5 className="m-0 fw-bold text-primary">Đơn hàng vừa đặt</h5>
            </div>
            <div className="card-body p-0">
              <div className="list-group list-group-flush">
                {(dashboardData.latest_orders || []).map((order) => (
                  <div key={order.order_id} className="list-group-item d-flex justify-content-between align-items-center py-3">
                    <div>
                      <h6 className="mb-0 fw-bold">#DH{order.order_id} - {order.customername}</h6>
                      <small className="text-muted">{formatDateTime(order.createddate)}</small>
                    </div>
                    <span className={`badge ${getOrderStatusBadgeClass(order.status_name)} rounded-pill`}>{order.status_name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TOP CUSTOMERS */}
      <div className="row">
        <div className="col-12">
          <div className="card shadow">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <h5 className="m-0 fw-bold text-primary">Top Khách hàng thân thiết</h5>
              <button className="btn btn-sm btn-link p-0 text-decoration-none">Tất cả</button>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-4">Khách hàng</th>
                      <th>Đơn hàng</th>
                      <th>Tổng chi tiêu</th>
                      <th>Hạng</th>
                      <th className="text-end pe-4">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboardData.top_customers || []).map((customer, idx) => (
                      <tr key={idx}>
                        <td className="ps-4">
                          <div className="d-flex align-items-center">
                            <div className="avatar-circle bg-light text-primary fw-bold p-2 me-3 rounded-circle">
                              {(customer.fullname || '?').charAt(0)}
                            </div>
                            <div>
                              <div className="fw-bold">{customer.fullname}</div>
                              <div className="small text-muted">{customer.phone}</div>
                            </div>
                          </div>
                        </td>
                        <td>{customer.order_count} đơn</td>
                        <td className="fw-bold text-success">{formatMoney(customer.total_spend)}đ</td>
                        <td><span className="badge bg-warning text-dark">VIP</span></td>
                        <td className="text-end pe-4">
                          <button className="btn btn-sm btn-outline-secondary border-0"><i className="bx bx-dots-vertical-rounded"></i></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
