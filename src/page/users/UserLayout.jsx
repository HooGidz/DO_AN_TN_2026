import { useEffect, useState, useRef } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import ChatbotWidget from "../../component/ChatbotWidget";

import UserAuth from "../../component/UserAuth";
import { useCart } from "../../context/CartContext";

// const { home2PopularSearches } = globalThis.HOOGICustom;
const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const normalizeMenuText = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");

const getMenuHref = (menu) => {
  const alias = String(menu.alias || "")
    .trim()
    .replace(/^\/+/, "");
  const menuIdentifiers = [menu.name ?? menu.Name, alias].map(
    normalizeMenuText,
  );
  const isBestSellerMenu = menuIdentifiers.some((value) =>
    /banchay|bestsellers?/.test(value),
  );
  const isBlogMenu = menuIdentifiers.some((value) =>
    /blog|baiviet|tintuc|camnang/.test(value),
  );
  if (isBestSellerMenu) return "/products/best-sellers";
  if (isBlogMenu) return "/user/blog";
  if (!alias) return `#${menu.menu_id || menu.Menu_ID}`;
  if (
    alias === "thuong-hieu" ||
    alias === "clinic-spa" ||
    alias === "ai-phan-tich-da" ||
    alias === "lien-he"
  ) {
    return `/user/${alias}`;
  }
  if (alias.startsWith("user/")) return `/${alias}`;
  return `/user/categories/${alias}`;
};

function AuthDropdown({ user, onOpenAuth, onOpenRegister, onLogout }) {
  const navigate = useNavigate();

  if (user) {
    return (
      <div className="auth-dropdown" role="menu" aria-label="Tài khoản">
        <p
          className="auth-dropdown__label"
          style={{
            fontWeight: "bold",
            marginBottom: "8px",
            textAlign: "center",
          }}
        >
          Xin chào, {user.fullname || user.username}
        </p>
        <button
          className="auth-dropdown__submit auth-dropdown__account-action"
          type="button"
          onClick={() => navigate("/user/thong-tin")}
        >
          <span className="auth-dropdown__action-icon" aria-hidden="true">
            👤
          </span>
          <span>Tài khoản của bạn</span>
        </button>
        <button
          className="auth-dropdown__submit auth-dropdown__account-action"
          type="button"
          onClick={() => navigate("/user/orders")}
        >
          <span className="auth-dropdown__action-icon" aria-hidden="true">
            📦
          </span>
          <span>Quản lý đơn hàng</span>
        </button>
        <button
          className="auth-dropdown__submit auth-dropdown__account-action"
          type="button"
          onClick={() => navigate("/user/wishlists")}
        >
          <span className="auth-dropdown__action-icon" aria-hidden="true">
            ❤️
          </span>
          <span>Sản phẩm yêu thích</span>
        </button>
        <button
          className="auth-dropdown__submit auth-dropdown__account-action"
          type="button"
          onClick={() => navigate("/user/address")}
        >
          <span className="auth-dropdown__action-icon" aria-hidden="true">
            📍
          </span>
          <span>Địa chỉ giao hàng</span>
        </button>
        <button
          className="auth-dropdown__submit auth-dropdown__account-action auth-dropdown__logout"
          type="button"
          onClick={onLogout}
        >
          <span className="auth-dropdown__action-icon" aria-hidden="true">
            ↪
          </span>
          <span>Đăng xuất</span>
        </button>
      </div>
    );
  }
  return (
    <div className="auth-dropdown" role="menu" aria-label="Tùy chọn đăng nhập">
      <p className="auth-dropdown__label">Đăng nhập với</p>
      <div className="auth-dropdown__social">
        <button
          className="auth-dropdown__facebook"
          type="button"
          onClick={onOpenAuth}
        >
          {/* <span aria-hidden="true">f</span> */}
          <img
            width="36"
            height="36"
            src="https://img.icons8.com/color/48/facebook.png"
            alt="facebook"
          />
          Facebook
        </button>
        <button
          className="auth-dropdown__google"
          type="button"
          onClick={onOpenAuth}
        >
          {/* <span aria-hidden="true">G</span> */}
          <img
            width="24"
            height="24"
            src="https://img.icons8.com/color/48/google-logo.png"
            alt="google-logo"
          />
          Đăng nhập bằng Google
        </button>
      </div>
      <div className="auth-dropdown__divider">Hoặc đăng nhập với HOOGI.vn</div>
      <button
        className="auth-dropdown__submit"
        type="button"
        onClick={onOpenAuth}
      >
        Đăng nhập
      </button>
      <p className="auth-dropdown__register">
        Bạn chưa có tài khoản?{" "}
        <button type="button" onClick={onOpenRegister}>
          ĐĂNG KÝ NGAY
        </button>
      </p>
    </div>
  );
}

function UserHeader({
  searchInput,
  setSearchInput,
  setSearchTerm,
  cartCount,
  onOpenAuth,
  onOpenRegister,
}) {
  const navigate = useNavigate();
  const [menus, setMenus] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAuthDropdown, setShowAuthDropdown] = useState(false);
  const { user, logout } = useCart();

  const fetchCategories = () => {
    if (categories.length > 0) return;

    fetch(`${API_URL}/api/layout/categories`)
      .then(async (response) => {
        if (!response.ok) {
          return fetch(`${API_URL}/api/home/categories`).then((res) =>
            res.json(),
          );
        }
        return response.json();
      })
      .then((result) => {
        if (Array.isArray(result)) {
          setCategories(result);
          const firstRoot = result.find(
            (category) =>
              (category.parent_id ?? category.Parent_ID) === null ||
              (category.parent_id ?? category.Parent_ID) === undefined ||
              (category.parent_id ?? category.Parent_ID) === 0 ||
              (category.parent_id ?? category.Parent_ID) === "0",
          );
          if (firstRoot) {
            setActiveCategoryId(firstRoot.category_id ?? firstRoot.Category_ID);
          }
        }
      })
      .catch(() => {});
  };

  const handleOpenMenu = () => {
    setMenuOpen(true);
    fetchCategories();
  };

  const rootCategories = categories.filter(
    (category) =>
      (category.parent_id ?? category.Parent_ID) === null ||
      (category.parent_id ?? category.Parent_ID) === undefined ||
      (category.parent_id ?? category.Parent_ID) === 0 ||
      (category.parent_id ?? category.Parent_ID) === "0",
  );

  const activeCategory =
    rootCategories.find(
      (category) =>
        String(category.category_id ?? category.Category_ID) ===
        String(activeCategoryId),
    ) ?? rootCategories[0];

  const activeChildren = activeCategory
    ? categories.filter(
        (category) =>
          String(category.parent_id ?? category.Parent_ID) ===
          String(activeCategory.category_id ?? activeCategory.Category_ID),
      )
    : [];

  const childGroups = activeChildren.length
    ? activeChildren
    : activeCategory
      ? [activeCategory]
      : [];

  useEffect(() => {
    let active = true;

    fetch(`${API_URL}/api/layout/menus`)
      .then(async (response) => {
        if (!response.ok) {
          return fetch(`${API_URL}/api/menu`).then((res) => res.json());
        }
        return response.json();
      })
      .then((result) => {
        if (!active) return;

        setMenus(
          result
            .filter(
              (menu) =>
                (menu.parent_id ?? menu.Parent_ID) === null ||
                (menu.parent_id ?? menu.Parent_ID) === undefined ||
                (menu.parent_id ?? menu.Parent_ID) === 0 ||
                (menu.parent_id ?? menu.Parent_ID) === "0",
            )
            .filter((menu) => menu.isactive ?? menu.IsActive ?? true)
            .sort(
              (first, second) =>
                Number(first.position ?? first.Position ?? 0) -
                Number(second.position ?? second.Position ?? 0),
            ),
        );
      })
      .catch(() => {
        if (active) setMenus([]);
      });

    return () => {
      active = false;
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [isSuggestOpen, setIsSuggestOpen] = useState(false);
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) {
      setSuggestions([]);
      setIsSuggestOpen(false);
      setLoadingSuggest(false);
      return;
    }
    setLoadingSuggest(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_URL}/api/search/global?q=${encodeURIComponent(query)}`,
        );
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data); // Expecting the full search result object
          setIsSuggestOpen(true);
        } else {
          setSuggestions(null);
        }
      } catch (err) {
        console.error("Error fetching search suggestions:", err);
        setSuggestions(null);
      } finally {
        setLoadingSuggest(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = async (event, queryFromSuggestion) => {
    if (event) event.preventDefault();
    const query = (queryFromSuggestion || searchQuery).trim();
    if (!query) return;

    setIsSuggestOpen(false);

    // Call API to get "primaryType"
    try {
      const res = await fetch(
        `${API_URL}/api/search/global?q=${encodeURIComponent(query)}`,
      );
      const data = await res.json();

      if (data.success) {
        if (data.primaryType === "brand" && data.matchedBrand) {
          navigate(
            "/user/brands/" +
              (data.matchedBrand.slug || slugify(data.matchedBrand.brandname)),
          );
        } else if (data.primaryType === "service") {
          navigate("/user/clinic-services?q=" + encodeURIComponent(query));
        } else {
          navigate("/products?q=" + encodeURIComponent(query));
        }
      } else {
        navigate("/products?q=" + encodeURIComponent(query));
      }
    } catch (err) {
      console.error("Smart router error:", err);
      navigate("/products?q=" + encodeURIComponent(query));
    }
  };

  const handleSuggestionClick = (item, type) => {
    setIsSuggestOpen(false);
    setSearchQuery("");
    if (type === "service") {
      navigate(`/user/clinic-services/${item.alias || item.service_id}`);
    } else if (type === "brand") {
      navigate(`/user/brands/${item.slug}`);
    } else {
      // Product
      navigate(`/product/${item.product_id}`);
    }
  };

  return (
    <header className="home2-header">
      <div className="home2-shell home2-header__main">
        <Link
          to="/user/home"
          className="home2-logo"
          aria-label="HOOGI Cosmetic trang chủ"
        >
          <span className="home2-logo__mark">H</span>
          <span>
            <strong>HOOGI</strong>
            <small>COSMETIC</small>
          </span>
        </Link>
        <div
          className="home2-search-area"
          ref={searchRef}
          style={{ position: "relative" }}
        >
          {/* <div className="home2-popular-searches" aria-label="Từ khóa phổ biến">
            {home2PopularSearches.map((term) => (
              <button key={term} type="button" onClick={() => search(term)}>{term}</button>
            ))}
          </div> */}
          <form className="home2-search" onSubmit={handleSearchSubmit}>
            <input
              type="search"
              aria-label="Tìm kiếm sản phẩm"
              placeholder="Tìm sản phẩm, thương hiệu bạn mong muốn..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onFocus={() => {
                if (searchQuery.trim() && suggestions.length > 0) {
                  setIsSuggestOpen(true);
                }
              }}
            />
            <button type="submit" aria-label="Tìm kiếm">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.5" />
                <path d="m16 16 5 5" />
              </svg>
            </button>
          </form>

          {isSuggestOpen && suggestions && (
            <div className="search-suggestions-dropdown">
              {loadingSuggest ? (
                <div className="suggestion-loading">Đang tìm kiếm...</div>
              ) : (
                <>
                  {suggestions.suggestions?.length > 0 && (
                    <div className="suggestion-block">
                      {suggestions.suggestions.map((term, i) => (
                        <div
                          key={i}
                          className="suggestion-keyword"
                          onClick={() => handleSearchSubmit(null, term)}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#9ca3af"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="11" cy="11" r="8"></circle>
                            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                          </svg>
                          <span className="suggestion-keyword-text">
                            {term}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {suggestions.products?.length > 0 && (
                    <div className="suggestion-block">
                      <div className="suggestion-block-title">
                        Sản phẩm gợi ý
                      </div>
                      {suggestions.products.map((prod) => (
                        <div
                          key={prod.product_id}
                          className="suggestion-product"
                          onClick={() => handleSuggestionClick(prod, "product")}
                        >
                          <img
                            src={`${API_URL}${prod.image}`}
                            alt={prod.name}
                            className="suggestion-thumb"
                          />
                          <div className="suggestion-product-info">
                            <span className="suggestion-product-price">
                              {Number(
                                prod.price_sale || prod.price,
                              ).toLocaleString("vi-VN")}{" "}
                              đ
                            </span>
                            <div className="suggestion-product-name">
                              {prod.name}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        <div className="home2-header__actions">
          <div
            className="auth-dropdown-wrapper"
            onMouseEnter={() => setShowAuthDropdown(true)}
            onMouseLeave={() => setShowAuthDropdown(false)}
          >
            <button
              className="auth-account-trigger"
              type="button"
              onClick={() => {
                if (!user) onOpenAuth();
              }}
              aria-expanded={showAuthDropdown}
              aria-haspopup="menu"
            >
              <span className="home2-action-icon" aria-hidden="true">
                {user && (user.avatar_url || user.avatar) ? (
                  <img
                    width="18"
                    height="18"
                    src={
                      (user.avatar_url || user.avatar).startsWith("http") ||
                      (user.avatar_url || user.avatar).startsWith("blob:")
                        ? user.avatar_url || user.avatar
                        : `${API_URL}${user.avatar_url || user.avatar}`
                    }
                    alt="Avatar"
                    style={{
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  <img
                    width="18"
                    height="18"
                    src="https://img.icons8.com/material-rounded/24/FFFFFF/user.png"
                    alt=""
                  />
                )}
              </span>
              <small>
                {user ? user.fullname || user.username : "Đăng nhập / Đăng ký"}
                <br />
                {user && <span>{user.email}</span>}
              </small>
            </button>
            {showAuthDropdown && (
              <AuthDropdown
                user={user}
                onOpenAuth={onOpenAuth}
                onOpenRegister={onOpenRegister}
                onLogout={logout}
              />
            )}
          </div>
          <a href="#home2-footer">
            <span className="home2-action-icon" aria-hidden="true">
              <img
                width="16"
                height="16"
                src="https://img.icons8.com/ios-glyphs/30/FFFFFF/shop.png"
                alt="shop"
              />
            </span>
            <small>
              Hệ thống
              <br />
              cửa hàng
            </small>
          </a>
          <a href="#home2-footer">
            <span className="home2-action-icon" aria-hidden="true">
              <img
                width="18"
                height="18"
                src="https://img.icons8.com/ios-glyphs/30/ffffff/guarantee--v1.png"
                alt="guarantee--v1"
              />
            </span>
            <small>
              Bảo
              <br />
              hành
            </small>
          </a>
          <a href="#home2-footer">
            <span className="home2-action-icon" aria-hidden="true">
              <img
                width="16"
                height="16"
                src="https://img.icons8.com/ios-filled/50/ffffff/phone.png"
                alt="phone"
              />
            </span>
            <small>
              Hỗ trợ
              <br />
              khách hàng
            </small>
          </a>
          {/* <a
            href="#home2-products"
            className="home2-cart"
            aria-label={`Giỏ hàng có ${cartCount} sản phẩm`}
          >
            <span aria-hidden="true">
              <img
                width="24"
                height="24"
                src="https://img.icons8.com/material-rounded/24/ffffff/shopping-cart.png"
                alt="shopping-cart"
              />
            </span>
            <b>{cartCount}</b>
          </a> */}
          <button
            className="auth-account-trigger home2-cart"
            type="button"
            onClick={() => {
              if (!user) {
                onOpenAuth();
              } else {
                window.location.href = "/checkout/cart";
              }
            }}
            aria-label={`Giỏ hàng có ${cartCount} sản phẩm`}
          >
            <span aria-hidden="true">
              <img
                width="24"
                height="24"
                src="https://img.icons8.com/material-rounded/24/ffffff/shopping-cart.png"
                alt="shopping-cart"
              />
            </span>
            <b>{cartCount}</b>
          </button>
          {showAuthDropdown && (
            <AuthDropdown
              user={user}
              onOpenAuth={onOpenAuth}
              onOpenRegister={onOpenRegister}
              onLogout={logout}
            />
          )}
        </div>
      </div>
      {/* Danh mục */}
      <nav
        className="home2-nav"
        onMouseLeave={() => setMenuOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setMenuOpen(false);
        }}
      >
        <div className="home2-shell home2-nav__inner">
          <button
            type="button"
            className={`home2-category-trigger${menuOpen ? " is-open" : ""}`}
            aria-expanded={menuOpen}
            aria-controls="home2-category-menu"
            aria-haspopup="true"
            onMouseEnter={handleOpenMenu}
            onFocus={handleOpenMenu}
            onClick={() =>
              setMenuOpen((open) => {
                const next = window.matchMedia("(hover: hover)").matches
                  ? true
                  : !open;
                if (next) fetchCategories();
                return next;
              })
            }
          >
            <span aria-hidden="true">
              <img
                width="20"
                height="20"
                src="https://img.icons8.com/windows/32/1d5d43/diversity.png"
                alt="diversity"
              />
            </span>{" "}
            <strong style={{ fontWeight: "700" }}>DANH MỤC</strong>
          </button>
          {menus.map((menu) => (
            <a
              href={getMenuHref(menu)}
              key={menu.menu_id ?? menu.Menu_ID}
              style={{ textTransform: "uppercase" }}
            >
              {menu.name ?? menu.Name}
            </a>
          ))}
          <span>
            {/* <a href="#hi" style={{ fontWeight: "400", paddingRight: "3px" }}>
              Tải ứng dụng |
            </a> */}
            <img
              width="20"
              height="16"
              style={{ paddingRight: "3px" }}
              src="https://img.icons8.com/ios-filled/50/486d59/marker.png"
              alt="marker"
            />{" "}
            182 Lê Duẩn, P.Trường Vinh, Nghệ An
          </span>
        </div>
        {/* Mở menu */}
        {menuOpen && (
          <div
            className="home2-category-menu"
            id="home2-category-menu"
            onMouseEnter={() => setMenuOpen(true)}
          >
            <div className="home2-category-menu__roots">
              {rootCategories.map((category) => (
                <button
                  type="button"
                  key={category.category_id ?? category.Category_ID}
                  className={`home2-category-menu__root${String(category.category_id ?? category.Category_ID) === String(activeCategory?.category_id ?? activeCategory?.Category_ID) ? " is-active" : ""}`}
                  onMouseEnter={() =>
                    setActiveCategoryId(
                      category.category_id ?? category.Category_ID,
                    )
                  }
                  onFocus={() =>
                    setActiveCategoryId(
                      category.category_id ?? category.Category_ID,
                    )
                  }
                  onClick={() =>
                    setActiveCategoryId(
                      category.category_id ?? category.Category_ID,
                    )
                  }
                >
                  <span>{category.categoryname ?? category.CategoryName}</span>
                  <span
                    className="home2-category-menu__chevron"
                    aria-hidden="true"
                  >
                    ›
                  </span>
                </button>
              ))}
              {!rootCategories.length && (
                <p className="home2-category-menu__state">
                  Đang tải danh mục...
                </p>
              )}
            </div>
            <div className="home2-category-menu__groups">
              {childGroups.map((group) => {
                const descendants = categories.filter(
                  (category) =>
                    String(category.parent_id ?? category.Parent_ID) ===
                    String(group.category_id ?? group.Category_ID),
                );
                return (
                  <section
                    className="home2-category-menu__group"
                    key={group.category_id ?? group.Category_ID}
                  >
                    <a
                      href={
                        group.alias
                          ? `/user/categories/${group.alias}`
                          : `#${group.category_id ?? group.Category_ID}`
                      }
                      onClick={() => setMenuOpen(false)}
                    >
                      {group.categoryname ?? group.CategoryName}
                    </a>
                    {descendants.map((category) => (
                      <a
                        className="home2-category-menu__leaf"
                        href={
                          category.alias
                            ? `/user/categories/${category.alias}`
                            : `#${category.category_id ?? category.Category_ID}`
                        }
                        key={category.category_id ?? category.Category_ID}
                        onClick={() => setMenuOpen(false)}
                      >
                        {category.categoryname ?? category.CategoryName}
                      </a>
                    ))}
                  </section>
                );
              })}
              {!activeCategory && (
                <p className="home2-category-menu__state">
                  Chưa có danh mục để hiển thị.
                </p>
              )}
            </div>
            <aside className="home2-category-menu__promo">
              <span className="home2-category-menu__promo-tag">
                GỢI Ý HÔM NAY
              </span>
              <strong>
                {activeCategory?.categoryname ??
                  activeCategory?.CategoryName ??
                  "Khám phá HOOGI"}
              </strong>
              <p>Khám phá sản phẩm phù hợp cho nhu cầu làm đẹp của bạn.</p>
              <a href="#home2-products" onClick={() => setMenuOpen(false)}>
                Khám phá ngay <span aria-hidden="true">›</span>
              </a>
            </aside>
          </div>
        )}
      </nav>
    </header>
  );
}

function UserFooter() {
  const benefits = [
    {
      title: "Thanh toán",
      detail: "khi nhận hàng",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="69"
          height="68"
          viewBox="0 0 69 68"
          fill="none"
          style={{ transform: "translateX(-6px)" }}
        >
          <path
            d="M68.1996 31.3C66.8996 14.6 53.3996 1.09998 36.2996 0.0999756C36.0996 0.0999756 35.8996 0.0999756 35.5996 0.0999756H35.4996C34.9996 0.0999756 34.3996 0.0999756 33.8996 0.0999756C33.6996 0.0999756 33.4996 0.0999756 33.2996 0.0999756C32.8996 0.0999756 32.4996 0.0999756 32.0996 0.0999756C31.9996 0.0999756 31.8996 0.0999756 31.6996 0.0999756C31.1996 0.0999756 30.7996 0.199976 30.2996 0.199976H30.1996C23.5996 0.899976 17.2996 3.49998 12.1996 7.79998C11.7996 8.09998 11.3996 8.49998 10.9996 8.89997C10.5996 9.29997 10.1996 9.69998 9.79958 9.99998C9.59958 10.4 9.29958 10.7 8.99958 11C8.89958 11.1 8.79958 11.2 8.79958 11.3C4.99958 15.4 2.39958 20.3 0.999575 25.7C0.899575 26.2 0.799575 26.7 0.699575 27.2C0.699575 27.3 0.699575 27.3 0.699575 27.4C0.599575 27.8 0.499575 28.3 0.499575 28.8C0.499575 28.9 0.499575 29 0.399575 29.1C0.299575 29.5 0.299575 30 0.199575 30.4C0.199575 30.5 0.199575 30.7 0.199575 30.8C0.0995754 31.3 -0.000424619 31.9 -0.000424619 32.5C-0.000424619 32.9 -0.000424619 33.4 -0.000424619 33.8C-0.100425 51.4 13.3996 66.1 30.9996 67.8C31.5996 67.9 32.1996 67.9 32.7996 67.9C33.3996 67.9 33.8996 67.9 34.3996 67.9C34.5996 67.9 34.7996 67.9 34.9996 67.9C35.3996 67.9 35.6996 67.9 36.0996 67.9C36.2996 67.9 36.4996 67.9 36.6996 67.9C37.0996 67.9 37.4996 67.8 37.7996 67.8C37.9996 67.8 38.0996 67.8 38.2996 67.7C38.6996 67.7 39.0996 67.6 39.4996 67.5C39.5996 67.5 39.7996 67.5 39.8996 67.4C40.2996 67.3 40.7996 67.2 41.1996 67.2C41.2996 67.2 41.3996 67.2 41.4996 67.1C41.9996 67 42.3996 66.9 42.8996 66.8H42.9996C43.4996 66.7 43.9996 66.5 44.4996 66.4C45.0996 66.2 45.6996 66 46.2996 65.8C46.2996 65.8 46.3996 65.8 46.3996 65.7C46.9996 65.5 47.4996 65.3 47.9996 65C47.9996 65 47.9996 65 48.0996 65C48.6996 64.7 49.1996 64.5 49.7996 64.2C51.4996 63.3 53.0996 62.3 54.5996 61.2C55.0996 60.8 55.5996 60.5 55.9996 60.1C55.9996 60.1 56.0996 60.1 56.0996 60C56.4996 59.7 56.7996 59.4 57.1996 59.1C57.2996 59 57.3996 58.9 57.4996 58.8C57.7996 58.5 58.0996 58.2 58.3996 57.9C58.7996 57.5 59.0996 57.2 59.4996 56.8C59.4996 56.8 59.4996 56.8 59.5996 56.7C64.0996 51.7 66.9996 45.6 67.9996 39V38.9C68.0996 38.3 68.0996 37.8 68.1996 37.2C68.2996 36.6 68.2996 36 68.2996 35.5C68.3996 34.1 68.2996 32.7 68.1996 31.3ZM65.1996 35.3C64.7996 43.5 61.2996 51.1 55.1996 56.7C49.0996 62.3 41.1996 65.1 32.8996 64.8C15.7996 64 2.49958 49.6 3.19958 32.6C3.59958 24.4 7.09958 16.8 13.1996 11.2C18.9996 5.99998 26.3996 3.09998 34.0996 3.09998C34.5996 3.09998 34.9996 3.09998 35.4996 3.09998C52.5996 3.89998 65.8996 18.3 65.1996 35.3ZM34.0996 28.2C39.7996 28.2 44.2996 25.6 44.2996 22.3C44.2996 22.1 44.2996 21.8 44.1996 21.5C43.4996 24.4 39.2996 26.5 34.0996 26.5C28.8996 26.5 24.6996 24.3 23.9996 21.5C23.9996 21.7 23.8996 22 23.8996 22.3C23.8996 25.5 28.4996 28.2 34.0996 28.2ZM34.0996 30.5C39.7996 30.5 44.2996 27.9 44.2996 24.6C44.2996 24.4 44.2996 24.1 44.1996 23.8C43.4996 26.7 39.2996 28.9 34.0996 28.9C28.8996 28.9 24.6996 26.7 23.9996 23.8C23.9996 24 23.8996 24.3 23.8996 24.6C23.8996 27.9 28.4996 30.5 34.0996 30.5ZM29.1996 21.2C29.6996 21.4 30.0996 21.5 30.5996 21.5C31.1996 21.5 31.6996 21.4 31.9996 21.1C32.2996 20.9 32.5996 20.6 32.6996 20.2H28.4996C28.4996 20.6 28.7996 21 29.1996 21.2ZM38.0996 18.5C37.7996 18.4 37.3996 18.3 36.8996 18.3C36.0996 18.3 35.5996 18.4 35.1996 18.8C34.9996 18.9 34.7996 19.2 34.4996 19.7H39.1996C39.1996 19.1 38.7996 18.7 38.0996 18.5ZM34.0996 25.8C39.7996 25.8 44.2996 23.2 44.2996 19.9C44.2996 18.8 43.6996 17.8 42.7996 16.9C40.9996 15.2 37.7996 14.1 34.0996 14.1C30.3996 14.1 27.1996 15.2 25.3996 16.9C24.3996 17.8 23.8996 18.8 23.8996 19.9C23.8996 23.2 28.4996 25.8 34.0996 25.8ZM25.9996 19.7H27.0996C27.1996 19 27.4996 18.6 28.1996 18.2C28.7996 17.8 29.5996 17.6 30.5996 17.6V18.5C30.0996 18.5 29.6996 18.6 29.4996 18.7C28.8996 18.9 28.4996 19.3 28.4996 19.7H32.7996C33.1996 18.9 33.5996 18.4 33.8996 18.1C34.4996 17.6 35.2996 17.4 36.3996 17.4C37.9996 17.4 39.0996 17.7 39.7996 18.3C40.0996 18.6 40.3996 19.1 40.4996 19.7H42.1996V20.2H40.4996C40.3996 21.2 39.7996 21.8 38.6996 22.2C38.0996 22.4 37.2996 22.5 36.2996 22.5V21.6C37.0996 21.6 37.6996 21.5 38.0996 21.4C38.7996 21.2 39.1996 20.8 39.1996 20.2H34.3996C34.1996 20.9 33.6996 21.5 33.1996 21.8C32.5996 22.1 31.8996 22.3 30.8996 22.3C29.9996 22.3 29.1996 22.1 28.4996 21.7C27.7996 21.3 27.3996 20.8 27.3996 20.1H25.9996V19.7ZM52.1996 22.8V29.4H53.0996V22.8C53.0996 21.7 53.9996 20.9 54.9996 20.9C56.0996 20.9 56.8996 21.8 56.8996 22.8V37.9L48.6996 45.2V47H41.2996V39.6L48.9996 31.9C49.7996 31.2 50.9996 31.2 51.6996 31.9C52.4996 32.6 52.4996 33.9 51.6996 34.6L46.9996 39.3L47.5996 39.9L52.2996 35.2C53.3996 34.1 53.3996 32.3 52.2996 31.2C51.1996 30.1 49.3996 30.1 48.2996 31.2L40.2996 39.1V47H37.9996V52.3H51.4996V47H49.5996V45.6L57.7996 38.3V22.8C57.7996 21.3 56.4996 20 54.9996 20C53.3996 20 52.1996 21.2 52.1996 22.8ZM50.5996 47.9V51.5H38.8996V47.9H50.5996ZM18.6996 47H16.7996V52.4H30.2996V47H27.7996V39.2L19.7996 31.3C19.2996 30.8 18.5996 30.5 17.7996 30.5C16.9996 30.5 16.2996 30.8 15.7996 31.3C14.6996 32.4 14.6996 34.2 15.7996 35.3L20.4996 40L21.0996 39.4L16.3996 34.7C15.5996 34 15.5996 32.7 16.3996 32C16.7996 31.6 17.2996 31.4 17.7996 31.4C18.2996 31.4 18.7996 31.6 19.1996 32L26.8996 39.7V47H19.4996V45.2L11.2996 37.9V22.8C11.2996 21.7 12.1996 20.9 13.1996 20.9C14.2996 20.9 15.0996 21.8 15.0996 22.8V29.4H15.9996V22.8C15.9996 21.3 14.6996 20 13.1996 20C11.5996 20 10.3996 21.3 10.3996 22.8V38.3L18.5996 45.6V47H18.6996ZM29.3996 47.9V51.5H17.6996V47.9H29.3996ZM35.3996 6.19998C25.8996 5.79998 17.4996 10.1 12.0996 16.9H13.2996C18.2996 10.9 25.7996 7.09998 34.1996 7.09998C34.5996 7.09998 34.9996 7.09998 35.3996 7.09998C43.3996 7.39998 50.3996 11.2 55.0996 16.9H56.2996C51.2996 10.7 43.8996 6.59998 35.3996 6.19998ZM32.9996 60.8C26.5996 60.5 20.7996 58 16.2996 54.1H14.9996C19.6996 58.5 25.9996 61.4 32.9996 61.7C33.3996 61.7 33.7996 61.7 34.1996 61.7C41.5996 61.7 48.3996 58.8 53.3996 54.1H52.0996C46.9996 58.6 40.2996 61.2 32.9996 60.8Z"
            fill="currentColor"
          ></path>
        </svg>
      ),
    },
    {
      title: "Giao hàng",
      detail: "miễn phí 2H",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="97"
          height="68"
          viewBox="0 0 97 68"
          fill="none"
          style={{ transform: "translateX(-26px)" }}
        >
          <path
            d="M60.1748 0.300052C44.8748 -1.69995 30.5748 6.80005 24.6748 20.3001H27.9748C33.6748 8.70005 46.2748 1.50005 59.7748 3.30005C70.3748 4.70005 79.0748 11.3001 83.5748 20.3001H86.8748C82.1748 9.80005 72.3748 1.90005 60.1748 0.300052Z"
            fill="currentColor"
          ></path>
          <path
            d="M60.7748 27.1001L60.2748 29.6001H64.5748L63.8748 33.0001H59.5748L58.3748 38.7001H54.6748L57.8748 23.7001H66.0748L65.3748 27.1001H60.7748Z"
            fill="currentColor"
          ></path>
          <path
            d="M71.5744 30.5001C70.6744 30.5001 70.0744 30.7001 69.5744 30.9001C68.9744 31.2001 68.5744 31.8001 68.4744 32.6001L67.1744 38.8001H63.7744L66.1744 27.6001H69.3744L69.0744 28.7001C69.8744 27.6001 70.8744 27.1001 72.1744 27.1001L71.5744 30.5001Z"
            fill="currentColor"
          ></path>
          <path
            d="M83.2746 34.2001H74.8746C74.7746 35.6 75.4746 36.3 77.0746 36.3C77.8746 36.3 78.6746 36 79.3746 35.3H82.7746C81.9746 36.5 81.0746 37.4 80.0746 38.1C78.8746 38.8 77.7746 39.2001 76.4746 39.2001C74.8746 39.2001 73.5746 38.6 72.6746 37.5C71.7746 36.3 71.4746 34.9 71.7746 33.3C72.0746 31.7 72.9746 30.2 74.3746 29.1C75.7746 27.9 77.2746 27.3 78.9746 27.3C80.6746 27.3 81.9746 27.9 82.8746 29.1C83.7746 30.3001 83.9746 31.7001 83.6746 33.4001C83.4746 33.6001 83.3746 33.9001 83.2746 34.2001ZM80.4746 31.9C80.4746 30.6 79.7746 30 78.3746 30C76.9746 30 75.9746 30.6 75.3746 31.9H80.4746Z"
            fill="currentColor"
          ></path>
          <path
            d="M96.3746 34.2001H87.9746C87.8746 35.6001 88.5746 36.3001 90.1746 36.3001C90.9746 36.3001 91.7746 36.0001 92.4746 35.3001H95.8746C95.0746 36.4001 94.1746 37.3001 93.0746 38.0001C91.8746 38.7001 90.7746 39.1001 89.4746 39.1001C87.8746 39.1001 86.5746 38.5001 85.6746 37.4001C84.7746 36.2001 84.4746 34.8001 84.7746 33.2001C85.0746 31.6001 85.9746 30.1001 87.3746 29.0001C88.7746 27.8001 90.2746 27.2001 91.9746 27.2001C93.6746 27.2001 94.9746 27.8001 95.8746 29.0001C96.7746 30.2001 96.9746 31.6001 96.6746 33.3001C96.5746 33.6001 96.4746 33.9001 96.3746 34.2001ZM93.5746 31.9001C93.5746 30.6001 92.8746 30.0001 91.4746 30.0001C90.0746 30.0001 89.0746 30.6001 88.4746 31.9001H93.5746Z"
            fill="currentColor"
          ></path>
          <path
            d="M31.8751 35.5001C31.7751 35.5001 31.5751 35.5001 31.4751 35.4001L29.1751 33.8001C28.8751 33.6001 28.7751 33.1001 28.9751 32.8001C29.1751 32.5001 29.6751 32.4001 29.9751 32.6001L31.7751 33.8001L34.2751 31.2001C34.5751 30.9001 34.9751 30.9001 35.2751 31.2001C35.5751 31.5001 35.5751 31.9001 35.2751 32.2001L32.3751 35.3001C32.2751 35.4001 32.0751 35.5001 31.8751 35.5001Z"
            fill="currentColor"
          ></path>
          <path
            d="M21.175 38.8L17.375 29.7001L15.575 38.8H11.875L15.075 23.8H18.375L22.175 33.2001L23.975 23.8H27.675L24.475 38.8H21.175Z"
            fill="currentColor"
          ></path>
          <path
            d="M35.3746 37.3C33.9746 38.4 32.4746 39 30.8746 39C29.2746 39 28.0746 38.4 27.1746 37.3C26.2746 36.2 25.9746 34.8 26.2746 33.3C26.5746 31.7 27.4746 30.3 28.8746 29.2C30.2746 28 31.7746 27.5 33.3746 27.5C34.9746 27.5 36.1746 28.1 37.0746 29.2C37.9746 30.3 38.2746 31.7 37.8746 33.3C37.6746 34.8 36.7746 36.2 35.3746 37.3ZM35.9746 30C35.2746 29.1 34.3746 28.7 33.1746 28.7C31.9746 28.7 30.7746 29.2 29.7746 30.1C28.7746 31 28.0746 32.1 27.8746 33.3C27.5746 34.5 27.7746 35.6 28.4746 36.4C29.1746 37.3 30.0746 37.7 31.2746 37.7C32.5746 37.7 33.6746 37.2 34.6746 36.3C35.6746 35.4 36.2746 34.3 36.5746 33.1C36.7746 31.9 36.5746 30.9 35.9746 30Z"
            fill="currentColor"
          ></path>
          <path
            d="M49.6754 38.8001H46.5754L46.2754 31.5001L42.8754 38.8001H39.7754L38.7754 27.6001H42.0754L42.2754 34.6001L45.5754 27.6001H48.3754L48.7754 34.6001L51.9754 27.6001H55.4754L49.6754 38.8001Z"
            fill="currentColor"
          ></path>
          <path
            d="M0.0751953 32.4001H15.0752L15.4752 30.6001L0.0751953 32.4001Z"
            fill="currentColor"
          ></path>
          <path
            d="M4.0752 29.2001H15.7752L16.1752 27.5001L4.0752 29.2001Z"
            fill="currentColor"
          ></path>
          <path
            d="M7.77539 26.1001H16.4754L16.8754 24.6001L7.77539 26.1001Z"
            fill="currentColor"
          ></path>
          <path
            d="M51.4754 16.3001C50.4754 16.3001 49.5754 17.1001 49.5754 18.2001C49.5754 19.2001 50.3754 20.1001 51.4754 20.1001C52.5754 20.1001 53.3754 19.3001 53.3754 18.2001C53.3754 17.2001 52.5754 16.3001 51.4754 16.3001ZM51.4754 19.1001C50.9754 19.1001 50.5754 18.7001 50.5754 18.2001C50.5754 17.7001 50.9754 17.3001 51.4754 17.3001C51.9754 17.3001 52.3754 17.7001 52.3754 18.2001C52.4754 18.7001 51.9754 19.1001 51.4754 19.1001ZM65.4754 15.0001V17.0001C65.4754 17.5001 65.0754 17.9001 64.5754 17.9001H63.5754C63.3754 16.7001 62.3754 15.8001 61.1754 15.8001C59.9754 15.8001 58.8754 16.7001 58.7754 17.9001H53.8754C53.6754 16.7001 52.6754 15.8001 51.4754 15.8001C50.2754 15.8001 49.1754 16.7001 49.0754 17.9001H47.8754C47.3754 17.9001 46.9754 17.5001 46.9754 17.0001V15.0001H65.4754ZM61.2754 16.3001C60.2754 16.3001 59.3754 17.1001 59.3754 18.2001C59.3754 19.2001 60.1754 20.1001 61.2754 20.1001C62.2754 20.1001 63.1754 19.3001 63.1754 18.2001C63.0754 17.2001 62.2754 16.3001 61.2754 16.3001ZM61.2754 19.1001C60.7754 19.1001 60.3754 18.7001 60.3754 18.2001C60.3754 17.7001 60.7754 17.3001 61.2754 17.3001C61.7754 17.3001 62.1754 17.7001 62.1754 18.2001C62.1754 18.7001 61.7754 19.1001 61.2754 19.1001ZM65.1754 13.0001L61.6754 9.5001C61.4754 9.3001 61.1754 9.2001 60.8754 9.2001H59.0754V8.5001C59.0754 8.0001 58.6754 7.6001 58.1754 7.6001H47.8754C47.3754 7.6001 46.9754 8.0001 46.9754 8.5001V8.6001L43.3754 9.0001L49.7754 9.8001L43.2754 10.4001L49.7754 11.3001L43.2754 12.0001L46.9754 12.7001V14.5001H65.4754V13.8001C65.4754 13.5001 65.3754 13.2001 65.1754 13.0001ZM63.6754 13.1001H60.2754C60.1754 13.1001 60.1754 13.0001 60.1754 13.0001V10.4001C60.1754 10.3001 60.2754 10.3001 60.2754 10.3001H60.8754H60.9754L63.7754 12.9001C63.7754 12.9001 63.7754 13.1001 63.6754 13.1001Z"
            fill="currentColor"
          ></path>
          <path
            d="M69.4748 20.2001H41.9748C41.7748 20.2001 41.6748 20.1001 41.6748 19.9001C41.6748 19.7001 41.7748 19.6001 41.9748 19.6001H69.3748C69.5748 19.6001 69.6748 19.7001 69.6748 19.9001C69.7748 20.0001 69.5748 20.2001 69.4748 20.2001Z"
            fill="currentColor"
          ></path>
          <path
            d="M85.6754 42.2001H25.8754H22.7754C23.6754 45.8001 25.1754 49.2001 27.0754 52.2001C27.2754 52.5001 27.4754 52.8001 27.6754 53.1001C32.9754 60.8001 41.2754 66.3001 51.2754 67.6001C64.3754 69.3001 76.6754 63.3001 83.6754 53.1001C83.8754 52.8001 84.0754 52.5001 84.2754 52.2001C86.1754 49.2001 87.6754 45.8001 88.5754 42.2001H85.6754ZM39.1754 54.6001L37.4754 53.7001L35.7754 54.6001L36.0754 52.7001L34.6754 51.4001L36.5754 51.1001L37.3754 49.4001L38.1754 51.1001L40.0754 51.4001L38.6754 52.7001L39.1754 54.6001ZM53.2754 51.8001C52.8754 52.5001 52.2754 53.2001 51.5754 53.9001C50.9754 54.5001 50.2754 55.1001 49.4754 55.8001C49.1754 56.1001 48.7754 56.3001 48.3754 56.6001C48.0754 56.8001 47.7754 57.1001 47.2754 57.4001H52.5754L51.8754 60.7001H40.8754L41.5754 57.6001C42.1754 57.3001 42.6754 57.0001 43.0754 56.7001C43.5754 56.4001 44.0754 56.1001 44.4754 55.8001C45.4754 55.1001 46.3754 54.5001 47.1754 53.7001C47.4754 53.4001 47.7754 53.1001 48.0754 52.9001C48.3754 52.6001 48.6754 52.2001 48.9754 51.9001C49.6754 51.1001 50.0754 50.4001 50.1754 49.8001C50.3754 48.8001 49.9754 48.3001 48.9754 48.3001C48.3754 48.3001 47.7754 48.6001 47.3754 49.1001C47.0754 49.5001 46.7754 50.0001 46.6754 50.8001H42.8754C43.0754 50.0001 43.2754 49.4001 43.4754 48.9001C43.7754 48.3001 44.0754 47.7001 44.5754 47.2001C45.2754 46.4001 46.0754 45.8001 47.0754 45.4001C47.9754 45.0001 48.8754 44.8001 49.8754 44.8001C50.9754 44.8001 51.8754 45.0001 52.5754 45.5001C53.3754 46.0001 53.9754 46.7001 54.1754 47.6001C54.2754 48.2001 54.2754 48.8001 54.1754 49.4001C54.0754 50.3001 53.7754 51.0001 53.2754 51.8001ZM67.2754 60.8001H63.2754L64.5754 54.6001H59.4754L58.1754 60.8001H54.1754L57.4754 45.2001H61.4754L60.2754 51.1001H65.3754L66.5754 45.2001H70.5754L67.2754 60.8001ZM75.2754 54.6001L73.5754 53.7001L71.8754 54.6001L72.1754 52.7001L70.7754 51.4001L72.6754 51.1001L73.4754 49.4001L74.2754 51.1001L76.1754 51.4001L74.7754 52.7001L75.2754 54.6001Z"
            fill="currentColor"
          ></path>
        </svg>
      ),
    },
    {
      title: "30 ngày đổi",
      detail: "trả miễn phí",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 800 800"
          width="70"
          height="70"
          style={{ transform: "translateX(-7px)" }}
        >
          <path
            d="M369 0h61l36 5 34 7 30 9 26 10 26 12 22 12 20 13 18 13 16 13 8 7 10 9 21 21 9 11 8 9 14 19 10 15 10 17 12 22 9 20 11 29 8 28 6 27 5 33 1 8v60l-5 36-7 34-7 24-6 18-12 29-10 19-10 18-16 24-12 16-9 11-9 10-7 8-20 20-11 9-9 8-16 12-21 14-17 10-23 12-22 10-25 9-23 7-28 6-29 5-18 2h-57l-42-6-28-6-24-7-26-9-33-15-20-11-21-13-18-13-16-13-14-12-28-28-9-11-12-15-13-18-13-21-13-24-9-19-10-26-7-22-5-19-6-31-4-30v-63l5-34 5-26 7-26 9-26 11-26 15-29 15-24 13-18 13-16 9-11 32-32 11-9 15-12 20-14 18-11 18-10 27-13 32-12 29-8 29-6zm10 37l-29 3-24 4-28 7-29 10-21 9-16 8-17 9-24 16-16 12-13 11-10 9-23 23-18 22-12 17-12 19-10 18-11 23-11 29-8 28-5 24-3 20-2 26v34l3 31 5 29 8 30 9 25 10 23 13 25 12 19 12 17 13 16 9 11 26 26 11 9 15 12 14 10 21 13 24 13 18 8 24 9 19 6 25 6 25 4 19 2 17 1h22l28-2 32-5 26-6 33-11 23-10 24-12 18-11 16-11 12-9 11-9 10-9 8-7 15-15 9-11 9-10 11-15 12-18 10-17 10-19 11-26 10-30 6-24 5-29 2-20 1-20v-14l-1-22-4-31-6-29-8-27-9-24-12-26-13-23-16-24-10-13-12-14-7-8-21-21-11-9-13-11-17-12-19-12-18-10-23-11-26-10-23-7-31-7-20-3-24-2z"
            fill="#2B6B4F"
          ></path>
          <path
            d="M388 222h23l18 2 19 4 20 7 19 9 18 12 11 9 10 9 7 7 11 14 10 15 8 16 6 15 4 13 3 12 3 25v20l-4 28-5 18-6 15-8 16-10 16-9 11-12 13-11 10-17 12-14 8-15 7-21 7-20 4-20 2h-14l-20-2-18-4-16-5-15-6-18-10-14-10-10-9-8-7-10-11-10-13-11-19-8-17-6-18-4-17-2-15v-30l4-25 5-17 6-16 10-19 11-16 9-11 17-17 13-10 18-11 19-9 21-7 22-4zm14 46l-21 3-17 5-13 6-11 6-12 9-10 9-9 10-10 15-8 16 1 2 10-15 9-11 11-11 10-7 19-10 15-5 9-2 9-1h21l14 2 17 5 16 8 9 6 13 11 2 4-21 8-7 2 2 4 14 12 13 11 11 9 14 12 14 11 6 6h2l9-49 8-45v-3l-6 1-25 9-5-2-9-9-15-11-19-10-17-6-12-3-18-2zM280 400l-14 80-2 11v6l5-1 22-8 6-1 8 8 10 8 14 9 16 8 17 6 17 3 22 1 17-2 19-5 17-7 15-9 11-9 5-4 7-8 9-11 8-13 6-14-1-4-6 12-12 16-11 11-12 9-14 8-19 7-15 3-10 1h-12l-21-3-15-5-16-8-12-9-10-9v-3l25-9 2-1-2-4-11-9-15-13-11-9-26-22-8-7zm235 42l1 2z"
            fill="#2B6B4F"
          ></path>
          <path
            d="M364 350l8 2 4 2h10l8 3 1 4h5l1 5 3 1 2-4h2v-3l6-4 9-3h12l12 3v2l5 2 6 7 4 11 1 8v23l-2 10-3 7-3 9-2 4-3-1-1 5-2 1h-20l-4-3 1-3-12-3v6l-9 4-12-1-17 4-11-1-2-2-10-3-3-1v-2l-4-2-4-7-4-8 1-7 1-9-1-7-2-3-2-9 1-6 3-3 1-6h2l1-4 6-10 6-5h3v-2l2 1-1 2h2l1-3z"
            fill="#3D7B61"
          ></path>
          <path
            d="M176 524l5 1 11 19 8 12 10 13 12 14 14 14 11 9 16 12 20 12 23 11 19 7 18 5 14 3 25 3h36l25-3 25-6 35-12 23-11 16-10 11-8 14-12 12-12 18-22 8-13 7-13 3-1 12 5-2 5-7 12-11 15-8 10-12 13-13 13-11 9-10 8-15 10-21 12-20 9-30 10-24 5-26 3h-35l-25-3-28-6-21-7-21-9-22-12-18-12-14-11-13-12-16-16-9-11-11-15-8-13-11-20v-2z"
            fill="#2B6B4F"
          ></path>
          <path
            d="M307 112l4 1 11 14 14 18 13 16 12 16v2l-11 4h-5l-9-11-4-1-20 7v17l-5 3-10 4-11 8-1 1h-5l-9-9-7-8-5-1-10 5-6 4 3 6 14 19v3l-6 4-5 4-4-2-14-19-24-32-7-10 5-5 20-15 12-5h9l8 3 7 8 2 5v8l-2 6h11l6 4 13 14 5 2-1-5-1-45v-33l8-3zm2 25l1 27 7-1 9-4-2-4-13-18zm-74 28l-6 3-8 6 4 8 8 10 5-1 10-9 2-4-1-5-4-6-3-2z"
            fill="#2C6C50"
          ></path>
          <path
            d="M144 530l5 1 11 21 12 19 12 16 12 14 7 7 5 6 8 7 13 11 18 13 21 13 23 11 24 9 21 6 21 4 18 2 15 1h18l27-2 28-5 24-7 21-8 25-12 21-13 19-14 10-9 8-7 15-15 9-11 10-13 10-15 6-10 3-1 4 2-1 6-13 20-8 11-14 17-23 23h-2v2l-14 11-17 12-15 9-23 12-22 9-23 7-22 5-22 3-12 1h-38l-25-3-20-4-25-7-21-8-25-12-21-13-14-10-11-9-10-9-8-7-7-7-7-8-13-16-16-24-13-24-2-4v-3z"
            fill="#196541"
          ></path>
          <path
            d="M400 96l15 1 6 2 2 5 10 52h2l8-16 8-15 10-20 12 1 10 2-2 16-7 53-2 9-3 1-13-3 1-11 5-40-7 14-18 33-3 1-9-3-4-16-7-34h-1l-7 48-11-1-5-1v-8l9-65z"
            fill="#2C6C50"
          ></path>
          <path
            d="M431 355h8l10 3 7 6 5 10 2 12v23l-2 10-5 10-5 5-6 3-4 1h-15l-9-4-6-7-4-9-1-5v-33l4-12 8-9 7-3z"
            fill="#FDFDFD"
          ></path>
          <path
            d="M616 194l3 1 6 9 2 4-8 20-14 34 7-4 19-14 14-10 4 2 6 8 1 2-5 5-18 13-13 10-18 13-7 6-4-2-7-9v-6l14-34 7-18-19 14-18 13-5 2-9-11 6-7 14-10 16-12 19-14z"
            fill="#2C6B50"
          ></path>
          <path
            d="M149 425h16l9 4 8 7 6 12 5 19 2 8v4l-24 6-9 2v7l-1 1h-9l-1-5-12 2-14 3h-7l-6-23-1-6v-13l5-12 4-5 10-6 13-4zm4 16l-17 4-9 6-3 6v12l3 8 8-1 12-3-1-13 8-1 2 11 11-1 11-2 1-1-1-9-4-10-6-5-3-1z"
            fill="#2B6B4F"
          ></path>
          <path
            d="M620 392l74 9 3 1-1 16-2 1-21-3-11-1-1 14-1 17 31 4 1 1-1 15-5 1-73-9-1-1 1-12 1-4 21 2 12 2v-11l2-18 1-3-32-4-1-3 2-13zM130 341h16l14 2 10 4 9 8 5 11 1 4v11l-2 9-7 11-9 6-6 2-12 1-19-2-11-4-8-7-6-12-1-4v-12l4-13 5-7 10-6zm1 16l-8 3-5 6-2 5 1 9 4 6 8 5 11 2h20l6-3 5-6 1-2v-11l-4-6-5-4-11-3-9-1z"
            fill="#2C6C50"
          ></path>
          <path
            d="M362 355h11l8 2 7 4 6 7 1 3v13l-5 8-4 3 5 5 4 5 2 6-1 11-6 9-8 5-7 2h-17l-9-3-7-6-4-8v-5l1-1h16l6 7 9 1 5-3 2-3-1-9-3-3-14-2-2-2v-12l3-1 11-1 4-4v-9l-4-3h-9l-5 6h-17l-1-5 5-9 9-6z"
            fill="#FDFDFD"
          ></path>
          <path
            d="M681 311h3l7 34v12l-6 12-7 5-8 2h-9l-8-3-8-9-5-13-2-14-13 3-10 2h-5l-4-15 6-2zm-12 19l-18 4-1 3 3 14 4 6 4 3h8l6-4 3-5v-8l-3-13zM553 143l5 1 1 3 5 2 15 11 16 12-1 4-5 6-4-1-19-14-7-4-9 13-1 3 5 2 12 9 6 5-5 9-3 1-18-13-4-3h-2l-10 15v3l17 12 9 7-2 5-4 6-7-4-18-14-17-12 1-4 14-19 12-17 14-19z"
            fill="#2C6C50"
          ></path>
          <path
            d="M181 193l4 2 6 5-2 4-9 12v4l16 12 17 13 18 13-2 5-6 9-5-2-16-12-21-16-12-9-5 5-8 11-5-1-6-5 4-7 9-12 14-19z"
            fill="#2B6B4F"
          ></path>
          <path
            d="M362 370h9l5 4v9l-5 5-14 1 1 12 1 1 14 2 4 4 1 9-5 6-9 1-5-3-4-5h-16l-2 1 1-11-1-7-2-3-2-9 1-6 3-3 1-6 2 4h17z"
            fill="#3E7C62"
          ></path>
          <path
            d="M512 123l7 1 9 4-1 5-6 13-11 25-13 29-6-1-8-4-1-4 17-38z"
            fill="#2B6B50"
          ></path>
          <path
            d="M607 468l17 6 38 14 18 7-1 8-3 8-5-1-51-19-18-7 1-6 3-9zM122 295l36 12 37 13 1 4-4 12-7-1-48-17-19-7-1-4 4-11z"
            fill="#2B6B4F"
          ></path>
          <path
            d="M431 370h7l4 4 2 10v25l-2 10-5 5-7-1-4-5-1-3v-36l3-7z"
            fill="#3E7C62"
          ></path>
          <path
            d="M100 349l2 1-2 12-5 5-2 1 1 5 4 5v15l-5-3-7-11-1-3v-12l3-5 8-7z"
            fill="#1A6642"
          ></path>
          <path
            d="M294 87h7l5 2 3 4-1 7-6 8-5 2-5-1-1-5 4-4v-3l-9-2-1-4 1-2zM570 139l10 1 8 6 3 5 4 13 1 3-5-2-8-7-2-5-1-4-12-1-8-5 1-3z"
            fill="#2D6D51"
          ></path>
          <path
            d="M85 332l5 3 4 6 1 6-2 4-4 1-2-1-1-5-3-1-2 5-5 1v-10l4-6z"
            fill="#196641"
          ></path>
          <path
            d="M687 500l4 1 7 12-1 5-4 13-3-3-4-10-2-3 1-9z"
            fill="#1A6642"
          ></path>
          <path
            d="M581 126l5 1 5 5 4 6h8l1 5-5 3h-6l-7-8-2-3h-7l-2-4 4-4z"
            fill="#296B4E"
          ></path>
          <path
            d="M350 170h6l5 7v2l-11 4h-5l-2-6h2l1-4h2v-2z"
            fill="#186540"
          ></path>
          <path
            d="M100 349l2 1-2 12-5 5-3-4-3-2-2 1 1-3 8-7z"
            fill="#2E6D52"
          ></path>
          <path
            d="M466 175l1 2 3-1v4h2v6l-3 1-13-3v-2l5-3h2v-2h3z"
            fill="#186540"
          ></path>
          <path d="M692 402h5l-1 16h-3l-3-1v-2l-2-1 3-9z" fill="#196541"></path>
          <path d="M566 192l4 1 2 3-6 9-5-2-1-5 5-5z" fill="#186541"></path>
          <path d="M181 441h4l4 10-1 4h-3l-3-1-3-9z" fill="#17643F"></path>
          <path
            d="M548 221l5 2 3 3-2 5h-2v-2h-2l-1 2v-2l-4-1-1-4zM432 173l5 1 1 5-4 2-6-2-1-3h2v-2z"
            fill="#186540"
          ></path>
          <path d="M224 256l5 1 2 1-2 5-2 3h-3l-1 2v-10z" fill="#186541"></path>
          <path
            d="M647 242h4l2 3 2 1v2l-5 2h-4v-2h-2l2-4z"
            fill="#15643E"
          ></path>
          <path d="M461 374l2 3v4h2l-1 30-2 4v-29z" fill="#3E7C62"></path>
          <path d="M400 168l1 2 5 1v5l-9-1v-5z" fill="#196541"></path>
          <path d="M581 126h4l-1 3-3 3h3v2l-7 1-2-4 4-4z" fill="#2D6D51"></path>
          <path d="M689 458h2v8l-5 1-2-2-2-1 1-3z" fill="#1F6846"></path>
          <path d="M156 489h6v5l-1 1h-9v-4z" fill="#1D6845"></path>
          <path d="M672 493l6 1 2 1v4l-7 1-2-2h2v-2h-2z" fill="#17643F"></path>
          <path
            d="M598 138h5l1 5-3 2-5-1 1-5zM208 570l4 1 5 6v2l-6-1-3-3-1-4z"
            fill="#1C6744"
          ></path>
          <path d="M606 472h1l1 8-2 4h-4l1-6z" fill="#1B6643"></path>
          <path d="M252 225h6l2 2v3l-6 2-2-4z" fill="#1B6642"></path>
          <path d="M149 242h5l2 4v3l-5-1z" fill="#196541"></path>
          <path d="M201 561l6 4 1 3h-6v-4l-3-1z" fill="#186540"></path>
          <path d="M450 356l3 1v2l3 1 2 7-5-5-6-4z" fill="#3E7C62"></path>
          <path d="M122 297l4 1v2h-2l-1 3h-3v-5z" fill="#1B6643"></path>
          <path d="M593 172h2l-1 4-4 3-2-5z" fill="#1D6845"></path>
        </svg>
      ),
    },
    {
      title: "Thương hiệu",
      detail: "uy tín toàn cầu",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="70"
          height="68"
          viewBox="0 0 70 68"
          fill="none"
          style={{ transform: "translateX(-6px)" }}
        >
          <path
            d="M53.7248 30.4L59.0248 26.2L58.6248 25H51.8248L52.3248 26.3L53.7248 26.2L54.4248 28.2L53.2248 29.1L53.7248 30.4ZM57.1248 26.1L55.2248 27.6L54.7248 26.2L57.1248 26.1ZM16.4248 35.5L15.0248 35.1V33L16.4248 32.6V31.2L10.0248 33.4V34.7L16.4248 36.9V35.5ZM11.7248 34L14.0248 33.3V34.8L11.7248 34ZM35.1248 0C16.3248 0 0.924805 15.3 0.924805 34C0.924805 52.7 16.3248 68 35.1248 68C54.0248 68 69.3248 52.7 69.3248 34C69.4248 15.3 54.0248 0 35.1248 0ZM35.1248 64.2C18.4248 64.2 4.7248 50.6 4.7248 34C4.7248 17.4 18.4248 3.8 35.1248 3.8C51.9248 3.8 65.6248 17.3 65.6248 34C65.6248 50.6 51.9248 64.2 35.1248 64.2ZM35.1248 5C19.1248 5 6.0248 18 6.0248 34C6.0248 50 19.1248 62.9 35.2248 62.9C51.3248 62.9 64.4248 49.9 64.4248 34C64.3248 18 51.2248 5 35.1248 5ZM35.1248 62.4C19.3248 62.4 6.5248 49.7 6.5248 34C6.5248 18.3 19.3248 5.5 35.1248 5.5C50.9248 5.5 63.8248 18.3 63.8248 34C63.8248 49.7 50.9248 62.4 35.1248 62.4ZM17.6248 40.8L15.1248 41.6L14.3248 39.1L16.8248 38.3L16.4248 37.1L10.3248 39L10.7248 40.2L13.3248 39.4L14.1248 41.9L11.5248 42.7L11.9248 43.9L18.0248 42L17.6248 40.8ZM8.2248 34.3V35.7L9.3248 34.5V33.4L8.2248 34.3ZM16.8248 29.7L12.7248 28.4L17.6248 27.2L18.0248 26L11.9248 24.1L11.5248 25.3L15.6248 26.6L10.7248 27.8L10.3248 29L16.4248 30.9L16.8248 29.7ZM15.1248 23.2L16.2248 24C16.8248 24.5 17.5248 24.6 18.2248 24.5C18.9248 24.4 19.5248 24 19.9248 23.4C20.3248 22.9 20.5248 22.4 20.6248 22C20.7248 21.6 20.7248 21.2 20.6248 20.9L18.6248 19.5L17.1248 21.6L17.8248 22.1L18.5248 21.1L19.5248 21.8C19.5248 21.9 19.5248 22.1 19.5248 22.3C19.4248 22.5 19.3248 22.7 19.2248 22.9C19.0248 23.2 18.6248 23.4 18.3248 23.4C17.9248 23.4 17.5248 23.3 17.1248 23L16.0248 22.2C15.6248 21.9 15.4248 21.6 15.3248 21.2C15.2248 20.8 15.3248 20.5 15.5248 20.2C15.7248 19.9 16.0248 19.7 16.2248 19.7C16.5248 19.6 16.7248 19.7 17.0248 19.9L17.7248 18.9C17.2248 18.5 16.7248 18.4 16.1248 18.5C15.6248 18.6 15.1248 19 14.6248 19.6C14.2248 20.2 14.0248 20.9 14.1248 21.5C14.0248 22.1 14.4248 22.7 15.1248 23.2ZM21.7248 17.2C22.1248 17.9 22.7248 18.3 23.3248 18.4C24.0248 18.6 24.6248 18.4 25.3248 18C25.9248 17.6 26.3248 17.1 26.5248 16.6C26.7248 16 26.5248 15.5 26.2248 14.9L25.1248 15.6C25.3248 16 25.4248 16.3 25.4248 16.5C25.3248 16.8 25.2248 17 24.8248 17.2C24.5248 17.4 24.1248 17.5 23.7248 17.3C23.3248 17.2 23.0248 16.9 22.8248 16.5L22.1248 15.4C21.8248 15 21.7248 14.6 21.7248 14.2C21.7248 13.8 21.9248 13.5 22.2248 13.3C22.6248 13.1 22.9248 13 23.1248 13.1C23.4248 13.2 23.6248 13.4 23.8248 13.7L24.9248 13C24.5248 12.4 24.1248 12.1 23.5248 12C22.9248 11.9 22.3248 12.1 21.6248 12.5C21.0248 12.9 20.6248 13.4 20.5248 14.1C20.4248 14.8 20.5248 15.4 20.9248 16.1L21.7248 17.2ZM29.0248 16.2L28.3248 13.6L30.8248 12.9L31.5248 15.5L32.7248 15.2L31.1248 9L29.9248 9.3L30.6248 12L28.1248 12.7L27.3248 10L26.1248 10.3L27.8248 16.5L29.0248 16.2ZM33.7248 15.3L35.0248 15.2L34.7248 8.8L33.4248 8.9L33.7248 15.3ZM35.7248 7H34.3248L33.5248 8.2H34.6248L35.7248 7ZM38.0248 11L39.8248 15.7L41.1248 15.9L42.2248 9.6L40.9248 9.4L40.1248 13.7L38.4248 9L37.1248 8.8L36.0248 15.1L37.3248 15.3L38.0248 11ZM42.9248 16.9L44.2248 14.6L46.5248 15.9L45.2248 18.2L46.3248 18.8L49.4248 13.2L48.3248 12.6L47.0248 15L44.7248 13.7L46.0248 11.3L44.9248 10.7L41.8248 16.3L42.9248 16.9ZM49.3248 21.7L51.4248 20.1L53.0248 22.2L50.9248 23.8L51.7248 24.8L56.8248 21L56.0248 20L53.8248 21.7L52.2248 19.6L54.4248 17.9L53.6248 16.9L48.5248 20.7L49.3248 21.7ZM61.0248 25.8C60.9248 25.8 60.7248 25.9 60.6248 25.8C60.5248 25.7 60.4248 25.7 60.4248 25.6C60.3248 25.5 60.3248 25.2 60.4248 24.9C60.4248 24.6 60.4248 24.4 60.4248 24.2C60.3248 24 60.1248 23.8 59.9248 23.7C59.6248 23.6 59.4248 23.6 59.1248 23.7L59.2248 24.4C59.3248 24.4 59.4248 24.4 59.6248 24.4C59.7248 24.4 59.8248 24.5 59.8248 24.6C59.9248 24.7 59.9248 25 59.8248 25.3C59.8248 25.6 59.8248 25.8 59.9248 26C60.0248 26.3 60.2248 26.4 60.4248 26.5C60.6248 26.6 60.9248 26.6 61.2248 26.5L61.0248 25.8ZM56.0248 34.4L60.2248 31.6L60.1248 30.3L53.7248 30.6L53.8248 31.9L58.1248 31.7L53.9248 34.5L54.0248 35.8L60.4248 35.5L60.3248 34.2L56.0248 34.4ZM57.6248 37.4L56.4248 37C55.6248 36.8 55.0248 36.9 54.4248 37.2C53.8248 37.6 53.4248 38.1 53.2248 38.9C53.0248 39.5 53.0248 40 53.1248 40.5C53.2248 40.9 53.3248 41.3 53.5248 41.5L55.9248 42.1L56.6248 39.6L55.7248 39.4L55.4248 40.6L54.2248 40.3C54.1248 40.2 54.1248 40 54.1248 39.8C54.1248 39.6 54.1248 39.4 54.2248 39.1C54.3248 38.7 54.5248 38.4 54.9248 38.3C55.3248 38.1 55.7248 38.1 56.1248 38.3L57.4248 38.7C57.9248 38.8 58.2248 39 58.4248 39.4C58.6248 39.7 58.7248 40.1 58.6248 40.4C58.5248 40.8 58.3248 41 58.1248 41.2C57.9248 41.3 57.6248 41.4 57.3248 41.3L56.9248 42.4C57.5248 42.6 58.0248 42.5 58.5248 42.2C59.0248 41.9 59.3248 41.4 59.5248 40.6C59.7248 39.9 59.6248 39.2 59.3248 38.6C58.9248 38 58.4248 37.6 57.6248 37.4ZM35.1248 19C26.9248 19 20.1248 25.7 20.1248 34C20.1248 36.4 20.7248 38.7 21.7248 40.7C23.2248 40.1 26.4248 38.7 27.6248 37.6C29.2248 36.1 30.0248 35.6 30.0248 33.9C30.0248 32.1 30.1248 31.5 31.0248 30.3C31.9248 29 32.5248 29.4 33.3248 27.9C34.1248 26.4 34.5248 25.8 34.3248 24.9C34.1248 24 34.1248 23.8 34.2248 23.5C34.2248 23.2 34.8248 22.6 35.5248 22.6C36.2248 22.6 36.9248 23.9 37.2248 25.4C37.5248 26.9 36.3248 29 36.1248 29.9C35.8248 30.8 35.5248 31 35.6248 31.3C35.7248 31.7 39.5248 30.8 40.8248 30.7C42.1248 30.6 43.2248 30.7 43.5248 32C44.0248 33.3 42.9248 34 42.9248 34C42.9248 34 43.8248 33.8 44.1248 34.9C44.5248 36.4 44.0248 36.3 43.6248 37.1C43.6248 37.1 44.3248 37.2 44.5248 38.1C44.7248 39 44.1248 39.5 43.9248 39.8C43.7248 40.1 43.7248 40.2 43.7248 40.2C43.7248 40.2 44.4248 40.1 44.6248 41.1C44.8248 42.2 42.3248 43.6 40.5248 44.6C38.6248 45.6 35.4248 45.1 33.8248 45.3C32.1248 45.5 29.8248 46.8 29.8248 46.8L28.6248 47.6C30.6248 48.6 32.8248 49.2 35.2248 49.2C43.4248 49.2 50.2248 42.5 50.2248 34.2C50.1248 25.7 43.4248 19 35.1248 19ZM21.9248 41C21.8248 40.9 21.8248 40.7 21.7248 40.6C21.8248 40.8 21.9248 40.9 21.9248 41ZM22.8248 42.4C23.9248 44 25.2248 45.3 26.8248 46.4C25.2248 45.3 23.8248 44 22.8248 42.4ZM28.5248 47.4C28.4248 47.3 28.2248 47.3 28.1248 47.2C28.2248 47.3 28.4248 47.4 28.5248 47.4ZM42.0248 55.2L41.3248 54L40.6248 55.2L39.3248 55.5L40.2248 56.5L40.1248 57.9L41.4248 57.3L42.7248 57.9L42.6248 56.5L43.5248 55.5L42.0248 55.2ZM51.0248 49.6L50.3248 48.3L49.6248 49.6L48.2248 49.9L49.2248 51L49.0248 52.4L50.3248 51.8L51.6248 52.4L51.5248 51L52.5248 49.9L51.0248 49.6ZM19.7248 49.1L19.0248 47.8L18.3248 49.1L16.9248 49.4L17.9248 50.5L17.7248 51.9L19.0248 51.3L20.3248 51.9L20.1248 50.5L21.1248 49.4L19.7248 49.1ZM29.6248 54.7L28.9248 53.5L28.2248 54.7L26.8248 55L27.7248 56L27.6248 57.4L28.8248 56.8L30.1248 57.4L30.0248 56L30.9248 55L29.6248 54.7Z"
            fill="currentColor"
          ></path>
        </svg>
      ),
    },
  ];

  return (
    <footer className="home2-footer" id="home2-footer">
      <div className="home2-footer__benefits">
        <div className="home2-shell home2-footer__benefits-inner">
          {benefits.map((benefit) => (
            <div className="home2-footer__benefit" key={benefit.title}>
              <span className="home2-footer__benefit-icon">{benefit.icon}</span>
              <span>
                {benefit.title}
                <br />
                {benefit.detail}
              </span>
            </div>
          ))}
          <a className="home2-footer__contact" href="tel:18006324">
            <span className="home2-footer__contact-label">
              <b aria-hidden="true">?</b> HOTLINE CSKH
            </span>
            <strong>1800 6324</strong>
          </a>
          <a className="home2-footer__contact" href="#home2-footer">
            <span className="home2-footer__contact-label">
              <b aria-hidden="true">
                <img
                  width="14"
                  height="12"
                  src="https://img.icons8.com/ios-filled/50/ffffff/marker.png"
                  alt="marker"
                />
              </b>{" "}
              TÌM CHI NHÁNH
            </span>
            <strong>Hệ thống HOOGI</strong>
          </a>
        </div>
      </div>

      <div className="home2-footer__main">
        <div className="home2-shell home2-footer__columns">
          <section className="home2-footer__column">
            <h2>HỖ TRỢ KHÁCH HÀNG</h2>
            <a className="home2-footer__hotline" href="tel:0382229999">
              Hotline: 0382 229 999
            </a>
            <span>(Miễn phí, 08-22h kể cả T7, CN)</span>
            <a href="#home2-footer">Các câu hỏi thường gặp</a>
            <Link to="/user/contact">Gửi yêu cầu hỗ trợ</Link>
            <a href="#home2-footer">Hướng dẫn đặt hàng</a>
            <a href="#home2-footer">Phương thức thanh toán</a>
            <a href="#home2-footer">Phương thức vận chuyển</a>
            <a href="#home2-footer">Chính sách đổi trả</a>
          </section>

          <section className="home2-footer__column">
            <h2>VỀ HOOGI.VN</h2>
            <a href="#home2-footer">Giới thiệu HOOGI.vn</a>
            <a href="#home2-footer">Chính sách bảo mật</a>
            <a href="#home2-footer">Điều khoản sử dụng</a>
            <Link to="/user/blog">HOOGI cẩm nang</Link>
            <a href="#home2-footer">Tuyển dụng</a>
            <Link to="/user/contact">Liên hệ</Link>
          </section>

          <section className="home2-footer__column home2-footer__column--partners">
            <h2>HỢP TÁC &amp; LIÊN KẾT</h2>
            <a href="/user/clinic-services">HOOGI Clinic</a>
            <a href="#home2-clinic">DermaHair</a>
            <div className="home2-footer__socials" aria-label="Mạng xã hội">
              <a href="https://www.facebook.com/" aria-label="Facebook">
                <img
                  width="36"
                  height="36"
                  src="https://img.icons8.com/color/48/facebook.png"
                  alt="facebook"
                />
              </a>
              <a href="https://www.instagram.com/" aria-label="Instagram">
                <img
                  width="36"
                  height="36"
                  src="https://img.icons8.com/3d-fluency/94/instagram-new--v1.png"
                  alt="instagram-new--v1"
                />
              </a>
              <a href="https://www.tiktok.com/" aria-label="TikTok">
                <img
                  width="36"
                  height="36"
                  src="https://img.icons8.com/color/48/tiktok--v1.png"
                  alt="tiktok--v1"
                />
              </a>
            </div>
            <h2 className="home2-footer__payment-title">THANH TOÁN</h2>
            <div
              className="home2-footer__payments"
              aria-label="Phương thức thanh toán"
            >
              <span className="home2-footer__payment home2-footer__payment--master">
                <svg
                  width="46"
                  height="29"
                  viewBox="0 0 46 29"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g clipPath="url(#clip0_27096_24241)">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M3.634.608h39.3c1.4 0 2.5 1.1 2.5 2.5v22.2c0 1.4-1.1 2.5-2.5 2.5h-39.3c-1.4 0-2.5-1.1-2.5-2.5v-22.2c0-1.4 1.1-2.5 2.5-2.5z"
                      fill="#fff"
                    ></path>
                    <path
                      d="M42.833 28.208h-39.2c-1.6 0-2.9-1.3-2.9-2.9v-22.2c0-1.6 1.3-2.9 2.9-2.9h39.3c1.5 0 2.8 1.3 2.8 2.9v22.2c0 1.6-1.3 2.9-2.9 2.9zm-39.2-27.2c-1.1 0-2 .9-2 2.1v22.2c0 1.1.9 2.1 2 2.1h39.3c1.1 0 2-.9 2-2.1v-22.2c0-1.1-.9-2.1-2-2.1h-39.3z"
                      fill="#fff"
                    ></path>
                    <path
                      d="M29.133 23.608a9.4 9.4 0 100-18.8 9.4 9.4 0 100 18.8z"
                      fill="#F79F1A"
                    ></path>
                    <path
                      opacity="0.8"
                      d="M17.334 23.608a9.4 9.4 0 100-18.8 9.4 9.4 0 100 18.8z"
                      fill="#EA001B"
                    ></path>
                  </g>
                  <defs>
                    <clipPath id="clip0_27096_24241">
                      <path
                        fill="#fff"
                        transform="translate(.733 .208)"
                        d="M0 0H45V28H0z"
                      ></path>
                    </clipPath>
                  </defs>
                </svg>
              </span>
              <span className="home2-footer__payment home2-footer__payment--atm">
                <svg
                  width="46"
                  height="29"
                  viewBox="0 0 46 29"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g clipPath="url(#clip0_27096_24248)">
                    <g clipPath="url(#clip1_27096_24248)">
                      <path
                        d="M43.734.208h-40.7c-1.2 0-2.1 1-2.1 2.2v23.5c0 1.2.9 2.3 2.1 2.3h40.7c1.1 0 2.1-1 2.1-2.2v-23.6c.1-1.2-.9-2.2-2.1-2.2z"
                        fill="#fff"
                      ></path>
                      <path
                        d="M16.134 24.808l-.6-1.6h-3.3l-.6 1.6h-3l3.8-9h3l3.9 9h-3.2zM26.834 18.108h-2.6v6.7h-3v-6.7h-2.6v-2.3h8.2v2.3zM35.434 24.808v-4.1l-1.9 3.3h-1.4l-2-3.2v3.9h-2.7v-9h2.5l2.9 4.8 2.8-4.8h2.5v9h-2.7v.1zM44.034 3.508h-41.2v7.7h41.2v-7.7z"
                        fill="#008F5D"
                      ></path>
                    </g>
                  </g>
                  <defs>
                    <clipPath id="clip0_27096_24248">
                      <path
                        fill="#fff"
                        transform="translate(.934 .208)"
                        d="M0 0H45V28H0z"
                      ></path>
                    </clipPath>
                    <clipPath id="clip1_27096_24248">
                      <path
                        fill="#fff"
                        transform="translate(.934 .208)"
                        d="M0 0H45V28H0z"
                      ></path>
                    </clipPath>
                  </defs>
                </svg>
              </span>
              <span className="home2-footer__payment home2-footer__payment--visa">
                <svg
                  width="46"
                  height="29"
                  viewBox="0 0 46 29"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g clipPath="url(#clip0_27096_24256)">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M3.034.608h39.3c1.4 0 2.5 1.1 2.5 2.5v22.2c0 1.4-1.1 2.5-2.5 2.5h-39.3c-1.4 0-2.5-1.1-2.5-2.5v-22.2c0-1.4 1.1-2.5 2.5-2.5z"
                      fill="#fff"
                    ></path>
                    <path
                      d="M42.234 28.208h-39.2c-1.6 0-2.9-1.3-2.9-2.9v-22.2c0-1.6 1.3-2.9 2.9-2.9h39.3c1.5 0 2.8 1.3 2.8 2.9v22.2c0 1.6-1.3 2.9-2.9 2.9zm-39.2-27.2c-1.1 0-2 .9-2 2.1v22.2c0 1.1.9 2.1 2 2.1h39.3c1.1 0 2-.9 2-2.1v-22.2c0-1.1-.9-2.1-2-2.1h-39.3z"
                      fill="#fff"
                    ></path>
                    <path
                      d="M20.134 20.108h-3.1l1.9-11.8h3.1l-1.9 11.8zm-5.6-11.8l-2.9 8.1-.3-1.7-1-5.3s-.1-1.1-1.5-1.1h-4.9l-.1.2s1.5.3 3.2 1.3l2.7 10.2h3.2l4.9-11.8-3.3.1zm24.1 11.8h2.8l-2.5-11.8h-2.5c-1.1 0-1.4.9-1.4.9l-4.6 10.9h3.2l.6-1.7h3.9l.5 1.7zm-3.4-4.2l1.6-4.4.9 4.4h-2.5zm-4.5-4.7l.4-2.6s-1.3-.5-2.8-.5c-1.5 0-5.1.7-5.1 3.9 0 3 4.2 3.1 4.2 4.7s-3.8 1.3-5.1.3l-.5 2.6s1.4.7 3.5.7 5.2-1.1 5.2-4c0-3.1-4.3-3.3-4.3-4.7.2-1.3 3.2-1.2 4.5-.4z"
                      fill="#06C"
                    ></path>
                    <path
                      d="M11.234 14.708l-1-5.3s-.1-1.1-1.5-1.1h-4.8l-.1.2s2.3.5 4.5 2.3c2.2 1.7 2.9 3.9 2.9 3.9z"
                      fill="#E6A540"
                    ></path>
                  </g>
                  <defs>
                    <clipPath id="clip0_27096_24256">
                      <path
                        fill="#fff"
                        transform="translate(.134 .208)"
                        d="M0 0H45V28H0z"
                      ></path>
                    </clipPath>
                  </defs>
                </svg>
              </span>
            </div>
          </section>

          <section className="home2-footer__column home2-footer__column--newsletter">
            <h2>CẬP NHẬT THÔNG TIN KHUYẾN MÃI</h2>
            <form
              className="home2-footer__subscribe"
              onSubmit={(event) => event.preventDefault()}
            >
              <input
                type="email"
                aria-label="Email của bạn"
                placeholder="Email của bạn"
              />
              <button type="submit">Đăng ký</button>
            </form>
            <div className="home2-footer__apps">
              <Link to="/" aria-label="HOOGI Cosmetic">
                <img
                  src="/frontend/img/logo-hogi-1.png"
                  alt="HOOGI Cosmetic"
                  loading="lazy"
                />
              </Link>
              <div>
                <a href="#home2-footer">
                  <span aria-hidden="true">
                    <img
                      width="24"
                      height="24"
                      src="https://img.icons8.com/3d-fluency/94/app-store-ios.png"
                      alt="app-store-ios"
                    />
                  </span>
                  App Store
                </a>
                <a href="#home2-footer">
                  <span aria-hidden="true">
                    <img
                      width="22"
                      height="22"
                      src="https://img.icons8.com/external-tal-revivo-color-tal-revivo/24/external-square-play-button-for-android-application-store-logo-color-tal-revivo.png"
                      alt="external-square-play-button-for-android-application-store-logo-color-tal-revivo"
                    />
                  </span>
                  Google play
                </a>
              </div>
            </div>
          </section>
        </div>

        <div className="home2-shell home2-footer__brands">
          <span className="home2-footer__brand-seal">
            H<span>H</span>
          </span>
          <span className="home2-footer__brand-derma">
            <svg
              width="50"
              height="55"
              viewBox="0 0 50 55"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <g clipPath="url(#clip0_27096_25330)" fill="#fff">
                <path d="M23.32 9.064l-.307.46-3.876 5.727 1.24-1.808-.532.78-.486.72-.222.308-.009.017v-.021a11.74 11.74 0 00-1.437 9.73l.009-.044.017.039.038.094-.055-.098a17.315 17.315 0 001.957 3.666l.192.282.102.132c.14.192.286.38.435.567l-.034-.056.051.064.205-.221.469-.486.354-.367.383-.38.674-.66.102-.103.406-.37-.508.473-1.057 1.04-1.028 1.07 4.302-4.093-.132-.337-.06-.221-.042-.12-.043-.354v-.366l.043-.354.102-.324v-.013l.132-.337.133-.426.162-.572.042-.204.192-.793.145-.776.043-.248.072-.511.073-.512.012-.247.073-.746v-.03l.03-.72.013-.308V15.92l-.03-.673-.013-.307.072.175.252.528.132.354.145.38.145.498.073.248.132.613.042.163.103.69v.073l.06.746v.823l-.06.776v.012l-.103.734v.043l-.162.673-.012.09-.175.588-.043.162-.192.486-.09.247-.161.354-.162.367.456-.367.384-.354.277-.247.456-.486.145-.162.499-.588.072-.09.5-.674.03-.042.468-.733.013-.013.41-.776.012-.013.354-.763.013-.043.294-.746.03-.073.221-.69.043-.162.145-.614.06-.247.09-.5.059-.379.043-.354.06-.528v-.175l.03-.72-.03-.879-.073-.895-.175-1.13-.222-1.13-.277-1.13-.102-.337-.222-.72-.013-.043-.251-.703-.145-.38-.44-1.057-.042-.102-.222-.47-.217-.468-.542-1.028-.6-.98-.632-.956-.69-.925-.06-.09-.674-.805.12.806v.09l.059.745v.175l.013.644-.013.307-.03.512-.06.469-.042.353-.132.674-.013.132-.205.806-.042.102-.222.674-.145.38-.162.379-.324.703-.03.043-.397.72-.234.337-.004.017zm-2.26 3.386l-.593.861.9-1.313.895-1.343-.443.665-.456.673-.307.457h.004z"></path>
                <path d="M42.02 19.843l-.03-.589-.03-.294-.072-.674-.03-.191-.119-.764-.03-.09-.175-.835-.012-.03-.222-.776-.043-.144-.234-.644-.09-.277-.204-.486-.175-.41-.145-.324-.277-.541-.073-.145-.383-.661-.013-.03-.367-.588-.162-.235-.252-.337-.324-.439-.06-.09-.558-.673-.294-.307-.367-.396-.618-.589-.073-.09-.75-.63-.337-.248-.426-.337-.806-.541-.145-.09-.69-.396-.866-.456-.205-.09-.674-.294-.908-.337-.925-.294.132.294.107.248c-.086-.184-.17-.371-.256-.555l1.965 5.765c-.2-.955-.456-1.898-.767-2.823l.051.15.205.63.03.09.162.588.102.397.072.307.145.673.12.09.601.44.384.336.277.234.601.589.03.03.601.66.12.145.426.542.222.324.277.41.277.485.162.277.324.644.072.145.337.776.013.03.277.836.03.09.205.762.042.192.133.674.042.294.073.588.03.38.03.499v.878l-.03.559-.03.324-.09.63-.03.248-.132.703-.042.162-.205.793-.013.06-.294.836-.013.03-.324.775-.06.133-.337.66-.132.222-.307.542-.221.324-.278.41-.336.425-.205.265-.486.528-.102.133-.632.614-.03.03-.643.54-.252.193-.456.337-.098.076.085-.08a35.733 35.733 0 00-5.215 5.035l.145-.141-.042.055-.09.103.955-.103.968-.162.938-.204.938-.265.516-.174.397-.145.895-.367.764-.38.119-.042.836-.486.515-.324.307-.192.794-.572.072-.06.674-.558.264-.247.44-.41.353-.353.324-.337.162-.192.47-.541.03-.03.468-.614.102-.132.354-.529.192-.264.252-.427.234-.409.162-.324.295-.541.09-.222.306-.661.043-.132.294-.776v-.03l.264-.836.03-.06.192-.792.043-.162.132-.704.043-.247.072-.631.043-.324.042-.559.03-.409v-.469l.013-.499-.03-.38h.009zM30.688 6.438l.175.499a33.778 33.778 0 00-.32-.844l.115.255.03.09zm-.38-.938l.078.205c-.052-.128-.107-.252-.163-.38l.039.09.043.09.004-.005zM18.323 29.466l.106-.06-.072-.102-.427-.644-.119-.205-.337-.571-.162-.294-.252-.5-.191-.396-.192-.409-.222-.512-.132-.324-.162-.614-.043-.174-.145-.764-.013-.042-.102-.806-.013-.12-.06-.703v-.823l.013-.426.03-.38.06-.588.03-.235.132-.746.013-.06.192-.792.03-.12.221-.673.103-.277.174-.487.222-.468.132-.278.337-.66.043-.06.426-.704.102-.145.619-.895.383-.571 1.1-1.612.235-.337.341-.528.422-.631.248-.367.469-.704L22.3 8l.013-.03.336-.601.043-.073.235-.499.09-.204.131-.324.145-.38.03-.102.132-.427.073-.221.03-.145.072-.324.073-.277h-.018V4.4l-.925.273-.925.324-.384.145-.528.222-.883.426-.145.102-.704.38-.498.324-.325.205-.673.498-.103.073-.733.601-.03.03-.72.66-.674.704-.631.733-.588.793-.235.337-.307.47-.499.835-.439.878-.396.896-.06.145-.252.703-.03.06-.204.66-.073.278-.12.469-.119.486-.06.277-.119.674-.012.119-.09.793-.013.06-.042.746-.013.234v.968l.03.426.03.559.03.264.089.704.013.12.145.805v.043l.191.763.03.175.192.614.103.324.174.511.145.41.175.396.222.499.145.294.294.571.12.205.366.644.073.102.251.38.222.324.06.09.336.455.192.248.205.221.426.512.026-.026 2.89-2.144.014-.004z"></path>
                <path d="M30.794 30.924l.115-.094.41-.307.264-.192.63-.541.602-.601.367-.41.192-.221.277-.354.234-.307.205-.324.252-.38.162-.277.264-.456.12-.247.234-.5.09-.234.221-.558.072-.205.175-.588.06-.222.145-.601.03-.222.102-.614.03-.222.06-.613v-.248l.013-.588-.013-.277-.013-.559-.043-.337-.06-.498-.072-.397-.072-.426-.133-.47-.09-.353-.174-.542-.09-.247-.264-.644-.06-.132-.383-.746.132.746.013.132.072.644.013.247.03.542v.354l-.013.469-.013.426-.03.396-.042.5-.06.336-.09.559-.06.277-.144.588-.073.248-.174.613-.09.222-.222.614-.102.222-.264.601-.103.222-.307.588-.132.205-.337.558-.162.235-.354.499-.204.247-.354.456-.252.277-.354.38-.337.324-.307.307-.426.354-.264.221-.486.41-.035.03-1.539 1.304-.354.307-.072.064-1.603 1.403-1.983 1.82-1.936 1.86h-.017.017l.763.293.776.235.794.221.805.163.128-.141 5.876-5.824h.017zM26.522 26.37l-4.302 3.701a39.52 39.52 0 004.302-3.7z"></path>
                <path d="M28.739 27.645l.337-.294.307-.247.618-.602.102-.132.457-.499.09-.119.438-.558.073-.103.396-.601.06-.102.367-.631.06-.103.324-.673.042-.09.277-.69.03-.103.235-.703.03-.12.191-.72.013-.12.132-.72.03-.145.073-.69.012-.193.03-.66v-.235l-.013-.614-.03-.294-.042-.559-.06-.354-.072-.498-.102-.427-.09-.396-.162-.542-.09-.277-.251-.644-.043-.145-.277-.6-.09-.176.013.175.043.601.013.145.012.644v.277l-.012.542-.013.396-.043.427-.042.498-.06.354-.09.559-.06.294-.132.614-.06.234-.191.661-.06.192-.234.69-.06.146-.277.72-.06.12-.337.72-.06.12-.383.703-.06.103-.426.69-.06.09-.456.673-.09.103-.486.63-.09.103-.528.601-.102.102-.542.559-.132.12-.559.498-.132.132-.618.602-.277.247-.324.294-.733.66-.998.824-.09.09-1.13.865-.098.072.081-.09a12.28 12.28 0 00-3.807 4.2l.09-.098-.065.111-.017-.008.017.012.572.384.6.354.342.18c.085.046.17.093.26.136l-.03-.018.043.022 8.515-7.683.021-.013zm-7.696 6.894l.264-.264.559-.529.175-.175.72-.673.69-.631.09-.09.572-.529.2-.178-2.038 1.88-1.232 1.19zm6.745-6.092l-.87.737.056-.055.81-.678.004-.004zm-2.02 1.735l-.918.81.393-.358.09-.073.438-.38h-.004zM19.218 30.966l.008-.008.294-.354-.02.013.016-.026-.021.026-.077.043.098-.069a12.254 12.254 0 00-3.01 2.158l.077-.056-.073.069.384.324.384.324.132-.184 1.812-2.26h-.004zM.5 47.155v-.196h.273c.307 0 .524-.098.652-.294.077-.12.12-.38.12-.789v-4.673c0-.452-.052-.733-.15-.848-.14-.158-.345-.235-.618-.235H.504v-.196h2.942c1.08 0 1.902.124 2.465.367.563.247 1.015.652 1.36 1.228.341.571.516 1.232.516 1.982 0 1.006-.307 1.846-.917 2.524-.686.755-1.731 1.13-3.134 1.13H.5zm2.064-.52c.452.098.831.15 1.134.15.823 0 1.51-.29 2.055-.87.546-.58.814-1.365.814-2.358 0-.994-.272-1.787-.814-2.362-.546-.576-1.24-.866-2.098-.866-.32 0-.686.051-1.091.154V46.635zM9.364 44.11c0 .726.17 1.293.529 1.706.354.414.771.618 1.253.618.32 0 .597-.089.836-.264.235-.175.435-.477.593-.904l.166.107c-.077.486-.29.93-.652 1.33-.359.4-.81.601-1.348.601-.588 0-1.087-.23-1.505-.686-.418-.456-.627-1.07-.627-1.842 0-.836.214-1.488.644-1.953.427-.469.968-.699 1.612-.699.546 0 .998.18 1.347.541.354.363.529.845.529 1.45H9.364v-.004zm0-.31h2.26c-.017-.312-.056-.533-.111-.661-.09-.2-.222-.354-.396-.47a.982.982 0 00-.55-.17c-.295 0-.56.115-.794.346-.234.23-.37.55-.409.955zM14.818 42.128v1.1c.41-.733.827-1.1 1.258-1.1.196 0 .358.06.486.18.128.119.192.255.192.413 0 .14-.047.256-.141.354a.443.443 0 01-.333.145c-.128 0-.264-.06-.418-.183-.153-.124-.268-.184-.345-.184-.064 0-.132.034-.209.107-.162.145-.324.383-.494.72v2.341c0 .269.034.473.102.614a.538.538 0 00.247.239c.12.064.286.098.508.098v.192h-2.503v-.192c.247 0 .435-.038.554-.12.09-.055.15-.149.188-.272.017-.06.025-.235.025-.516V44.17c0-.567-.013-.908-.034-1.015a.393.393 0 00-.128-.239.357.357 0 00-.23-.077c-.11 0-.235.026-.375.081l-.056-.191 1.476-.597h.226l.004-.005zM18.477 43.169c.354-.354.567-.559.63-.614.163-.137.333-.239.517-.316.183-.076.366-.11.55-.11.307 0 .567.089.788.268.222.18.367.435.444.772.367-.427.674-.708.93-.84.251-.132.511-.2.78-.2.268 0 .49.068.69.2.2.132.359.35.478.652.077.205.12.529.12.972v2.102c0 .307.02.516.068.631a.463.463 0 00.196.2c.098.056.251.081.469.081v.192h-2.41v-.191h.103c.209 0 .375-.043.49-.124a.47.47 0 00.175-.273 3.64 3.64 0 00.021-.516v-2.102c0-.396-.046-.678-.144-.844-.141-.226-.363-.341-.666-.341-.187 0-.38.047-.567.14-.192.094-.422.27-.69.525l-.009.06.009.23v2.332c0 .333.017.542.055.623.038.08.107.149.209.204.102.056.277.081.529.081v.192h-2.47v-.192c.27 0 .457-.034.56-.098a.493.493 0 00.208-.29c.017-.06.026-.234.026-.528v-2.102c0-.397-.06-.687-.175-.857a.757.757 0 00-.656-.341c-.192 0-.384.05-.572.153-.294.158-.524.333-.682.529v2.618c0 .32.021.528.068.622.043.098.111.166.196.218.086.046.265.072.529.072v.192h-2.418v-.192c.226 0 .38-.026.47-.073a.455.455 0 00.204-.23c.047-.106.068-.307.068-.61V44.18c0-.537-.017-.882-.047-1.04-.025-.12-.063-.196-.119-.243a.348.348 0 00-.217-.068c-.099 0-.218.025-.359.08l-.08-.191 1.47-.597h.23v1.049zM28.288 46.452c-.503.388-.815.61-.943.673-.191.09-.396.133-.614.133a1.11 1.11 0 01-.835-.346c-.222-.23-.329-.537-.329-.912 0-.239.056-.444.162-.618.145-.243.401-.47.76-.683.362-.213.959-.473 1.799-.78v-.192c0-.486-.077-.823-.23-1.002-.154-.183-.38-.273-.674-.273-.226 0-.401.06-.533.184a.543.543 0 00-.205.418l.009.31c0 .163-.043.29-.124.38a.428.428 0 01-.328.133.41.41 0 01-.324-.141c-.086-.094-.124-.218-.124-.38 0-.307.158-.588.469-.844.311-.256.75-.384 1.317-.384.435 0 .79.073 1.067.218.208.11.362.281.464.516.064.153.098.465.098.938v1.658c0 .465.009.75.026.857.017.107.047.175.09.21a.22.22 0 00.14.05.288.288 0 00.15-.038c.076-.047.217-.175.43-.388v.298c-.396.533-.78.802-1.143.802a.52.52 0 01-.418-.183c-.106-.124-.157-.329-.162-.619l.005.005zm0-.346v-1.859c-.538.214-.883.363-1.04.452-.282.158-.483.32-.602.49a.961.961 0 00-.183.56c0 .255.076.468.23.634.153.171.328.252.529.252.268 0 .627-.18 1.066-.533v.004zM32.27 43.28h3.36v-2.068c0-.371-.022-.614-.069-.73a.468.468 0 00-.226-.23.986.986 0 00-.486-.128h-.255v-.196h3.09v.196h-.255c-.17 0-.333.043-.486.124a.432.432 0 00-.23.26c-.043.115-.06.35-.06.708v4.664c0 .367.021.61.068.725.034.09.107.166.218.23.157.085.32.128.49.128h.256v.196h-3.092v-.196h.256c.295 0 .512-.085.644-.26.09-.115.132-.388.132-.823v-2.204h-3.36v2.204c0 .367.022.61.069.725a.47.47 0 00.226.23.986.986 0 00.486.128h.26v.196h-3.1v-.196h.256c.298 0 .516-.085.652-.26.085-.115.128-.388.128-.823v-4.664c0-.371-.021-.614-.068-.73a.467.467 0 00-.218-.23 1.014 1.014 0 00-.49-.127h-.256v-.197h3.1v.197h-.26c-.17 0-.332.042-.486.123a.46.46 0 00-.23.26c-.043.115-.064.35-.064.708v2.068-.009zM41.023 46.452c-.503.388-.814.61-.942.673-.192.09-.397.133-.614.133a1.11 1.11 0 01-.836-.346c-.222-.23-.328-.537-.328-.912 0-.239.055-.444.162-.618.145-.243.4-.47.759-.683.362-.213.96-.473 1.8-.78v-.192c0-.486-.078-.823-.231-1.002-.154-.183-.38-.273-.674-.273-.226 0-.4.06-.533.184a.543.543 0 00-.204.418l.008.31c0 .163-.043.29-.124.38a.428.428 0 01-.328.133.41.41 0 01-.324-.141c-.085-.094-.124-.218-.124-.38 0-.307.158-.588.47-.844.31-.256.75-.384 1.317-.384.435 0 .789.073 1.066.218.209.11.362.281.465.516.064.153.098.465.098.938v1.658c0 .465.008.75.025.857.017.107.047.175.09.21a.22.22 0 00.14.05.288.288 0 00.15-.038c.077-.047.217-.175.43-.388v.298c-.396.533-.78.802-1.142.802a.52.52 0 01-.418-.183c-.107-.124-.158-.329-.162-.619l.004.005zm0-.346v-1.859c-.537.214-.883.363-1.04.452-.282.158-.482.32-.601.49a.961.961 0 00-.184.56c0 .255.077.468.23.634.154.171.329.252.53.252.268 0 .626-.18 1.065-.533v.004zM44.788 42.128v3.927c0 .307.022.507.069.61.042.102.11.175.196.226.085.05.247.077.477.077v.191h-2.374v-.191c.238 0 .396-.022.481-.069a.506.506 0 00.196-.23c.047-.107.073-.311.073-.614v-1.88c0-.529-.017-.874-.047-1.028-.026-.115-.064-.191-.12-.238a.348.348 0 00-.217-.069 1.02 1.02 0 00-.362.081l-.077-.191 1.471-.597h.234v-.005zm-.443-2.553c.15 0 .277.05.38.157.102.107.157.23.157.38 0 .149-.05.277-.157.383a.516.516 0 01-.38.162.525.525 0 01-.384-.162.525.525 0 01-.162-.383c0-.15.051-.278.158-.38a.541.541 0 01.388-.157zM47.564 42.128v1.1c.41-.733.827-1.1 1.258-1.1.196 0 .358.06.486.18.128.119.192.255.192.413 0 .14-.047.256-.141.354a.443.443 0 01-.333.145c-.128 0-.264-.06-.417-.183-.154-.124-.269-.184-.346-.184-.064 0-.132.034-.209.107-.162.145-.324.383-.494.72v2.341c0 .269.034.473.102.614a.538.538 0 00.247.239c.12.064.286.098.508.098v.192h-2.503v-.192c.247 0 .435-.038.554-.12.09-.055.15-.149.188-.272.017-.06.025-.235.025-.516V44.17c0-.567-.012-.908-.034-1.015a.393.393 0 00-.128-.239.357.357 0 00-.23-.077c-.11 0-.235.026-.375.081l-.056-.191 1.476-.597h.226l.004-.005zM12.273 50.276l.102 1.535h-.102c-.137-.46-.333-.789-.589-.994a1.45 1.45 0 00-.92-.302 1.53 1.53 0 00-.815.226c-.243.153-.43.396-.572.729-.14.332-.209.746-.209 1.24 0 .41.064.764.197 1.062.132.299.328.529.592.69.265.158.563.24.9.24.294 0 .55-.064.776-.188.226-.124.469-.375.738-.746l.102.068c-.226.4-.49.695-.793.883-.303.187-.661.28-1.075.28-.75 0-1.326-.276-1.74-.83-.306-.414-.46-.9-.46-1.459 0-.452.103-.865.303-1.24.2-.38.482-.67.836-.879a2.242 2.242 0 011.16-.31c.328 0 .648.08.967.238a.543.543 0 00.2.072c.06 0 .112-.02.159-.064a.517.517 0 00.123-.251H12.273zM15.845 50.626v1.786h.994c.256 0 .43-.038.516-.115.115-.102.179-.281.192-.542h.123v1.574h-.123c-.03-.222-.064-.363-.094-.422a.412.412 0 00-.196-.184 1.016 1.016 0 00-.418-.068h-.994v1.488c0 .2.009.32.026.367a.198.198 0 00.094.102c.042.026.128.038.251.038h.768c.256 0 .439-.017.554-.055a.834.834 0 00.333-.209c.136-.136.277-.345.422-.622h.132l-.388 1.134h-3.48v-.124h.163a.626.626 0 00.302-.077.271.271 0 00.145-.162c.026-.072.039-.217.039-.435v-2.933c0-.286-.03-.465-.086-.529-.08-.09-.213-.132-.4-.132h-.162v-.123h3.479l.051.989h-.128c-.047-.239-.098-.401-.153-.49a.528.528 0 00-.252-.205c-.09-.034-.247-.051-.469-.051h-1.24zM20.203 50.378h1.224l2.763 3.386v-2.606c0-.277-.03-.451-.094-.52-.081-.093-.213-.14-.388-.14h-.158v-.124h1.574v.124h-.158c-.192 0-.329.06-.405.175-.047.072-.073.234-.073.485v3.808h-.12l-2.975-3.637v2.78c0 .277.03.452.09.52.085.094.212.14.387.14h.162v.124H20.46v-.123h.158c.192 0 .328-.06.409-.175.047-.072.073-.234.073-.486v-3.142a1.968 1.968 0 00-.299-.303 1.165 1.165 0 00-.298-.136 1.015 1.015 0 00-.295-.03v-.124l-.004.004zM30.871 50.378l.051 1.057h-.128a1.459 1.459 0 00-.098-.4.707.707 0 00-.273-.286c-.11-.064-.264-.09-.451-.09h-.636v3.45c0 .277.03.452.09.52.085.094.213.14.388.14h.158v.124h-1.915v-.123h.158c.192 0 .328-.06.405-.175.047-.073.072-.235.072-.486v-3.45h-.541a1.53 1.53 0 00-.448.047.643.643 0 00-.298.243.964.964 0 00-.145.486h-.128l.055-1.057h3.688-.004zM34.218 50.626v1.786h.994c.256 0 .43-.038.516-.115.115-.102.179-.281.192-.542h.123v1.574h-.123c-.03-.222-.064-.363-.094-.422a.412.412 0 00-.196-.184 1.017 1.017 0 00-.418-.068h-.994v1.488c0 .2.009.32.026.367a.198.198 0 00.094.102.566.566 0 00.251.038h.768c.256 0 .439-.017.554-.055a.835.835 0 00.333-.209c.136-.136.277-.345.422-.622h.132l-.388 1.134h-3.48v-.124h.158a.626.626 0 00.303-.077.272.272 0 00.145-.162c.026-.072.038-.217.038-.435v-2.933c0-.286-.03-.465-.085-.529-.08-.09-.213-.132-.4-.132h-.158v-.123h3.479l.051.989h-.128c-.047-.239-.098-.401-.153-.49a.527.527 0 00-.252-.205c-.09-.034-.247-.051-.469-.051h-1.24zM43.275 54.898h-1.207l-1.53-2.11c-.115.003-.205.008-.277.008h-.094c-.034 0-.069 0-.103-.005v1.314c0 .285.03.46.094.528.085.098.21.145.38.145h.175v.124h-1.936v-.124h.17c.192 0 .329-.064.41-.187.047-.069.068-.23.068-.49v-2.917c0-.286-.03-.46-.094-.529-.085-.098-.217-.145-.388-.145h-.17v-.123h1.645c.478 0 .832.034 1.062.106.226.069.422.2.58.388.158.188.239.41.239.67 0 .277-.09.52-.273.724-.18.205-.46.35-.84.435l.934 1.297c.213.298.396.494.55.592.153.098.353.162.6.188v.123l.005-.012zm-3.206-2.324h.187c.43 0 .755-.094.972-.282a.898.898 0 00.329-.712c0-.29-.09-.511-.265-.686-.174-.175-.409-.264-.699-.264-.128 0-.303.021-.524.064v1.88z"></path>
              </g>
              <defs>
                <clipPath id="clip0_27096_25330">
                  <path
                    fill="#fff"
                    transform="translate(.5)"
                    d="M0 0H49V55H0z"
                  ></path>
                </clipPath>
              </defs>
            </svg>
          </span>
          <span className="home2-footer__brand-syn">
            <svg
              width="80"
              height="51"
              viewBox="0 0 80 51"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              class="w-[81px] h-[51px]"
            >
              <path
                d="M38.68 35.383c-4.695 0-9.116-1.842-12.437-5.182a17.625 17.625 0 01-5.152-12.51c0-4.728 1.831-9.169 5.152-12.51C29.564 1.842 33.98 0 38.68 0s9.117 1.842 12.438 5.182a17.625 17.625 0 015.151 12.51c0 4.728-1.83 9.168-5.151 12.509-3.322 3.34-7.737 5.182-12.438 5.182zm0-34.542c-9.237 0-16.753 7.56-16.753 16.85 0 9.291 7.516 16.851 16.753 16.851s16.754-7.56 16.754-16.85C55.434 8.4 47.917.84 38.68.84zM78.697 41.013c-.72 0-1.303-.587-1.303-1.311 0-.725.583-1.31 1.303-1.31S80 38.976 80 39.701c0 .724-.583 1.31-1.303 1.31zm0-2.5c-.649 0-1.177.53-1.177 1.183s.528 1.184 1.177 1.184 1.177-.531 1.177-1.184c0-.652-.528-1.183-1.177-1.183z"
                fill="#fff"
              ></path>
              <path
                d="M52.267 17.88a8.49 8.49 0 00-.105-.858c-.412-2.715-1.704-3.75-1.704-3.75-.055-.06-.105-.127-.16-.193-1.094-1.123-2.776-1.891-5.151-2.007-2.574-.122-4.79.752-6.593 2.621-1.76 1.82-3.508 3.65-5.273 5.464-.044.05-.093.094-.137.138-.984 1.084-2.144 1.792-3.673 1.62a3.888 3.888 0 01-.517-.099c-1.067-.299-1.908-1.112-2.359-2.13-.307-.801-.319-1.73-.038-2.582a4.447 4.447 0 012.815-2.842c5.79-1.958 8.286-3.23 14.032-5.315a.887.887 0 00.582-.769.82.82 0 00-.049-.376l-.198-.536c-.115-.32-.401-.41-.726-.376a.886.886 0 00-.396.044l-13.921 5.044c-.308.11-.605.254-.886.42l-.071.028s-3.227 1.438-2.628 6.072c.022.293.055.58.104.857.413 2.715 1.705 3.75 1.705 3.75.055.06.104.127.16.193 1.093 1.123 2.776 1.892 5.151 2.008 2.573.121 4.79-.753 6.593-2.622 1.759-1.82 3.508-3.65 5.272-5.464.044-.05.094-.094.138-.138.984-1.084 2.144-1.792 3.673-1.62.176.022.352.055.517.1 1.066.298 1.907 1.11 2.358 2.128.308.802.32 1.731.039 2.583a4.447 4.447 0 01-2.815 2.843c-5.79 1.957-8.286 3.23-14.032 5.314a.887.887 0 00-.583.769.82.82 0 00.05.376l.198.536c.115.321.401.41.725.376.132.017.264 0 .396-.044L48.682 24.4c.308-.111.605-.255.885-.42l.072-.028s3.227-1.438 2.628-6.073zM0 47.975h1.715c.055.454.286.813.688 1.084.401.271.918.404 1.54.404.582 0 1.06-.138 1.434-.41.374-.276.561-.624.561-1.05 0-.365-.143-.664-.423-.89-.286-.227-.742-.42-1.375-.57l-1.275-.304c-.891-.205-1.55-.542-1.98-1.007-.429-.464-.643-1.073-.643-1.83 0-.924.335-1.665 1.006-2.224.67-.558 1.556-.84 2.65-.84 1.028 0 1.886.276 2.562.83a2.83 2.83 0 011.078 2.134H5.856a1.525 1.525 0 00-.622-1.062c-.352-.26-.802-.392-1.341-.392-.567 0-1.023.127-1.364.387a1.24 1.24 0 00-.517 1.034c0 .343.132.62.402.83.27.215.704.392 1.314.536l1.132.265c.996.227 1.716.57 2.161 1.023.446.454.671 1.068.671 1.842 0 .99-.346 1.77-1.04 2.34-.692.575-1.632.862-2.82.862-1.127 0-2.034-.27-2.727-.813C.412 49.612.044 48.882 0 47.964v.011zM13.921 51h-1.847v-4.164l-3.623-6.493h2.029l2.463 4.557h.12l2.458-4.557h2.03l-3.624 6.493V51h-.005zM20.8 51h-1.781V40.343h1.605l5.07 7.245h.12v-7.245h1.776V51h-1.594l-5.07-7.25h-.12V51H20.8zM33.7 50.983c-1.392 0-2.497-.475-3.305-1.426-.809-.952-1.21-2.251-1.21-3.888s.401-2.948 1.21-3.899c.808-.951 1.908-1.427 3.299-1.427 1.116 0 2.061.338 2.837 1.012.775.675 1.215 1.543 1.32 2.6h-1.733c-.12-.609-.401-1.096-.846-1.455-.446-.36-.968-.542-1.59-.542-.835 0-1.495.332-1.979.996-.484.663-.731 1.565-.731 2.71 0 1.144.242 2.046.731 2.71.484.663 1.15.995 1.99.995.622 0 1.155-.166 1.595-.504a2.2 2.2 0 00.836-1.349h1.732c-.116 1.04-.561 1.875-1.32 2.516-.764.636-1.71.957-2.837.957v-.005zM43.8 51h-1.848v-9.009h-3.178v-1.648h8.214v1.648h-3.183v9.01h-.006zM50.469 51h-1.847V40.343h1.847V51zM57.584 51h-2.128l-3.607-10.657h2.04l2.6 8.434h.122l2.578-8.434h1.969L57.584 51zM69.224 49.352V51h-6.686V40.343h6.686v1.648h-4.839v2.826h4.575v1.549h-4.575v2.98h4.838v.006zM70.713 47.975h1.716c.055.454.286.813.687 1.084.401.271.918.404 1.54.404.582 0 1.06-.138 1.435-.41.374-.27.56-.624.56-1.05 0-.365-.142-.664-.423-.89-.286-.227-.742-.42-1.374-.57l-1.276-.304c-.89-.205-1.55-.542-1.98-1.007-.428-.464-.643-1.073-.643-1.83 0-.924.336-1.665 1.007-2.224.67-.558 1.555-.84 2.65-.84 1.028 0 1.886.276 2.562.83a2.83 2.83 0 011.077 2.134H76.57a1.525 1.525 0 00-.621-1.062c-.352-.26-.803-.392-1.342-.392-.566 0-1.022.127-1.363.387-.341.26-.512.603-.512 1.034 0 .343.132.62.402.83.269.215.703.392 1.314.536l1.132.265c.996.227 1.716.57 2.161 1.023.446.454.671 1.068.671 1.842 0 .99-.346 1.77-1.04 2.34-.692.575-1.632.862-2.82.862-1.127 0-2.034-.27-2.727-.813-.693-.542-1.061-1.272-1.105-2.19l-.006.011zM78.879 40.42l-.336-.47v.47h-.352v-1.454H78.763c.044 0 .083.006.116.011.088.017.16.045.214.089.121.094.176.227.176.398a.495.495 0 01-.093.299.393.393 0 01-.264.16l.39.498h-.423zm-.033-1.083a.305.305 0 00-.165-.044h-.138v.403h.132c.16 0 .242-.072.242-.21 0-.066-.022-.116-.071-.15z"
                fill="#fff"
              ></path>
            </svg>
          </span>
          <span className="home2-footer__brand-mas">
            <svg
              width="81"
              height="61"
              viewBox="0 0 81 61"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className=""
            >
              <g clipPath="url(#clip0_27096_25368)" fill="#FAFAFA">
                <path d="M.5 55.498l3.681-18.926 6.002 13.68 6.215-13.68 3.306 18.926h-2.705l-1.686-10.625-5.176 11.436L5.112 44.86 3.234 55.498H.5zM30.585 44.7h2.442v10.6h-2.442v-1.109c-1.002.942-2.079 1.416-3.23 1.416-1.457 0-2.66-.53-3.611-1.588-.943-1.08-1.415-2.43-1.415-4.048 0-1.618.472-2.913 1.415-3.972.943-1.059 2.125-1.589 3.544-1.589 1.223 0 2.325.509 3.297 1.526V44.7zm-5.773 5.271c0 1.017.272 1.845.81 2.48.555.647 1.252.967 2.096.967.901 0 1.627-.311 2.182-.938.556-.647.831-1.466.831-2.458 0-.992-.275-1.816-.83-2.46-.556-.63-1.278-.945-2.163-.945-.834 0-1.536.32-2.095.958-.555.648-.83 1.446-.83 2.396zM42.435 46.508l-2.012 1.076c-.317-.652-.71-.98-1.177-.98a.808.808 0 00-.572.223.748.748 0 00-.238.572c0 .407.468.81 1.407 1.206 1.29.559 2.158 1.076 2.604 1.547.447.47.672 1.105.672 1.904 0 1.021-.375 1.879-1.122 2.568-.727.651-1.607.98-2.638.98-1.766 0-3.014-.867-3.753-2.602l2.075-.967c.288.508.51.832.66.967a1.49 1.49 0 001.06.411c.822 0 1.23-.378 1.23-1.13 0-.437-.316-.84-.95-1.22-.247-.121-.49-.243-.735-.357l-.748-.357c-.705-.349-1.202-.697-1.49-1.046-.367-.442-.55-1.013-.55-1.711 0-.92.312-1.681.938-2.286.643-.601 1.42-.904 2.334-.904 1.348 0 2.35.702 3.005 2.101v.005zM47.965 47.197v8.314H45.53v-8.314h-1.039V44.91h1.04v-3.883h2.433v3.883h1.89v2.287h-1.89zM51.237 40.502c0-.43.155-.8.464-1.11.309-.311.68-.467 1.114-.467.434 0 .814.156 1.123.467.309.307.463.676.463 1.122 0 .446-.154.82-.463 1.13a1.495 1.495 0 01-1.115.467 1.52 1.52 0 01-1.122-.466 1.562 1.562 0 01-.464-1.144zm2.797 4.408v10.6H51.6v-10.6h2.434zM67.712 54.96c0 .5-.017.942-.05 1.324-.034.383-.08.715-.134 1.009a4.493 4.493 0 01-1.014 2.055c-.952 1.101-2.258 1.656-3.924 1.656-1.406 0-2.563-.382-3.468-1.143-.935-.782-1.478-1.87-1.62-3.253h2.442c.092.521.25.925.463 1.206.505.66 1.24.992 2.204.992 1.778 0 2.671-1.101 2.671-3.3v-1.479c-.964.996-2.078 1.492-3.339 1.492-1.435 0-2.608-.521-3.522-1.568-.923-1.059-1.382-2.383-1.382-3.972 0-1.588.43-2.858 1.286-3.938.922-1.147 2.14-1.719 3.652-1.719 1.327 0 2.429.496 3.305 1.492v-1.198h2.434v10.352l-.004-.008zm-2.338-5.027c0-1.03-.275-1.853-.822-2.471-.555-.63-1.265-.946-2.129-.946-.922 0-1.648.345-2.183 1.034-.484.618-.722 1.417-.722 2.396 0 .98.242 1.757.722 2.375.526.676 1.252 1.013 2.183 1.013.931 0 1.666-.34 2.204-1.022.497-.618.747-1.408.747-2.375v-.004zM80.404 50.786h-7.542c.067.87.346 1.564.843 2.081.497.509 1.135.76 1.912.76.605 0 1.106-.146 1.502-.436.388-.29.83-.828 1.332-1.61l2.053 1.151a8.335 8.335 0 01-1.006 1.4c-.355.387-.73.706-1.135.959a4.545 4.545 0 01-1.306.55 6.242 6.242 0 01-1.524.172c-1.57 0-2.83-.508-3.781-1.525-.952-1.022-1.428-2.38-1.428-4.069 0-1.69.46-3.035 1.382-4.073.93-1.021 2.162-1.534 3.698-1.534s2.775.496 3.673 1.492c.893.988 1.34 2.354 1.34 4.102l-.013.576v.005zm-2.496-2c-.338-1.307-1.156-1.959-2.454-1.959a2.55 2.55 0 00-.83.135 2.492 2.492 0 00-.71.39 2.478 2.478 0 00-.547.614 2.92 2.92 0 00-.347.816h4.884l.004.004zM40.318 30.338c-8.306 0-15.063-6.805-15.063-15.169S32.012 0 40.318 0c8.306 0 15.064 6.805 15.064 15.17 0 8.363-6.758 15.168-15.064 15.168zM54.251 15.17c0-7.75-6.236-14.03-13.933-14.03-7.696 0-13.932 6.28-13.932 14.03 0 7.75 6.236 14.03 13.932 14.03 7.697 0 13.933-6.28 13.933-14.03z"></path>
                <path d="M45.248 4.863l-4.938 9.604-4.933-9.604-5.314 17.363 8.256-3.215-1.444-2.812-.459 1.505-2.822 1.097 2.542-8.302 4.174 8.13 4.178-8.13 2.542 8.302-2.821-1.097-.46-1.505-1.444 2.812 8.256 3.215-5.313-17.363z"></path>
              </g>
              <defs>
                <clipPath id="clip0_27096_25368">
                  <path
                    fill="#fff"
                    transform="translate(.5)"
                    d="M0 0H80V61H0z"
                  ></path>
                </clipPath>
              </defs>
            </svg>
          </span>
        </div>
      </div>
    </footer>
  );
}

function ScrollToTopButton() {
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <button
      type="button"
      className={`scroll-to-top ${showScrollTop ? "is-visible" : ""}`}
      onClick={scrollToTop}
      aria-label="Cuộn lên đầu trang"
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m18 15-6-6-6 6" />
      </svg>
    </button>
  );
}

function UserLayout() {
  const { totalCount: cartCount, fetchCart } = useCart();
  const setCartCount = () => {
    fetchCart();
  };
  const [searchTerm, setSearchTerm] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");

  return (
    <div className="home2-layout">
      <UserHeader
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        setSearchTerm={setSearchTerm}
        cartCount={cartCount}
        onOpenAuth={() => {
          setAuthMode("login");
          setIsAuthOpen(true);
        }}
        onOpenRegister={() => {
          setAuthMode("register");
          setIsAuthOpen(true);
        }}
      />
      <Outlet
        context={{
          cartCount,
          setCartCount,
          searchInput,
          setSearchInput,
          searchTerm,
          setSearchTerm,
          onOpenAuth: () => {
            setAuthMode("login");
            setIsAuthOpen(true);
          },
        }}
      />
      <UserFooter />
      <ScrollToTopButton />
      <ChatbotWidget />
      <UserAuth
        key={authMode}
        isOpen={isAuthOpen}
        initialMode={authMode}
        onClose={() => setIsAuthOpen(false)}
      />
    </div>
  );
}

export default UserLayout;
