import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { authFetch, clearAdminToken } from "./apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isProductActive =
    location.pathname.startsWith("/admin/product") ||
    location.pathname.startsWith("/admin/import") ||
    location.pathname.startsWith("/admin/export") ||
    location.pathname.startsWith("/admin/provider") ||
    location.pathname.startsWith("/admin/product-category") ||
    location.pathname.startsWith("/admin/product-review") ||
    location.pathname.startsWith("/admin/product-qa") ||
    location.pathname.startsWith("/admin/brand");
  const isClinicActive =
    location.pathname.startsWith("/admin/clinic") ||
    location.pathname.startsWith("/admin/clinic-category") ||
    location.pathname.startsWith("/admin/clinic-review");
  const isOrderActive = location.pathname.startsWith("/admin/order");
  const isBlogActive =
    location.pathname.startsWith("/admin/blog") ||
    location.pathname.startsWith("/admin/create-blog") ||
    location.pathname.startsWith("/admin/edit-blog");
  const isAccountActive =
    location.pathname.startsWith("/admin/users") ||
    location.pathname.startsWith("/admin/role");
  // State quản lý đóng/mở sidebar trên mobile
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // State quản lý đóng/mở submenu "Quản lý sản phẩm"
  const [isClinicMenuOpen, setIsClinicMenuOpen] = useState(isClinicActive);
  const [isProductMenuOpen, setIsProductMenuOpen] = useState(isProductActive);
  const [isOrderMenuOpen, setIsOrderMenuOpen] = useState(isOrderActive);
  const [isBlogMenuOpen, setIsBlogMenuOpen] = useState(isBlogActive);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(isAccountActive);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [currentAdmin, setCurrentAdmin] = useState(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    let active = true;
    authFetch(`${API_URL}/api/auth/me`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Không thể tải thông tin tài khoản");
        return response.json();
      })
      .then((result) => {
        if (active) setCurrentAdmin(result.user || null);
      })
      .catch(() => {
        if (active) setCurrentAdmin(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isUserMenuOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (!userMenuRef.current?.contains(event.target))
        setIsUserMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsUserMenuOpen(false);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isUserMenuOpen]);

  const toggleMenu = (e) => {
    e.preventDefault();
    setIsMenuOpen(!isMenuOpen);
  };

  const toggleProductMenu = (e) => {
    e.preventDefault();
    setIsProductMenuOpen((open) => !open);
  };

  const toggleOrderMenu = (e) => {
    e.preventDefault();
    setIsOrderMenuOpen((open) => !open);
  };

  const toggleBlogMenu = (e) => {
    e.preventDefault();
    setIsBlogMenuOpen((open) => !open);
  };
  const toggleClinicMenu = (e) => {
    e.preventDefault();
    setIsClinicMenuOpen((open) => !open);
  };

  const toggleAccountMenu = (e) => {
    e.preventDefault();
    setIsAccountMenuOpen((open) => !open);
  };

  const handleLogout = (event) => {
    event.preventDefault();
    clearAdminToken();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div
      className={`layout-wrapper layout-content-navbar ${isMenuOpen ? "layout-menu-expanded" : ""}`}
    >
      <div className="layout-container">
        {/* Sidebar Menu */}
        <aside
          id="layout-menu"
          className="layout-menu menu-vertical menu bg-menu-theme"
        >
          <div className="app-brand demo">
            <span className="app-brand-logo demo">
              <svg
                width="25"
                viewBox="0 0 25 42"
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                xmlnsXlink="http://www.w3.org/1999/xlink"
              >
                <defs>
                  <path
                    d="M13.7918663,0.358365126 L3.39788168,7.44174259 C0.566865006,9.69408886 -0.379795268,12.4788597 0.557900856,15.7960551 C0.68998853,16.2305145 1.09562888,17.7872135 3.12357076,19.2293357 C3.8146334,19.7207684 5.32369333,20.3834223 7.65075054,21.2172976 L7.59773219,21.2525164 L2.63468769,24.5493413 C0.445452254,26.3002124 0.0884951797,28.5083815 1.56381646,31.1738486 C2.83770406,32.8170431 5.20850219,33.2640127 7.09180128,32.5391577 C8.347334,32.0559211 11.4559176,30.0011079 16.4175519,26.3747182 C18.0338572,24.4997857 18.6973423,22.4544883 18.4080071,20.2388261 C17.963753,17.5346866 16.1776345,15.5799961 13.0496516,14.3747546 L10.9194936,13.4715819 L18.6192054,7.984237 L13.7918663,0.358365126 Z"
                    id="path-1"
                  ></path>
                  <path
                    d="M5.47320593,6.00457225 C4.05321814,8.216144 4.36334763,10.0722806 6.40359441,11.5729822 C8.61520715,12.571656 10.0999176,13.2171421 10.8577257,13.5094407 L15.5088241,14.433041 L18.6192054,7.984237 C15.5364148,3.11535317 13.9273018,0.573395879 13.7918663,0.358365126 C13.5790555,0.511491653 10.8061687,2.3935607 5.47320593,6.00457225 Z"
                    id="path-3"
                  ></path>
                  <path
                    d="M7.50063644,21.2294429 L12.3234468,23.3159332 C14.1688022,24.7579751 14.397098,26.4880487 13.008334,28.506154 C11.6195701,30.5242593 10.3099883,31.790241 9.07958868,32.3040991 C5.78142938,33.4346997 4.13234973,34 4.13234973,34 C4.13234973,34 2.75489982,33.0538207 2.37032616e-14,31.1614621 C-0.55822714,27.8186216 -0.55822714,26.0572515 -4.05231404e-15,25.8773518 C0.83734071,25.6075023 2.77988457,22.8248993 3.3049379,22.52991 C3.65497346,22.3332504 5.05353963,21.8997614 7.50063644,21.2294429 Z"
                    id="path-4"
                  ></path>
                  <path
                    d="M20.6,7.13333333 L25.6,13.8 C26.2627417,14.6836556 26.0836556,15.9372583 25.2,16.6 C24.8538077,16.8596443 24.4327404,17 24,17 L14,17 C12.8954305,17 12,16.1045695 12,15 C12,14.5672596 12.1403557,14.1461923 12.4,13.8 L17.4,7.13333333 C18.0627417,6.24967773 19.3163444,6.07059163 20.2,6.73333333 C20.3516113,6.84704183 20.4862915,6.981722 20.6,7.13333333 Z"
                    id="path-5"
                  ></path>
                </defs>
                <g
                  id="g-app-brand"
                  stroke="none"
                  strokeWidth="1"
                  fill="none"
                  fillRule="evenodd"
                >
                  <g
                    id="Brand-Logo"
                    transform="translate(-27.000000, -15.000000)"
                  >
                    <g id="Icon" transform="translate(27.000000, 15.000000)">
                      <g id="Mask" transform="translate(0.000000, 8.000000)">
                        <mask id="mask-2" fill="white">
                          <use href="#path-1"></use>
                        </mask>
                        <use fill="#696cff" href="#path-1"></use>
                        <g id="Path-3" mask="url(#mask-2)">
                          <use fill="#696cff" href="#path-3"></use>
                          <use
                            fillOpacity="0.2"
                            fill="#FFFFFF"
                            href="#path-3"
                          ></use>
                        </g>
                        <g id="Path-4" mask="url(#mask-2)">
                          <use fill="#696cff" href="#path-4"></use>
                          <use
                            fillOpacity="0.2"
                            fill="#FFFFFF"
                            href="#path-4"
                          ></use>
                        </g>
                      </g>
                      <g
                        id="Triangle"
                        transform="translate(19.000000, 11.000000) rotate(-300.000000) translate(-19.000000, -11.000000) "
                      >
                        <use fill="#696cff" href="#path-5"></use>
                        <use
                          fillOpacity="0.2"
                          fill="#FFFFFF"
                          href="#path-5"
                        ></use>
                      </g>
                    </g>
                  </g>
                </g>
              </svg>
            </span>
            <Link to="/admin" className="app-brand-link">
              <span className="app-brand-text demo menu-text fw-bolder ms-2">
                Sneat
              </span>
            </Link>

            <a
              href="#!"
              onClick={toggleMenu}
              className="layout-menu-toggle menu-link text-large ms-auto d-block d-xl-none"
            >
              <i className="bx bx-chevron-left bx-sm align-middle"></i>
            </a>
          </div>

          <div className="menu-inner-shadow"></div>

          <ul className="menu-inner py-1">
            {/* Dashboard */}
            <li
              className={`menu-item ${location.pathname === "/admin" ? "active" : ""}`}
            >
              <Link to="/admin" className="menu-link">
                <i className="menu-icon tf-icons bx bx-home-circle"></i>
                <div>Dashboard</div>
              </Link>
            </li>
            {/* Quản lý Đơn hàng */}
            <li
              className={`menu-item admin-menu-group ${isOrderActive ? "active " : ""}${isOrderMenuOpen ? "open" : ""}`}
            >
              <Link to="/admin/order" className="menu-link">
                <i className="menu-icon tf-icons bx bx-cart"></i>
                <div>Quản lý đơn hàng</div>
              </Link>
            </li>
            {/* Quản lý Sản phẩm */}
            <li
              className={`menu-item admin-menu-group ${isProductActive ? "active " : ""}${isProductMenuOpen ? "open" : ""}`}
            >
              <a
                href="#!"
                onClick={toggleProductMenu}
                className="menu-link menu-toggle"
                aria-expanded={isProductMenuOpen}
                aria-controls="admin-product-submenu"
              >
                <i className="menu-icon tf-icons bx bx-box"></i>
                <div>Quản lý sản phẩm</div>
              </a>

              <ul id="admin-product-submenu" className="menu-sub">
                <li
                  className={`menu-item ${location.pathname === "/admin/product-category" ? "active" : ""}`}
                >
                  <Link to="/admin/product-category" className="menu-link">
                    <div>Danh mục sản phẩm</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/product" ? "active" : ""}`}
                >
                  <Link to="/admin/product" className="menu-link">
                    <div>Sản phẩm</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/brand" ? "active" : ""}`}
                >
                  <Link to="/admin/brand" className="menu-link">
                    <div>Thương hiệu</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/provider" ? "active" : ""}`}
                >
                  <Link to="/admin/provider" className="menu-link">
                    <div>Nhà cung cấp</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/product-review" ? "active" : ""}`}
                >
                  <Link to="/admin/product-review" className="menu-link">
                    <div>Đánh giá người dùng</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/product-qa" ? "active" : ""}`}
                >
                  <Link to="/admin/product-qa" className="menu-link">
                    <div>Hỏi đáp</div>
                  </Link>
                </li>
              </ul>
            </li>
            {/* Quản lý bảng giá phòng khám */}
            <li
              className={`menu-item admin-menu-group ${isClinicActive ? "active " : ""}${isClinicMenuOpen ? "open" : ""}`}
            >
              <a
                href="#!"
                onClick={toggleClinicMenu}
                className="menu-link menu-toggle"
                aria-expanded={isClinicMenuOpen}
                aria-controls="admin-clinic-submenu"
              >
                <i className="menu-icon tf-icons bx bx-health"></i>
                <div>Quản lý dịch vụ khám</div>
              </a>

              <ul id="admin-clinic-submenu" className="menu-sub">
                <li
                  className={`menu-item ${location.pathname === "/admin/clinic-category" ? "active" : ""}`}
                >
                  <Link to="/admin/clinic-category" className="menu-link">
                    <div>Danh mục dịch vụ</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/clinic" ? "active" : ""}`}
                >
                  <Link to="/admin/clinic" className="menu-link">
                    <div>Dịch vụ khám</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/appointments" ? "active" : ""}`}
                >
                  <Link to="/admin/appointments" className="menu-link">
                    <div>Lịch hẹn dịch vụ</div>
                  </Link>
                </li>
              </ul>
            </li>
            {/* Quản lý tồn kho */}
            <li
              className={`menu-item ${location.pathname.startsWith("/admin/inventory") ? "active" : ""}`}
            >
              <Link to="/admin/inventory" className="menu-link">
                <i className="menu-icon tf-icons bx bx-package"></i>
                <div>Quản lý tồn kho</div>
              </Link>
            </li>

            {/* Quản lý Liên hệ */}
            <li
              className={`menu-item ${location.pathname.startsWith("/admin/contact") ? "active" : ""}`}
            >
              <Link to="/admin/contact" className="menu-link">
                <i className="menu-icon tf-icons bx bx-envelope"></i>
                <div>Quản lý liên hệ</div>
              </Link>
            </li>

            {/* Quản lý bài viết */}
            <li
              className={`menu-item admin-menu-group ${isBlogActive ? "active " : ""}${isBlogMenuOpen ? "open" : ""}`}
            >
              <a
                href="#!"
                onClick={toggleBlogMenu}
                className="menu-link menu-toggle"
                aria-expanded={isBlogMenuOpen}
                aria-controls="admin-blog-submenu"
              >
                <i className="menu-icon tf-icons bx bx-news"></i>
                <div>Quản lý bài viết</div>
              </a>
              <ul id="admin-blog-submenu" className="menu-sub">
                <li
                  className={`menu-item ${location.pathname === "/admin/blog" ? "active" : ""}`}
                >
                  <Link to="/admin/blog" className="menu-link">
                    <div>Bài viết</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/blog-comment" ? "active" : ""}`}
                >
                  <Link to="/admin/blog-comment" className="menu-link">
                    <div>Bình luận</div>
                  </Link>
                </li>
              </ul>
            </li>

            {/* Quản lý Menu */}
            <li
              className={`menu-item ${location.pathname.startsWith("/admin/menu") ? "active" : ""}`}
            >
              <Link to="/admin/menu" className="menu-link">
                <i className="menu-icon tf-icons bx bx-list-ul"></i>
                <div>Quản lý thanh điều hướng</div>
              </Link>
            </li>
            {/* Quản lý Banner */}
            <li
              className={`menu-item ${location.pathname.startsWith("/admin/banner") ? "active" : ""}`}
            >
              <Link to="/admin/banner" className="menu-link">
                <i className="menu-icon tf-icons bx bx-crown"></i>
                <div>Quản lý banner</div>
              </Link>
            </li>
            {/* Quản lý Người dùng */}
            <li
              className={`menu-item admin-menu-group ${isAccountActive ? "active " : ""}${isAccountMenuOpen ? "open" : ""}`}
            >
              <a
                href="#!"
                onClick={toggleAccountMenu}
                className="menu-link menu-toggle"
                aria-expanded={isAccountMenuOpen}
                aria-controls="admin-account-submenu"
              >
                <i className="menu-icon tf-icons bx bx-user"></i>
                <div>Quản lý tài khoản</div>
              </a>

              <ul id="admin-account-submenu" className="menu-sub">
                <li
                  className={`menu-item ${location.pathname === "/admin/users" ? "active" : ""}`}
                >
                  <Link to="/admin/users" className="menu-link">
                    <div>Người dùng</div>
                  </Link>
                </li>
                <li
                  className={`menu-item ${location.pathname === "/admin/role" ? "active" : ""}`}
                >
                  <Link to="/admin/role" className="menu-link">
                    <div>Phân quyền</div>
                  </Link>
                </li>
              </ul>
            </li>
          </ul>
        </aside>

        {/* Layout container */}
        <div className="layout-page">
          {/* Navbar */}
          <nav
            className="layout-navbar container-xxl navbar navbar-expand-xl navbar-detached align-items-center bg-navbar-theme"
            id="layout-navbar"
          >
            <div className="layout-menu-toggle navbar-nav align-items-xl-center me-3 me-xl-0 d-xl-none">
              <a
                className="nav-item nav-link px-0 me-xl-4"
                href="#!"
                onClick={toggleMenu}
              >
                <i className="bx bx-menu bx-sm"></i>
              </a>
            </div>

            <div
              className="navbar-nav-right d-flex align-items-center"
              id="navbar-collapse"
            >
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
                <li
                  ref={userMenuRef}
                  className={`nav-item navbar-dropdown dropdown-user dropdown ${isUserMenuOpen ? "show" : ""}`}
                >
                  <button
                    type="button"
                    className="nav-link dropdown-toggle hide-arrow border-0 bg-transparent p-0"
                    aria-expanded={isUserMenuOpen}
                    onClick={() => setIsUserMenuOpen((open) => !open)}
                  >
                    <div className="avatar avatar-online">
                      <img
                        src="/admin/assets/img/avatars/1.png"
                        alt="Avatar"
                        className="w-px-40 h-auto rounded-circle"
                      />
                    </div>
                  </button>
                  <ul
                    className={`dropdown-menu dropdown-menu-end ${isUserMenuOpen ? "show" : ""}`}
                  >
                    <li>
                      <div className="dropdown-item">
                        <div className="d-flex">
                          <div className="shrink me-3">
                            <div className="avatar avatar-online">
                              <img
                                src="/admin/assets/img/avatars/1.png"
                                alt="Avatar"
                                className="w-px-40 h-auto rounded-circle"
                              />
                            </div>
                          </div>
                          <div className="grow">
                            <span className="fw-semibold d-block text-truncate">
                              {currentAdmin?.fullname ||
                                currentAdmin?.username ||
                                "Quản trị viên"}
                            </span>
                            <small className="text-muted d-block text-truncate">
                              {currentAdmin?.email ||
                                currentAdmin?.username ||
                                "Admin"}
                            </small>
                            <small className="badge bg-label-primary mt-1">
                              {currentAdmin?.role || "Admin"}
                            </small>
                          </div>
                        </div>
                      </div>
                    </li>
                    <li>
                      <div className="dropdown-divider"></div>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={handleLogout}
                      >
                        <i className="bx bx-power-off me-2"></i>
                        <span className="align-middle">Đăng xuất</span>
                      </button>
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
      <div
        className="layout-overlay layout-menu-toggle"
        onClick={toggleMenu}
      ></div>
    </div>
  );
}
