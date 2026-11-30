import InvoiceModal from "../../component/InvoiceModal";
import InvoiceSummaryDetails from "../../component/InvoiceSummaryDetails";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import { useCart } from "../../context/CartContext";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");
const getImageUrl = (img) =>
  img && img.startsWith("http") ? img : `${API_URL}${img}`;

const emptyAddressForm = {
  recipient_name: "",
  phone_number: "",
  address_type: "Nhà riêng",
  detailed_address: "",
  ward_name: "",
  province_name: "",
  is_default: false,
};

const getAddressId = (address) => address.address_id ?? address.id;
const getAddressField = (address, primary, fallback) =>
  String(address[primary] ?? address[fallback] ?? "");

export default function CheckoutPage() {
  const { cartItems, totalCount, totalPrice, clearCart } = useCart();
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [orderNote, setOrderNote] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);

  const [isAddressFormOpen, setIsAddressFormOpen] = useState(false);
  const [addressForm, setAddressForm] = useState(emptyAddressForm);
  const [addressError, setAddressError] = useState("");
  const [addressSaving, setAddressSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState(null);
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    if (!showSuccessModal) return undefined;
    if (countdown <= 0) {
      navigate("/user/orders");
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setCountdown((current) => current - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [showSuccessModal, countdown, navigate]);

  useEffect(() => {
    const fetchAddresses = async () => {
      try {
        const token =
          Cookies.get("userToken") || localStorage.getItem("userToken");
        const res = await fetch(`${API_URL}/api/user-addresses`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const errorData = await res.json().catch(() => null);
          throw new Error(errorData?.message || "Không thể tải sổ địa chỉ");
        }
        const data = await res.json();
        if (!data.success)
          throw new Error(data.message || "Không thể tải sổ địa chỉ");
        setAddresses(data.addresses || []);
        const def =
          (data.addresses || []).find((a) => a.is_default) ||
          (data.addresses || [])[0];
        if (def) setSelectedAddress(def);
      } catch (error) {
        console.error("Error fetching user addresses:", error);
      }
    };
    fetchAddresses();
  }, []);

  const openAddressForm = () => {
    setAddressError("");
    setAddressForm(emptyAddressForm);
    setIsAddressFormOpen(true);
  };

  const handleAddressFormChange = (event) => {
    const { name, value, checked, type } = event.target;
    setAddressForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSaveAddress = async (event) => {
    event.preventDefault();
    setAddressError("");
    setAddressSaving(true);
    try {
      const token =
        Cookies.get("userToken") || localStorage.getItem("userToken");
      const res = await fetch(`${API_URL}/api/user-addresses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(addressForm),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Không thể lưu địa chỉ");
      }

      const newAddress = data.address;
      setAddresses((current) => [
        ...(newAddress.is_default
          ? current.map((address) => ({ ...address, is_default: false }))
          : current),
        newAddress,
      ]);
      setSelectedAddress(newAddress);
      setIsAddressFormOpen(false);
    } catch (error) {
      setAddressError(error.message);
    } finally {
      setAddressSaving(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddress) {
      alert("Vui lòng thêm hoặc chọn địa chỉ nhận hàng trước khi thanh toán!");
      setIsAddressModalOpen(true);
      return;
    }
    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      alert("Giỏ hàng đang trống!");
      return;
    }

    const customername = getAddressField(
      selectedAddress,
      "recipient_name",
      "fullname",
    ).trim();
    const phone = getAddressField(
      selectedAddress,
      "phone_number",
      "phone",
    ).trim();
    const address = [
      getAddressField(selectedAddress, "detailed_address", "detail_address"),
      getAddressField(selectedAddress, "ward_name", "ward"),
      getAddressField(selectedAddress, "province_name", "province"),
    ]
      .filter(Boolean)
      .join(", ")
      .trim();
    const items = cartItems.map((item) => ({
      product_id: Number(item.product_id ?? item.id),
      price: Number(item.price),
      quantity: Number(item.quantity),
    }));

    if (
      !customername ||
      !phone ||
      !address ||
      items.some(
        (item) =>
          !Number.isInteger(item.product_id) ||
          item.product_id <= 0 ||
          !Number.isFinite(item.price) ||
          item.price < 0 ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0,
      )
    ) {
      alert("Thông tin người nhận hoặc sản phẩm trong giỏ hàng chưa hợp lệ!");
      return;
    }

    setLoading(true);
    try {
      const token =
        Cookies.get("userToken") || localStorage.getItem("userToken");
      const res = await fetch(`${API_URL}/api/user-addresses/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customername,
          phone,
          address,
          paymentmethod: paymentMethod,
          items,
          invoice: invoiceData,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Không thể đặt hàng");
      }
      await clearCart();
      setCreatedOrderId(data.order_id);
      setCountdown(5);
      setShowSuccessModal(true);
    } catch (error) {
      console.error("Error placing order:", error);
      alert(error.message || "Lỗi đặt hàng!");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="checkout-page">
      <main className="checkout-container">
        <section className="checkout-left">
          <div className="checkout-card">
            <div className="checkout-card__title">Địa chỉ nhận hàng</div>
            {selectedAddress ? (
              <div className="address-display">
                <div className="address-info">
                  <div className="address-header-line">
                    <span className="address-badge">
                      {selectedAddress.address_type || "Nhà riêng"}
                    </span>
                    <span className="address-recipient">
                      {getAddressField(
                        selectedAddress,
                        "recipient_name",
                        "fullname",
                      )}{" "}
                      -{" "}
                      {getAddressField(
                        selectedAddress,
                        "phone_number",
                        "phone",
                      )}
                    </span>
                  </div>
                  <div className="address-text">
                    {[
                      getAddressField(
                        selectedAddress,
                        "detailed_address",
                        "detail_address",
                      ),
                      getAddressField(selectedAddress, "ward_name", "ward"),
                      getAddressField(
                        selectedAddress,
                        "province_name",
                        "province",
                      ),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                </div>
                <button
                  className="checkout-card__action-link"
                  onClick={() => setIsAddressModalOpen(true)}
                >
                  Thay đổi
                </button>
              </div>
            ) : (
              <div className="address-warning">
                Vui lòng thêm địa chỉ nhận hàng.
                <button
                  className="btn-add-address"
                  onClick={() => setIsAddressModalOpen(true)}
                >
                  + Thêm địa chỉ mới
                </button>
              </div>
            )}
          </div>

          <div className="checkout-card">
            <div className="checkout-card__title">Hình thức thanh toán</div>
            <div className="payment-methods-grid">
              {["cod", "zalopay", "vnpay"].map((m) => {
                const paymentImages = {
                  zalopay: {
                    src: "https://media.hcdn.vn/hsk/icon/img_20260714_092139_6a559d338be70.png",
                    alt: "zalopay",
                  },
                  vnpay: {
                    src: "https://media.hcdn.vn/hsk/icon/v4/vnpay.png",
                    alt: "vnpay",
                  },
                  cod: {
                    src: "https://media.hcdn.vn/hsk/icon/v4/cod.png",
                    alt: "cod",
                  },
                };
                const imgInfo = paymentImages[m];
                return (
                  <div
                    key={m}
                    className={`payment-method-card ${paymentMethod === m ? "selected" : ""}`}
                    onClick={() => setPaymentMethod(m)}
                  >
                    {imgInfo && (
                      <img
                        alt={imgInfo.alt}
                        width="0"
                        height="0"
                        sizes="100vw"
                        className="w-[40px] h-auto"
                        src={imgInfo.src}
                        loading="eager"
                      />
                    )}
                    <span className="payment-method-label">
                      {m.toUpperCase()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="checkout-card">
            <div className="checkout-card__title">
              Phiếu mua hàng / Mã giảm giá
            </div>
            <div className="voucher-box">
              <input
                type="text"
                aria-label="Mã giảm giá"
                placeholder="Nhập mã giảm giá"
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
              />
              <button type="button" className="voucher-btn">
                Áp dụng
              </button>
            </div>
          </div>

          <div className="checkout-card package-info-card product-list-card">
            <div className="checkout-card__title">Thông tin kiện hàng</div>
            {cartItems.map((item) => (
              <div key={item.id} className="checkout-item-row">
                <img
                  src={getImageUrl(item.image)}
                  alt={item.name}
                  className="checkout-item-img"
                />
                <div className="checkout-item-details">
                  <div className="checkout-item-brand">
                    {item.brand || "HOOGI"}
                  </div>
                  <div className="checkout-item-name">{item.name}</div>
                  <div className="checkout-item-qty">
                    <span className="item-qty-badge">x{item.quantity}</span>
                  </div>
                </div>
                <div className="checkout-item-price">
                  {Number(item.price).toLocaleString()}{" "}
                  <span className="currency-symbol">đ</span>
                </div>
              </div>
            ))}
          </div>

          <div className="checkout-card checkout-action-card">
            <div className="checkout-action-row">
              <div className="checkout-note-column">
                <textarea
                  className="order-note-textarea"
                  placeholder="Ghi chú"
                  aria-label="Ghi chú đơn hàng"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                ></textarea>
              </div>
              <div className="checkout-action-column">
                <div className="checkout-total-label">
                  <span>Tổng tiền ({totalCount})</span>
                  <strong>{totalPrice.toLocaleString()} đ</strong>
                </div>
                <button
                  type="button"
                  className="btn-place-order"
                  onClick={handlePlaceOrder}
                  disabled={loading}
                >
                  {loading ? "Đang đặt hàng..." : "Đặt hàng"}
                </button>
              </div>
            </div>
            <p className="checkout-consent">
              Nhấn "Đặt hàng" đồng nghĩa việc bạn đồng ý tuân theo{" "}
              <a href="/chinh-sach-xu-ly-du-lieu-ca-nhan">
                Chính sách xử lý dữ liệu cá nhân
              </a>{" "}
              & <a href="/dieu-khoan-su-dung">Điều khoản HOOGI</a>
            </p>
            <div className="safety-warning">
              <span className="warning-icon" aria-hidden="true">
                ⚠
              </span>
              <span className="warning-text">
                Cảnh báo lừa đảo: Hasaki chỉ nhận chuyển khoản qua tài khoản
                công ty.
              </span>
            </div>
          </div>
        </section>

        <aside className="sticky-summary">
          <div className="checkout-card">
            <button
              className="btn-place-order"
              onClick={handlePlaceOrder}
              disabled={loading}
            >
              {loading ? "Đang đặt hàng..." : "Đặt hàng"}
            </button>
            <div
              className={`invoice-bar-summary${invoiceData ? " invoice-bar-summary--filled" : ""}`}
            >
              <div className="invoice-bar-summary-content">
                <span className="invoice-bar-summary-title">
                  Thông tin xuất hóa đơn
                </span>
                {invoiceData && <InvoiceSummaryDetails invoice={invoiceData} />}
              </div>
              <button
                type="button"
                className="btn-link-input"
                onClick={() => setIsInvoiceModalOpen(true)}
              >
                {invoiceData ? "Sửa" : "Nhập"}
              </button>
            </div>
            <div className="checkout-card-header">
              <span>Đơn hàng</span>
              <button
                type="button"
                className="checkout-card__action-link"
                onClick={() => navigate("/cart")}
              >
                Thay đổi
              </button>
            </div>
            <div className="summary-row">
              <span>Tạm tính ({totalCount} sản phẩm)</span>
              <span>{totalPrice.toLocaleString()} đ</span>
            </div>
            <div className="summary-row">
              <span>Phí vận chuyển</span>
              <span>0 đ</span>
            </div>
            <div className="summary-row">
              <span>Giảm giá voucher</span>
              <span>-0 đ</span>
            </div>
            <div className="summary-row total">
              <span>Thành tiền (Đã VAT)</span>
              <span className="summary-total-price">
                {totalPrice.toLocaleString()} đ
              </span>
            </div>
            <div className="summary-tax-note">
              Đã bao gồm VAT, phí đóng gói, phí vận chuyển và các chi phí khác
              vui lòng xem{" "}
              <a href="/chinh-sach-van-chuyen">Chính sách vận chuyển</a>
            </div>
          </div>
        </aside>
      </main>
      {isAddressModalOpen && (
        <div className="checkout-modal-overlay">
          <div className="checkout-modal">
            <div className="checkout-modal-header">
              <span>Sổ địa chỉ</span>
              <button
                className="checkout-modal-close"
                onClick={() => setIsAddressModalOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="checkout-modal-body">
              {!isAddressFormOpen && addresses.length > 0 ? (
                addresses.map((addr) => (
                  <div
                    key={getAddressId(addr)}
                    className={`address-select-item ${
                      getAddressId(selectedAddress) === getAddressId(addr)
                        ? "selected"
                        : ""
                    }`}
                    onClick={() => {
                      setSelectedAddress(addr);
                      setIsAddressModalOpen(false);
                    }}
                  >
                    <div>
                      <strong>
                        {getAddressField(addr, "recipient_name", "fullname")}
                      </strong>{" "}
                      - {getAddressField(addr, "phone_number", "phone")} <br />
                      {[
                        getAddressField(
                          addr,
                          "detailed_address",
                          "detail_address",
                        ),
                        getAddressField(addr, "ward_name", "ward"),
                        getAddressField(addr, "province_name", "province"),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </div>
                  </div>
                ))
              ) : (
                <form className="address-form" onSubmit={handleSaveAddress}>
                  <div className="form-group">
                    <label htmlFor="recipient_name">Họ tên</label>
                    <input
                      id="recipient_name"
                      name="recipient_name"
                      value={addressForm.recipient_name}
                      onChange={handleAddressFormChange}
                      required
                      placeholder="Họ và tên"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="phone_number">Số điện thoại</label>
                    <input
                      id="phone_number"
                      name="phone_number"
                      value={addressForm.phone_number}
                      onChange={handleAddressFormChange}
                      required
                      placeholder="Số điện thoại"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="address_type">Loại địa chỉ</label>
                    <select
                      id="address_type"
                      name="address_type"
                      value={addressForm.address_type}
                      onChange={handleAddressFormChange}
                    >
                      <option value="Nhà riêng">Nhà riêng</option>
                      <option value="Cơ quan">Cơ quan</option>
                    </select>
                  </div>
                  {[
                    ["detailed_address", "Số nhà, tên đường"],
                    ["ward_name", "Phường/Xã"],
                    ["province_name", "Tỉnh/Thành phố"],
                  ].map(([name, label]) => (
                    <div className="form-group" key={name}>
                      <label htmlFor={name}>{label}</label>
                      <input
                        id={name}
                        name={name}
                        value={addressForm[name]}
                        onChange={handleAddressFormChange}
                        required
                        placeholder={label}
                      />
                    </div>
                  ))}
                  <label className="address-default-option">
                    <input
                      type="checkbox"
                      name="is_default"
                      checked={addressForm.is_default}
                      onChange={handleAddressFormChange}
                    />
                    Đặt làm địa chỉ mặc định
                  </label>
                  {addressError && (
                    <p className="address-form-error">{addressError}</p>
                  )}
                  <div className="modal-actions">
                    <button
                      type="button"
                      className="btn-secondary-1"
                      onClick={() => setIsAddressFormOpen(false)}
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      className="btn-primary-1"
                      disabled={addressSaving}
                    >
                      {addressSaving ? "Đang lưu..." : "Lưu địa chỉ"}
                    </button>
                  </div>
                </form>
              )}
              {!isAddressFormOpen && (
                <button
                  type="button"
                  className="btn-add-address"
                  style={{ width: "100%", marginTop: "10px" }}
                  onClick={openAddressForm}
                >
                  + Thêm địa chỉ mới
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {showSuccessModal && (
        <div
          className="order-success-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-success-title"
        >
          <div className="order-success-modal">
            <div className="success-icon-circle" aria-hidden="true">
              ✓
            </div>
            <h2 id="order-success-title">Đặt hàng thành công!</h2>
            <p>
              Cảm ơn bạn đã mua hàng tại HOOGI. Mã đơn hàng của bạn là:{" "}
              <strong>#{createdOrderId}</strong>
            </p>
            <p>Đơn hàng của bạn đang được hệ thống xác nhận.</p>
            <p className="order-success-countdown">
              Tự động chuyển về Đơn hàng của tôi sau {countdown} giây...
            </p>
            <div
              className="order-success-actions"
              style={{ display: "flex", gap: "12px", marginTop: "16px" }}
            >
              <button
                type="button"
                className="btn-go-home"
                style={{ flex: 1, margin: 0, backgroundColor: "#6b7280" }}
                onClick={() => navigate("/")}
              >
                Về Trang Chủ
              </button>
              <button
                type="button"
                className="btn-go-home"
                style={{ flex: 1, margin: 0 }}
                onClick={() => navigate("/user/orders")}
              >
                Đơn hàng
              </button>
            </div>
          </div>
        </div>
      )}
      {isInvoiceModalOpen && (
        <InvoiceModal
          isOpen={isInvoiceModalOpen}
          onClose={() => setIsInvoiceModalOpen(false)}
          onSave={(data) => setInvoiceData(data)}
          initialData={invoiceData}
          userEmail="hoangdinhgiap04@gmail.com"
          shippingAddress={
            selectedAddress
              ? [
                  getAddressField(
                    selectedAddress,
                    "detailed_address",
                    "detail_address",
                  ),
                  getAddressField(selectedAddress, "ward_name", "ward"),
                  getAddressField(selectedAddress, "province_name", "province"),
                ]
                  .filter(Boolean)
                  .join(", ")
              : ""
          }
        />
      )}
    </div>
  );
}
