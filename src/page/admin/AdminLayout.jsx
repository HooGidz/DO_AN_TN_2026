import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

export default function AdminLayout() {
  const location = useLocation();
  // State quản lý đóng/mở sidebar trên mobile
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // State quản lý đóng/mở submenu "Quản lý sản phẩm"
  const [isProductMenuOpen, setIsProductMenuOpen] = useState(false);

  const toggleMenu = (e) => {
    e.preventDefault();
    setIsMenuOpen(!isMenuOpen);
  };

  const toggleProductMenu = (e) => {
    e.preventDefault();
    setIsProductMenuOpen(!isProductMenuOpen);
  };

  // Kiểm tra xem trang hiện tại có thuộc mục Quản lý sản phẩm không
  const isProductActive = location.pathname.startsWith('/admin/product') || 
                          location.pathname.startsWith('/admin/import') || 
                          location.pathname.startsWith('/admin/export') || 
                          location.pathname.startsWith('/admin/provider');

  return (
    <div className={`layout-wrapper layout-content-navbar ${isMenuOpen ? 'layout-menu-expanded' : ''}`}>
      <div className="layout-container">
        
        {/* Sidebar Menu */}
        <aside id="layout-menu" className="layout-menu menu-vertical menu bg-menu-theme">
          <div className="app-brand demo">
            <Link to="/admin" className="app-brand-link">
              <span className="app-brand-text demo menu-text fw-bolder ms-2">Sneat</span>
            </Link>

            <a href="#!" onClick={toggleMenu} className="layout-menu-toggle menu-link text-large ms-auto d-block d-xl-none">
              <i className="bx bx-chevron-left bx-sm align-middle"></i>
            </a>
          </div>

          <div className="menu-inner-shadow"></div>

          <ul className="menu-inner py-1">
            {/* Dashboard */}
            <li className={`menu-item ${location.pathname === '/admin' ? 'active' : ''}`}>
              <Link to="/admin" className="menu-link">
                <i className="menu-icon tf-icons bx bx-home-circle"></i>
                <div>Dashboard</div>
              </Link>
            </li>

            {/* Quản lý Banner */}
            <li className={`menu-item ${location.pathname.startsWith('/admin/banner') ? 'active' : ''}`}>
              <Link to="/admin/banner" className="menu-link">
                <i className="menu-icon tf-icons bx bx-crown"></i>
                <div>Quản lý banner</div>
              </Link>
            </li>

            {/* Quản lý Menu */}
            <li className={`menu-item ${location.pathname.startsWith('/admin/menu') ? 'active' : ''}`}>
              <Link to="/admin/menu" className="menu-link">
                <i className="menu-icon tf-icons bx bx-list-ul"></i>
                <div>Quản lý thanh menu</div>
              </Link>
            </li>

            {/* Quản lý Sản phẩm */}
            <li className={`menu-item ${isProductActive || isProductMenuOpen ? 'active open' : ''}`}>
              <a href="#!" onClick={toggleProductMenu} className="menu-link menu-toggle">
                <i className="menu-icon tf-icons bx bx-box"></i>
                <div>Quản lý sản phẩm</div>
              </a>

              <ul className="menu-sub">
                <li className={`menu-item ${location.pathname === '/admin/product-category' ? 'active' : ''}`}>
                  <Link to="/admin/product-category" className="menu-link">
                    <div>Danh mục sản phẩm</div>
                  </Link>
                </li>
                <li className={`menu-item ${location.pathname === '/admin/product' ? 'active' : ''}`}>
                  <Link to="/admin/product" className="menu-link">
                    <div>Sản phẩm</div>
                  </Link>
                </li>
                <li className={`menu-item ${location.pathname === '/admin/import' ? 'active' : ''}`}>
                  <Link to="/admin/import" className="menu-link">
                    <div>Phiếu nhập hàng</div>
                  </Link>
                </li>
                <li className={`menu-item ${location.pathname === '/admin/export' ? 'active' : ''}`}>
                  <Link to="/admin/export" className="menu-link">
                    <div>Phiếu xuất hàng</div>
                  </Link>
                </li>
                <li className={`menu-item ${location.pathname === '/admin/provider' ? 'active' : ''}`}>
                  <Link to="/admin/provider" className="menu-link">
                    <div>Nhà cung cấp</div>
                  </Link>
                </li>
                <li className={`menu-item ${location.pathname === '/admin/product-review' ? 'active' : ''}`}>
                  <Link to="/admin/product-review" className="menu-link">
                    <div>Đánh giá người dùng</div>
                  </Link>
                </li>
              </ul>
            </li>
            {/* Quản lý Đơn hàng */}
            <li className={`menu-item ${location.pathname.startsWith('/admin/order') ? 'active open' : ''}`}>
              <a href="#!" onClick={(e) => { e.preventDefault(); e.currentTarget.parentElement.classList.toggle('open'); }} className="menu-link menu-toggle">
                <i className="menu-icon tf-icons bx bx-shopping-bag"></i>
                <div>Quản lý đơn hàng</div>
              </a>

              <ul className="menu-sub">
                <li className={`menu-item ${location.pathname === '/admin/order' ? 'active' : ''}`}>
                  <Link to="/admin/order" className="menu-link">
                    <div>Đơn hàng</div>
                  </Link>
                </li>
              </ul>
            </li>
            {/* Quản lý Người dùng */}
            <li className={`menu-item ${location.pathname.startsWith('/admin/users') ? 'active' : ''}`}>
              <Link to="/admin/users" className="menu-link">
                <i className="menu-icon tf-icons bx bx-user"></i>
                <div>Quản lý Người Dùng</div>
              </Link>
            </li>
          </ul>
        </aside>

        {/* Layout container */}
        <div className="layout-page">
          {/* Navbar */}
          <nav className="layout-navbar container-xxl navbar navbar-expand-xl navbar-detached align-items-center bg-navbar-theme" id="layout-navbar">
            <div className="layout-menu-toggle navbar-nav align-items-xl-center me-3 me-xl-0 d-xl-none">
              <a className="nav-item nav-link px-0 me-xl-4" href="#!" onClick={toggleMenu}>
                <i className="bx bx-menu bx-sm"></i>
              </a>
            </div>

            <div className="navbar-nav-right d-flex align-items-center" id="navbar-collapse">
              <div className="navbar-nav align-items-center">
                <div className="nav-item d-flex align-items-center">
                  <i className="bx bx-search fs-4 lh-0"></i>
                  <input
                    type="text"
                    className="form-control border-0 shadow-none"
                    placeholder="Search..."
                    aria-label="Search..."
                  />
                </div>
              </div>

              <ul className="navbar-nav flex-row align-items-center ms-auto">
                <li className="nav-item navbar-dropdown dropdown-user dropdown">
                  <a className="nav-link dropdown-toggle hide-arrow" href="#!" data-bs-toggle="dropdown">
                    <div className="avatar avatar-online">
                      <img src="/admin/assets/img/avatars/1.png" alt="Avatar" className="w-px-40 h-auto rounded-circle" />
                    </div>
                  </a>
                  <ul className="dropdown-menu dropdown-menu-end">
                    <li>
                      <a className="dropdown-item" href="#!">
                        <div className="d-flex">
                          <div className="shrink me-3">
                            <div className="avatar avatar-online">
                              <img src="/admin/assets/img/avatars/1.png" alt="Avatar" className="w-px-40 h-auto rounded-circle" />
                            </div>
                          </div>
                          <div className="grow">
                            <span className="fw-semibold d-block">John Doe</span>
                            <small className="text-muted">Admin</small>
                          </div>
                        </div>
                      </a>
                    </li>
                    <li><div className="dropdown-divider"></div></li>
                    <li>
                      <a className="dropdown-item" href="#!">
                        <i className="bx bx-power-off me-2"></i>
                        <span className="align-middle">Log Out</span>
                      </a>
                    </li>
                  </ul>
                </li>
              </ul>
            </div>
          </nav>

          {/* Content Wrapper */}
          <div className="content-wrapper">
            <div className="container-fluid grow container-p-y">
              <Outlet />
            </div>
          </div>
        </div>
      </div>

      {/* Overlay */}
      <div className="layout-overlay layout-menu-toggle" onClick={toggleMenu}></div>
    </div>
  );
}