import { useCallback, useEffect, useState } from "react";
import Cookies from "js-cookie";
import { Link, useNavigate } from "react-router-dom";
import AccountSidebar from "../../component/AccountSidebar";
import { useCart } from "../../context/CartContext";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const STATUS_TABS = [
  { key: "all", label: "Tất cả" },
  { key: "pending", label: "Chờ xác nhận" },
  { key: "confirmed", label: "Đã xác nhận" },
  { key: "preparing", label: "Đang chuẩn bị hàng" },
  { key: "delivering", label: "Đang giao hàng" },
  { key: "completed", label: "Hoàn thành" },
  { key: "returned", label: "Hoàn hàng" },
  { key: "cancelled", label: "Đã hủy" },
];

const getToken = () =>
  Cookies.get("userToken") ||
  localStorage.getItem("userToken") ||
  localStorage.getItem("hogi_user_token") ||
  "";

const formatVND = (value) => `${Number(value || 0).toLocaleString("vi-VN")} đ`;
const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  return `${API_URL}/${image.replace(/^\/+/, "")}`;
};

export default function MyOrdersPage() {
  const [activeTab, setActiveTab] = useState("all");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const fetchUserOrders = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `${API_URL}/api/orders/user?status=${activeTab}`,
        {
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      if (!response.ok) throw new Error("Không thể tải đơn hàng");
      const data = await response.json();
      if (!data.success)
        throw new Error(data.message || "Không thể tải đơn hàng");
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (error) {
      console.error("Fetch orders error:", error);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    const timer = setTimeout(fetchUserOrders, 0);
    return () => clearTimeout(timer);
  }, [fetchUserOrders]);

  const handleCancelOrder = async (orderId) => {
    if (!window.confirm("Bạn có chắc chắn muốn hủy đơn hàng này?")) return;
    try {
      const response = await fetch(`${API_URL}/api/orders/${orderId}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!response.ok) throw new Error("Không thể hủy đơn hàng");
      await fetchUserOrders();
    } catch (error) {
      console.error("Cancel order error:", error);
      window.alert("Có lỗi xảy ra khi hủy đơn hàng");
    }
  };

  const handleBuyAgain = async (items) => {
    await Promise.all(
      items.map((item) =>
        addToCart({ ...item, product_id: item.product_id }, item.quantity, {
          suppressNotification: true,
        }),
      ),
    );
    navigate("/user/checkout/cart");
  };

  return (
    <div className="my-orders-layout">
      <div className="order-detail-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep"><img width="10" height="10" src="https://img.icons8.com/ios-filled/50/forward--v1.png" alt="forward--v1"/></span>
        <Link to="/user/orders">Đơn hàng của tôi</Link>
      </div>
      <div className="my-orders-container">
        <div className="my-orders-sidebar-col">
          <AccountSidebar />
        </div>
        <main className="my-orders-main-col">
          <div className="my-orders-header-card">
            <h1 className="my-orders-title">Đơn hàng của tôi</h1>
            <div className="my-orders-status-tabs">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`status-tab-btn ${activeTab === tab.key ? "is-active" : ""}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="my-orders-list">
            {loading ? (
              <div className="my-orders-loading" role="status">
                Đang tải đơn hàng...
              </div>
            ) : orders.length === 0 ? (
              <div className="my-orders-empty">
                <p>Bạn chưa có đơn hàng nào.</p>
                <Link to="/products" className="btn-explore">
                  Khám phá sản phẩm ngay
                </Link>
              </div>
            ) : (
              orders.map((order) => (
                <div className="order-item-card" key={order.order_id}>
                  <div className="order-item-header">
                    <div className="order-item-header-left">
                      <strong className="order-code">#{order.order_id} </strong>
                      <span className="order-summary-meta">
                        {" "}
                        ({order.quantity} sản phẩm / 1 đơn)
                      </span>
                      <span className={`order-status-badge ${order.status}`}>
                        {order.latest_status}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-view-details"
                      onClick={() => navigate(`/user/orders/${encodeURIComponent(order.order_id)}`)}
                    >
                      Chi tiết
                    </button>
                  </div>
                  <div className="order-delivery-bar">
                    <span>Giao: {order.deliveryDate || "Đang cập nhật"}</span>
                    <span className="total-price-value">
                      {formatVND(order.totalamount)}
                    </span>
                  </div>
                  <div className="order-products-list">
                    {(order.items || []).map((item) => (
                      <div
                        className="order-product-row"
                        key={item.id || `${order.order_id}-${item.product_id}`}
                      >
                        <img
                          src={getImageUrl(item.image_url || item.image)}
                          alt={item.product_name || item.name}
                          className="order-product-img"
                        />
                        <div className="order-product-info">
                          <div className="order-product-brand">{item.brand_name || item.brand}</div>
                          <div className="order-product-name">{item.product_name || item.name}</div>
                          <div className="order-product-variant">{item.size || item.variant || "Tiêu chuẩn"}</div>
                        </div>
                        <div className="order-product-price-col">
                          <span className="order-product-qty">{item.quantity} x </span>
                          <span className="order-product-price">{formatVND(item.price)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="order-actions">
                    {(order.status === "pending" || order.status === "confirmed" || order.status === "preparing") && (
                      <button
                        type="button"
                        className="btn-cancel"
                        onClick={() => handleCancelOrder(order.order_id)}
                      >
                        Hủy đơn hàng
                      </button>
                    )}
                    {/* {(order.status === "cancelled" ||
                      order.status === "completed") && ( */}
                      <button
                        type="button"
                        className="btn-buy-again"
                        onClick={() => handleBuyAgain(order.items || [])}
                      >
                        Mua lại
                      </button>
                    {/* )} */}
                  </div>
                </div>
              ))
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

