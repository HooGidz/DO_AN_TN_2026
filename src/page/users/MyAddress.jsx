import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import AccountSidebar from "../../component/AccountSidebar";
import { useCart } from "../../context/CartContext";
import Cookies from "js-cookie";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function UserAddressPage() {
  const { user } = useCart();
  const userName = user?.fullname || user?.username || "";
  const userPhone = user?.phone || "";

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentAddress, setCurrentAddress] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState(null);

  const [formData, setFormData] = useState({
    recipient_name: userName,
    phone_number: userPhone,
    address_type: "Nhà riêng",
    detailed_address: "",
    ward_name: "",
    province_name: "",
    is_default: false,
  });

  const fetchAddresses = async () => {
    setLoading(true);
    try {
      const token =
        Cookies.get("userToken") ||
        localStorage.getItem("userToken") ||
        localStorage.getItem("HOOGI_user_token");
      const res = await fetch(`${API_URL}/api/user-addresses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      console.log("Response địa chỉ:", data);
      if (res.ok && data.success) {
        setAddresses(data.data || data.addresses || []);
      }
    } catch (err) {
      console.error("Error fetching addresses:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAddresses();
  }, []);

  const handleAddressFormChange = (event) => {
    const { name, value, checked, type } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleOpenAddModal = () => {
    setCurrentAddress(null);
    setFormData({
      recipient_name: userName,
      phone_number: userPhone,
      address_type: "Nhà riêng",
      detailed_address: "",
      ward_name: "",
      province_name: "",
      is_default: addresses.length === 0,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (addr) => {
    setCurrentAddress(addr);
    setFormData({
      recipient_name: addr.recipient_name || "",
      phone_number: addr.phone_number || "",
      address_type: addr.address_type || "Nhà riêng",
      detailed_address: addr.detailed_address || "",
      ward_name: addr.ward_name || "",
      province_name: addr.province_name || "",
      is_default: !!addr.is_default,
    });
    setIsModalOpen(true);
  };

  const handleOpenDeleteModal = (id) => {
    setSelectedAddressId(id);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedAddressId) return;
    try {
      const token =
        Cookies.get("userToken") ||
        localStorage.getItem("userToken") ||
        localStorage.getItem("HOOGI_user_token");
      const res = await fetch(
        `${API_URL}/api/user-addresses/${selectedAddressId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Không thể xóa địa chỉ");
      }
      setDeleteModalOpen(false);
      setSelectedAddressId(null);
      fetchAddresses();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSetDefault = async (id) => {
    try {
      const token =
        Cookies.get("userToken") ||
        localStorage.getItem("userToken") ||
        localStorage.getItem("HOOGI_user_token");
      const res = await fetch(
        `${API_URL}/api/user-addresses/${id}/set-default`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Không thể đặt làm mặc định");
      }
      fetchAddresses();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    try {
      const token =
        Cookies.get("userToken") ||
        localStorage.getItem("userToken") ||
        localStorage.getItem("HOOGI_user_token");
      const isEditing = !!currentAddress;
      const url = isEditing
        ? `${API_URL}/api/user-addresses/${currentAddress.address_id}`
        : `${API_URL}/api/user-addresses`;
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Không thể lưu địa chỉ");
      }
      setIsModalOpen(false);
      fetchAddresses();
    } catch (err) {
      alert(err.message);
    }
  };
  return (
    <div className="user-address-layout">
      <div className="user-address-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep">
          <img
            width="10"
            height="10"
            src="https://img.icons8.com/ios-filled/50/forward--v1.png"
            alt="forward"
          />
        </span>
        <span className="breadcrumb-current">Sổ địa chỉ</span>
      </div>

      <div className="user-address-container">
        <div className="user-address-sidebar-col">
          <AccountSidebar />
        </div>
        <main className="user-address-main-col">
          <div className="address-header-card">
            <h1 className="address-header-title">Sổ địa chỉ của tôi</h1>
          </div>

          {loading && <p style={{ padding: "20px" }}>Đang tải...</p>}

          {!loading && addresses.length === 0 && (
            <div
              className="address-empty-msg"
              style={{ padding: "30px", textAlign: "center", color: "#666" }}
            >
              Bạn chưa có địa chỉ nào. Vui lòng thêm địa chỉ mới.
            </div>
          )}

          <div className="address-list">
            {addresses.map((addr) => (
              <div
                key={addr.address_id}
                className={`address-card-item ${addr.is_default ? "is-default" : ""}`}
              >
                <div className="address-item-row-1">
                  <div className="address-user-info">
                    <span className="address-receiver-name">
                      {addr.recipient_name}
                    </span>
                    <span className="action-sep"> | </span>
                    <span className="address-receiver-phone">
                      {addr.phone_number}
                    </span>
                  </div>
                  <div className="address-actions">
                    <button
                      type="button"
                      className="btn-action-edit"
                      onClick={() => handleOpenEditModal(addr)}
                    >
                      Sửa
                    </button>
                    <span className="action-sep">|</span>
                    <button
                      type="button"
                      className="btn-action-delete"
                      onClick={() => handleOpenDeleteModal(addr.address_id)}
                    >
                      Xóa
                    </button>
                  </div>
                </div>

                <div className="address-detail-text">
                  {[addr.detailed_address, addr.ward_name, addr.province_name]
                    .filter(Boolean)
                    .join(", ")}
                </div>

                <div className="address-item-row-3">
                  <span className="address-type-tag">{addr.address_type}</span>
                  {addr.is_default ? (
                    <span className="address-default-badge">
                      Địa chỉ mặc định
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn-set-default"
                      onClick={() => handleSetDefault(addr.address_id)}
                    >
                      Đặt làm mặc định
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="address-footer-card">
            <span className="footer-prompt-text">
              Bạn muốn giao hàng đến một địa chỉ khác?
            </span>
            <button
              type="button"
              className="btn-add-address"
              onClick={handleOpenAddModal}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ marginRight: "6px", verticalAlign: "middle" }}
              >
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
              Thêm địa chỉ mới
            </button>
          </div>
        </main>
      </div>

      {isModalOpen && (
        <div className="address-modal-overlay">
          <div className="address-modal-content">
            <div className="address-modal-header">
              <h3>{currentAddress ? "Sửa địa chỉ" : "Thêm địa chỉ mới"}</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setIsModalOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="address-modal-body">
              <form className="address-modal-form" onSubmit={handleSaveAddress}>
                <div className="form-group-row">
                  <div className="form-group">
                    <label>Họ tên người nhận</label>
                    <input
                      name="recipient_name"
                      value={formData.recipient_name}
                      onChange={handleAddressFormChange}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Số điện thoại</label>
                    <input
                      name="phone_number"
                      value={formData.phone_number}
                      onChange={handleAddressFormChange}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Loại địa chỉ</label>
                  <div className="address-type-radios">
                    <label className="radio-label">
                      <input
                        type="radio"
                        name="address_type"
                        value="Nhà riêng"
                        checked={formData.address_type === "Nhà riêng"}
                        onChange={handleAddressFormChange}
                      />
                      <span>Nhà riêng</span>
                    </label>
                    <label className="radio-label">
                      <input
                        type="radio"
                        name="address_type"
                        value="Cơ quan"
                        checked={formData.address_type === "Cơ quan"}
                        onChange={handleAddressFormChange}
                      />
                      <span>Cơ quan</span>
                    </label>
                  </div>
                </div>

                {[
                  ["detailed_address", "Số nhà, tên đường (Địa chỉ chi tiết)"],
                  ["ward_name", "Phường / Xã"],
                  ["province_name", "Tỉnh / Thành phố"],
                ].map(([name, label]) => (
                  <div className="form-group" key={name}>
                    <label>{label}</label>
                    <input
                      name={name}
                      value={formData[name]}
                      onChange={handleAddressFormChange}
                      required
                    />
                  </div>
                ))}

                <div className="form-group checkbox-group">
                  <label className="account-checkbox-label">
                    <input
                      type="checkbox"
                      name="is_default"
                      checked={formData.is_default}
                      onChange={handleAddressFormChange}
                    />
                    <span>Đặt làm địa chỉ mặc định</span>
                  </label>
                </div>

                <div className="address-modal-actions">
                  <button
                    type="button"
                    className="btn-modal-cancel"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Hủy
                  </button>
                  <button type="submit" className="btn-modal-save">
                    Lưu địa chỉ
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {deleteModalOpen && (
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
            <h3 className="delete-modal-title">Xóa địa chỉ này?</h3>
            <p className="delete-modal-desc">
              Bạn có chắc chắn muốn xóa địa chỉ giao hàng này không? Thao tác
              này không thể hoàn tác.
            </p>
            <div className="delete-modal-actions">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => setDeleteModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleConfirmDelete}
              >
                Xóa địa chỉ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SẢN PHẨM ĐÃ XEM GẦN ĐÂY */}
      <div className="account-card" style={{ marginTop: "20px" }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
