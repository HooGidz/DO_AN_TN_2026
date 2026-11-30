import React from "react";
import { NavLink } from "react-router-dom";
import { useCart } from "../context/CartContext";

export default function AccountSidebar() {
  const { user } = useCart();
  const userName = user?.fullname || user?.username || "Khách hàng";
  const userInitials = userName.charAt(0).toUpperCase();

  const menuItems = [
    { label: "Quản lý tài khoản", path: "/user/account" },
    // { label: "HOOGI tích điểm", path: "/user/tich-diem" },
    { label: "Thông tin tài khoản", path: "/user/thong-tin" },
    { label: "Đơn hàng của tôi", path: "/user/orders" },
    // { label: "Booking của tôi", path: "/user/booking" },
    { label: "Sổ địa chỉ nhận hàng", path: "/user/address" },
    { label: "Danh sách yêu thích", path: "/user/wishlists" },
    // { label: "Mua lại", path: "/user/mua-lai" },
    { label: "Hỏi đáp", path: "/user/hoi-dap" },
  ];

  return (
    <aside className="account-sidebar">
      <div className="account-sidebar__user">
        <div className="account-sidebar__avatar">
          <span>{userInitials}</span>
        </div>
        <div className="account-sidebar__user-info">
          <p className="account-sidebar__greeting">Chào {userName}</p>
          <NavLink to="/user/thong-tin" className="account-sidebar__edit-link">
            Chỉnh sửa tài khoản
          </NavLink>
        </div>
      </div>

      <nav className="account-sidebar__nav">
        {menuItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `account-sidebar__link${isActive ? " is-active" : ""}`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
