import { useCallback, useEffect, useState } from "react";
import Cookies from "js-cookie";
import { Link, useNavigate, useParams } from "react-router-dom";
import AccountSidebar from "../../component/AccountSidebar";
import InvoiceModal from "../../component/InvoiceModal";
import InvoiceSummaryDetails from "../../component/InvoiceSummaryDetails";
import { useCart } from "../../context/CartContext";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const getToken = () =>
  Cookies.get("userToken") ||
  localStorage.getItem("userToken") ||
  localStorage.getItem("HOOGI_user_token") ||
  "";

const formatVND = (value) => `${Number(value || 0).toLocaleString("vi-VN")} đ`;

const maskPhone = (phone) => {
  const value = String(phone || "");
  return value.length > 4
    ? `${value.slice(0, 3)}****${value.slice(-3)}`
    : value;
};

const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  return `${API_URL}/${image.replace(/^\/+/, "")}`;
};

const isInvoiceAllowed = (order) => {
  return order?.invoiceEditable === true;
};

export default function OrderDetailPage() {
  const { order_id } = useParams();
  console.log("OrderDetailPage: order_id =", order_id);
  const navigate = useNavigate();
  const { addToCart, user } = useCart();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("Không có nhu cầu mua nữa");
  const [customReason, setCustomReason] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);

  const fetchOrderDetail = useCallback(async () => {
    if (!order_id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${API_URL}/api/orders/${encodeURIComponent(order_id)}`,
        {
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      if (!response.ok) throw new Error("Không thể tải chi tiết đơn hàng");
      const data = await response.json();
      if (!data.success)
        throw new Error(data.message || "Không thể tải chi tiết đơn hàng");
      setOrder(data.order);
      setInvoiceData(data.order.invoice || null);
    } catch (err) {
      console.error("Fetch order detail error:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [order_id]);

  const handleSaveInvoice = async (invoice) => {
    if (!order?.order_id) throw new Error("Không tìm thấy đơn hàng");

    const response = await fetch(
      `${API_URL}/api/orders/${encodeURIComponent(order.order_id)}/invoice`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(invoice),
      },
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      throw new Error(result?.message || "Không thể lưu thông tin hóa đơn");
    }

    setInvoiceData(result.invoice);
  };

  useEffect(() => {
    const timer = setTimeout(fetchOrderDetail, 0);
    return () => clearTimeout(timer);
  }, [fetchOrderDetail]);

  const handleOpenCancelModal = () => {
    setCancelModalOpen(true);
  };

  const handleConfirmCancelOrder = async () => {
    if (!order?.order_id || isCancelling) return;
    setIsCancelling(true);
    try {
      const finalReason =
        cancelReason === "Khác" ? customReason.trim() || "Khác" : cancelReason;
      const response = await fetch(
        `${API_URL}/api/orders/${encodeURIComponent(order.order_id)}/cancel`,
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
      setCancelReason("Không có nhu cầu mua nữa");
      setCustomReason("");
      await fetchOrderDetail();
    } catch (error) {
      console.error("Cancel order error:", error);
      window.alert(error.message || "Có lỗi xảy ra khi hủy đơn hàng");
    } finally {
      setIsCancelling(false);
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
  if (loading) {
    return (
      <div className="order-detail-layout">
        <div className="home2-shell order-detail-container">
          <div className="order-detail-sidebar-col">
            <AccountSidebar />
          </div>
          <main className="order-detail-main-col">
            <div className="order-detail-loading">
              Đang tải chi tiết đơn hàng...
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="order-detail-layout">
        <div className="home2-shell order-detail-container">
          <div className="order-detail-sidebar-col">
            <AccountSidebar />
          </div>
          <main className="order-detail-main-col">
            <div className="order-detail-error">
              <p>{error || "Không tìm thấy đơn hàng"}</p>
              <button
                type="button"
                className="btn-back-list"
                onClick={() => navigate("/user/orders")}
              >
                Quay lại danh sách đơn hàng
              </button>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const subtotal = order.totalPrice || order.totalamount || 0;
  const discount = 0;
  const shippingFee = 0;
  const totalAmount = subtotal - discount + shippingFee;
  const itemCount = order.items
    ? order.items.reduce((sum, i) => sum + i.quantity, 0)
    : order.itemCount || 1;

  return (
    <div className="order-detail-layout">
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
        <span className="breadcrumb-sep">
          <img
            width="10"
            height="10"
            src="https://img.icons8.com/ios-filled/50/forward--v1.png"
            alt="forward--v1"
          />
        </span>
        <span className="breadcrumb-current">Chi tiết đơn hàng</span>
      </div>

      <div className="order-detail-container">
        <div className="order-detail-sidebar-col">
          <AccountSidebar />
        </div>

        <main className="order-detail-main-col">
          <div className="order-detail-card card-overview">
            <div className="card-overview-header">
              <button
                type="button"
                className="btn-back-link"
                onClick={() => navigate("/user/orders")}
              >
                <img
                  width="12"
                  height="12"
                  src="https://img.icons8.com/ios-filled/50/back.png"
                  alt="back"
                />{" "}
                Quay lại
              </button>
              <h2 className="order-title-heading">
                Chi tiết đơn hàng #{order.order_id}
              </h2>
            </div>

            <div className="card-overview-body">
              <div className="overview-left-col">
                <div className="overview-line-1">
                  <span className="overview-order-code">
                    Mã đơn hàng: <strong>#{order.order_id}</strong> ({itemCount}{" "}
                    sản phẩm/ 1 kiện)
                  </span>
                </div>
                <div className="overview-date">
                  Ngày đặt: {order.createdDateFormatted || "09/11/2026, 11:08"}
                </div>
                <div className="overview-section-title">Địa chỉ nhận hàng</div>
                <div className="overview-address-user">
                  <span className="badge-home">Nhà riêng</span>
                  <span className="user-fullname-phone">
                    {order.customername || "Hoàng Đình Giáp"} -{" "}
                    {maskPhone(order.phone)}
                  </span>
                </div>
                <div className="overview-address-detail">
                  {order.address ||
                    "30 Đường Phạm Ngọc Thạch, Phường Trường Vinh, Tỉnh Nghệ An"}
                </div>
              </div>
              <div className="overview-right-col">
                <div className="payment-method-row">
                  <span className="payment-label">Hình thức thanh toán</span>
                  <span className="payment-badge-pill">
                    {String(
                      order.paymentmethod || order.paymentMethodName || "cod",
                    ).toUpperCase()}
                  </span>
                </div>
                <div className="payment-calc-rows">
                  <div className="calc-row">
                    <span>Tạm tính ({itemCount})</span>
                    <span>{formatVND(subtotal)}</span>
                  </div>
                  <div className="calc-row">
                    <span>Giảm giá</span>
                    <span>-{formatVND(discount)}</span>
                  </div>
                  <div className="calc-row">
                    <span>Phí vận chuyển</span>
                    <span>{formatVND(shippingFee)}</span>
                  </div>
                </div>
                <div className="payment-total-row">
                  <span className="total-label-vat">Thành tiền (Đã VAT)</span>
                  <span className="total-amount-value">
                    {formatVND(totalAmount)}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="order-detail-card card-package">
            <div className="package-sub-bar">
              <div className="package-bar-left">
                <span className="package-code-text">Kiện 1/1</span>
                <span className="package-sep">|</span>
                <span className="package-delivery-time">
                  Giao: {order.deliveryDateRange || "12/11/2026 - 14/11/2026"}
                </span>
                <span className={`package-status-tag ${order.status}`}>
                  {order.latest_status || "Đã hủy"}
                </span>
              </div>
              <div className="package-bar-right">
                <span>Giảm giá: {formatVND(discount)}</span>
                <span className="package-sep">|</span>
                <span>Phí vận chuyển: {formatVND(shippingFee)}</span>
              </div>
            </div>

            <div className="package-products-list">
              {(order.items || []).map((item) => (
                <div
                  className="package-product-item"
                  key={item.id || item.product_id}
                >
                  <div className="pkg-product-thumb-wrap">
                    <img
                      src={getImageUrl(item.image)}
                      alt={item.name}
                      className="pkg-product-img"
                    />
                  </div>
                  <div className="pkg-product-info">
                    <div className="pkg-product-brand">
                      {item.brand || "Thương hiệu"}
                    </div>
                    <div className="pkg-product-name">
                      {item.name || "Sản phẩm"}
                    </div>
                    <div className="pkg-product-variant">
                      {item.variant || item.size || "Tiêu chuẩn"}
                    </div>
                  </div>
                  <div className="pkg-product-pricing">
                    <span className="pkg-item-calc">
                      {item.quantity} &nbsp;&times;&nbsp;{" "}
                      {formatVND(item.price)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="package-card-footer">
              {(order.status === "pending" ||
                order.status === "confirmed" ||
                order.status === "preparing") && (
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={handleOpenCancelModal}
                >
                  Hủy đơn hàng
                </button>
              )}
              <button
                type="button"
                className="btn-buy-again-pill"
                onClick={() => handleBuyAgain(order.items || [])}
              >
                Mua lại
              </button>
            </div>
          </div>
          {cancelModalOpen && (
            <div className="delete-modal-overlay">
              <div
                className="delete-modal-content"
                role="dialog"
                aria-modal="true"
                aria-labelledby="order-cancel-title"
              >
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
                <h3 className="delete-modal-title" id="order-cancel-title">
                  Hủy đơn hàng #{order.order_id}?
                </h3>
                <div className="my-orders-cancel-reasons">
                  <p className="my-orders-cancel-title">
                    Vui lòng chọn lý do hủy:
                  </p>
                  {[
                    "Không có nhu cầu mua nữa",
                    "Muốn thay đổi sản phẩm / kích thước / địa chỉ",
                    "Tìm thấy giá rẻ hơn ở nơi khác",
                    "Khác",
                  ].map((reason) => (
                    <label
                      key={reason}
                      className="my-orders-cancel-radio-label"
                    >
                      <input
                        type="radio"
                        name="cancelReason"
                        value={reason}
                        checked={cancelReason === reason}
                        onChange={() => setCancelReason(reason)}
                        className="my-orders-cancel-radio-input"
                        disabled={isCancelling}
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                  {cancelReason === "Khác" && (
                    <textarea
                      placeholder="Nhập lý do cụ thể của bạn..."
                      value={customReason}
                      onChange={(event) => setCustomReason(event.target.value)}
                      className="my-orders-cancel-textarea"
                      disabled={isCancelling}
                    />
                  )}
                </div>
                <div className="delete-modal-actions">
                  <button
                    type="button"
                    className="btn-delete-cancel"
                    onClick={() => setCancelModalOpen(false)}
                    disabled={isCancelling}
                  >
                    Không
                  </button>
                  <button
                    type="button"
                    className="btn-delete-confirm"
                    onClick={handleConfirmCancelOrder}
                    disabled={isCancelling}
                  >
                    {isCancelling ? "Đang hủy..." : "Xác nhận hủy"}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="order-detail-card card-invoice-info">
            <div className="invoice-bar-header">
              <span className="invoice-bar-title">Thông tin hoá đơn</span>
              <button
                type="button"
                className="btn-invoice-action"
                disabled={!isInvoiceAllowed(order)}
                onClick={() =>
                  isInvoiceAllowed(order) && setIsInvoiceModalOpen(true)
                }
              >
                {invoiceData ? "Sửa" : "Nhập"}
              </button>
            </div>
            {invoiceData && (
              <div className="invoice-bar-summary invoice-bar-summary--order">
                <InvoiceSummaryDetails invoice={invoiceData} />
              </div>
            )}
          </div>

          {isInvoiceModalOpen && (
            <InvoiceModal
              isOpen={isInvoiceModalOpen}
              onClose={() => setIsInvoiceModalOpen(false)}
              onSave={handleSaveInvoice}
              initialData={invoiceData}
              userEmail={user?.email || order.email || ""}
              shippingAddress={order.address || ""}
            />
          )}

          {(order.status === "cancelled" || order.cancellationReason) && (
            <div className="order-detail-card card-cancel-reason">
              <div className="cancel-reason-title">Lý do huỷ</div>
              <div className="cancel-reason-text">
                {order.cancellationReason || "Không có nhu cầu đặt hàng"}
              </div>
            </div>
          )}

          <div className="order-detail-page-footer">
            <button
              type="button"
              className="btn-back-bottom"
              onClick={() => navigate("/user/orders")}
            >
              Quay lại đơn hàng
            </button>
          </div>
        </main>
      </div>
      <div className="account-card" style={{ marginTop: "20px" }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
