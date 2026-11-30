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
  localStorage.getItem("HOOGI_user_token") ||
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

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [cancelReason, setCancelReason] = useState("Không có nhu cầu mua nữa");
  const [customReason, setCustomReason] = useState("");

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

  const handleOpenCancelModal = (orderId) => {
    setSelectedOrderId(orderId);
    setCancelModalOpen(true);
  };

  const handleConfirmCancelOrder = async () => {
    if (!selectedOrderId) return;
    try {
      const finalReason =
        cancelReason === "Khác" ? customReason.trim() || "Khác" : cancelReason;
      const response = await fetch(
        `${API_URL}/api/orders/${selectedOrderId}/cancel`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({ reason: finalReason }),
        },
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Không thể hủy đơn hàng");
      }
      setCancelModalOpen(false);
      setSelectedOrderId(null);
      setCancelReason("Không có nhu cầu mua nữa");
      setCustomReason("");
      await fetchUserOrders();
    } catch (error) {
      console.error("Cancel order error:", error);
      window.alert(error.message || "Có lỗi xảy ra khi hủy đơn hàng");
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
        <span className="breadcrumb-sep">
          <img
            width="10"
            height="10"
            src="https://img.icons8.com/ios-filled/50/forward--v1.png"
            alt="forward--v1"
          />
        </span>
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
                      onClick={() =>
                        navigate(
                          `/user/orders/${encodeURIComponent(order.order_id)}`,
                        )
                      }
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
                          <div className="order-product-brand">
                            {item.brand_name || item.brand}
                          </div>
                          <div className="order-product-name">
                            {item.product_name || item.name}
                          </div>
                          <div className="order-product-variant">
                            {item.size || item.variant || "Tiêu chuẩn"}
                          </div>
                        </div>
                        <div className="order-product-price-col">
                          <span className="order-product-qty">
                            {item.quantity} x{" "}
                          </span>
                          <span className="order-product-price">
                            {formatVND(item.price)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="order-actions">
                    {(order.status === "pending" ||
                      order.status === "confirmed" ||
                      order.status === "preparing") && (
                      <button
                        type="button"
                        className="btn-cancel"
                        onClick={() => handleOpenCancelModal(order.order_id)}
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

      {cancelModalOpen && (
        <div className="delete-modal-overlay">
          <div className="delete-modal-content">
            <div className="delete-modal-icon-wrapper">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#dc2626"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                <line x1="10" y1="11" x2="10" y2="17"></line>
                <line x1="14" y1="11" x2="14" y2="17"></line>
              </svg>
            </div>
            <h3 className="delete-modal-title">
              Hủy đơn hàng #{selectedOrderId}?
            </h3>
            <div className="my-orders-cancel-reasons">
              <p className="my-orders-cancel-title">Vui lòng chọn lý do hủy:</p>
              {[
                "Không có nhu cầu mua nữa",
                "Muốn thay đổi sản phẩm / kích thước / địa chỉ",
                "Tìm thấy giá rẻ hơn ở nơi khác",
                "Khác",
              ].map((reason) => (
                <label key={reason} className="my-orders-cancel-radio-label">
                  <input
                    type="radio"
                    name="cancelReason"
                    value={reason}
                    checked={cancelReason === reason}
                    onChange={() => setCancelReason(reason)}
                    className="my-orders-cancel-radio-input"
                  />
                  <span>{reason}</span>
                </label>
              ))}
              {cancelReason === "Khác" && (
                <textarea
                  placeholder="Nhập lý do cụ thể của bạn..."
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  className="my-orders-cancel-textarea"
                />
              )}
            </div>
            <div className="delete-modal-actions">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => setCancelModalOpen(false)}
              >
                Không
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleConfirmCancelOrder}
              >
                Xác nhận hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
