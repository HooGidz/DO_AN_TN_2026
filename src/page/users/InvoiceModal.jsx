import { useState, useEffect } from "react";
import { createPortal } from "react-dom";

export default function InvoiceModal({ isOpen, onClose, onSave, initialData, userEmail, shippingAddress }) {
  const [invoiceType, setInvoiceType] = useState(initialData?.type || "company");
  const [formData, setFormData] = useState({
    tax_code: "",
    company_name: "",
    company_address: "",
    personal_name: "",
    cccd: "",
    phone: "",
    personal_address: "",
    use_shipping_address: false,
    email: userEmail || "",
    ...initialData,
  });

  useEffect(() => {
    if (initialData) {
      setInvoiceType(initialData.type || "company");
      setFormData((prev) => ({
        ...prev,
        ...initialData,
        email: initialData.email || userEmail || "",
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        email: userEmail || "",
      }));
    }
  }, [initialData, userEmail, isOpen]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => {
      const next = {
        ...prev,
        [name]: type === "checkbox" ? checked : value,
      };
      if (name === "use_shipping_address" && checked && shippingAddress) {
        next.personal_address = shippingAddress;
      }
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      type: invoiceType,
      ...formData,
    });
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="checkout-modal-overlay">
      <div className="checkout-modal invoice-modal">
        <div className="checkout-modal-header">
          <span>Thông tin xuất hóa đơn</span>
          <button className="checkout-modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="checkout-modal-body">
          <div className="invoice-type-selector">
            <label className={`invoice-radio-label ${invoiceType === "company" ? "active" : ""}`}>
              <input
                type="radio"
                name="invoiceType"
                checked={invoiceType === "company"}
                onChange={() => setInvoiceType("company")}
              />
              Công ty
            </label>
            <label className={`invoice-radio-label ${invoiceType === "personal" ? "active" : ""}`}>
              <input
                type="radio"
                name="invoiceType"
                checked={invoiceType === "personal"}
                onChange={() => setInvoiceType("personal")}
              />
              Cá nhân
            </label>
          </div>

          <form className="address-form" onSubmit={handleSubmit}>
            {invoiceType === "company" ? (
              <>
                <div className="form-group">
                  <input
                    type="text"
                    name="tax_code"
                    value={formData.tax_code}
                    onChange={handleChange}
                    placeholder="Mã số thuế"
                    required
                  />
                </div>
                <div className="form-group">
                  <input
                    type="text"
                    name="company_name"
                    value={formData.company_name}
                    onChange={handleChange}
                    placeholder="Tên công ty"
                    required
                  />
                </div>
                <div className="form-group">
                  <textarea
                    name="company_address"
                    value={formData.company_address}
                    onChange={handleChange}
                    placeholder="Nhập địa chỉ (bao gồm Phường/ Xã, Tỉnh/Thành phố nếu có)"
                    rows={3}
                    required
                  />
                </div>
                <div className="form-group">
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="Email nhận hóa đơn"
                    required
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <input
                    type="text"
                    name="tax_code"
                    value={formData.tax_code}
                    onChange={handleChange}
                    placeholder="Mã số thuế (Tùy chọn)"
                  />
                </div>
                <div className="form-group">
                  <input
                    type="text"
                    name="personal_name"
                    value={formData.personal_name}
                    onChange={handleChange}
                    placeholder="Họ và tên cá nhân"
                    required
                  />
                </div>
                <div className="form-group">
                  <input
                    type="text"
                    name="cccd"
                    value={formData.cccd}
                    onChange={handleChange}
                    placeholder="Số CCCD"
                  />
                </div>
                <div className="form-group">
                  <input
                    type="text"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="Số điện thoại"
                    required
                  />
                </div>
                <div className="form-group">
                  <textarea
                    name="personal_address"
                    value={formData.personal_address}
                    onChange={handleChange}
                    placeholder="Nhập địa chỉ (bao gồm Phường/ Xã, Tỉnh/Thành phố nếu có)"
                    rows={3}
                    required
                  />
                </div>
                <div className="invoice-toggle-row">
                  <span>Sử dụng địa chỉ giao hàng</span>
                  <label className="invoice-switch">
                    <input
                      type="checkbox"
                      name="use_shipping_address"
                      checked={formData.use_shipping_address}
                      onChange={handleChange}
                    />
                    <span className="invoice-slider"></span>
                  </label>
                </div>
                <div className="form-group">
                  <input type="email" name="email" value={formData.email} onChange={handleChange} placeholder="Email nhận hóa đơn" required />
                </div>
              </>
            )}
            
            <div className="invoice-warning-box">
              <div className="invoice-warning-title">* Lưu ý:</div>
              <ul>
                <li>- Quý khách có nhu cầu xuất hóa đơn, vui lòng nhập thông tin trong vòng 30 phút sau khi giao hàng thành công và trước 22h30 cùng ngày.</li>
                <li>- Để trống mã số thuế đối với Cá nhân không có mã số thuế</li>
                <li>- Không xuất hóa đơn cho các đơn hàng mua Phiếu mua hàng Hasaki</li>
              </ul>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-secondary-1" onClick={onClose}>Hủy</button>
              <button type="submit" className="btn-primary-1">Hoàn tất</button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
}