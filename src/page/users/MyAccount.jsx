import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AccountSidebar from "../../component/AccountSidebar";
import { useCart } from "../../context/CartContext";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

export default function AccountManagementPage() {
  const { user } = useCart();
  const navigate = useNavigate();

  const [promoSubscribed, setPromoSubscribed] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const userName = user?.fullname || user?.username || "Đình Giáp Hoàng";
  const userEmail = user?.email || "hoangdinhgiap04@gmail.com";
  const userPhone = user?.phone || "037xxxx054";

  const handleSavePromo = (e) => {
    e.preventDefault();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  return (
    <div className="account-mgmt-layout">
      <div className="account-mgmt-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep">
          <img width="10" height="10" src="https://img.icons8.com/ios-filled/50/forward--v1.png" alt="forward" />
        </span>
        <span className="breadcrumb-current">Quản lý tài khoản</span>
      </div>

      <div className="account-mgmt-container">
        <div className="account-mgmt-sidebar-col">
          <AccountSidebar />
        </div>

        <main className="account-mgmt-main-col">
          {saveSuccess && (
            <div className="account-mgmt-alert">
              Lưu thay đổi thành công!
            </div>
          )}

          {/* CARD 1: THÔNG TIN TÀI KHOẢN VÀ ĐĂNG KÝ KHUYẾN MÃI */}
          <div className="account-card">
            <h2 className="account-card-title">Thông tin tài khoản</h2>
            
            <div className="account-grid-2">
              {/* Cột trái: Thông tin cá nhân */}
              <div className="account-info-box">
                <div className="account-info-row-1">
                  <span className="account-user-name">{userName}</span>
                  <Link to="/user/thong-tin" className="account-edit-link">
                    Chỉnh sửa
                  </Link>
                </div>
                <div className="account-user-email">{userEmail}</div>
              </div>

              {/* Cột phải: Đăng ký nhận tin khuyến mãi */}
              <div className="account-promo-box">
                <div className="account-promo-content">
                  <div className="account-promo-title">Tùy chọn đăng ký, cập nhật thông tin khuyến mãi</div>
                  <label className="account-checkbox-label">
                    <input
                      type="checkbox"
                      checked={promoSubscribed}
                      onChange={(e) => setPromoSubscribed(e.target.checked)}
                    />
                    <span>Đăng ký</span>
                  </label>
                </div>
                <button
                  type="button"
                  className="account-save-btn"
                  onClick={handleSavePromo}
                >
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </div>

          {/* CARD 2: SỔ ĐỊA CHỈ (ADDRESS BOOK PREVIEW) */}
          <div className="account-card">
            <div className="account-card-header">
              <h2 className="account-card-title mb-0">Sổ địa chỉ</h2>
              <Link to="/user/address" className="account-link-blue">
                Quản lý sổ địa chỉ
              </Link>
            </div>

            <div
              className="default-address-box"
              onClick={() => navigate("/user/address")}
              role="button"
              tabIndex={0}
            >
              <div className="default-address-badge" title="Địa chỉ mặc định">
                <img
                  src="https://img.icons8.com/color/48/checked--v1.png"
                  alt="Checked"
                  width="14"
                  height="14"
                />
              </div>
              <div className="default-address-name">
                {userName} - {userPhone.length > 7 ? userPhone.replace(/(\d{3})\d{4}(\d{3})/, "$1****$2") : "***054"}
              </div>
              <div className="default-address-text">
                30 Đường Phạm Ngọc Thạch, Phường Trường Vinh, Tỉnh Nghệ An
              </div>
            </div>
          </div>
        </main>
      </div>
      {/* SẢN PHẨM ĐÃ XEM GẦN ĐÂY */}
      <div className="account-card" style={{ marginTop: '20px' }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
