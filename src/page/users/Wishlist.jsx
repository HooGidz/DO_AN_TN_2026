import React, { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import AccountSidebar from "../../component/AccountSidebar";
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

const getImageUrl = (image) => {
  if (!image) return "https://via.placeholder.com/64";
  if (/^https?:\/\//i.test(image)) return image;
  return `${API_URL}/${image.replace(/^\/+/, "")}`;
};

export default function WishlistPage() {
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage("");
    }, 3500);
  };

  const fetchWishlist = useCallback(async () => {
    setLoading(true);
    try {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch(`${API_URL}/api/wishlist`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWishlist(Array.isArray(data.wishlist) ? data.wishlist : []);
      } else {
        setWishlist([]);
      }
    } catch (err) {
      console.error("Failed to fetch wishlist:", err);
      setWishlist([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchWishlist, 0);
    return () => clearTimeout(timer);
  }, [fetchWishlist]);

  const handleRemoveWishlist = async (wishlistId) => {
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/api/wishlist/${wishlistId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWishlist((prev) =>
          prev.filter((item) => item.wishlist_id !== wishlistId),
        );
        showToast("Đã xóa khỏi danh sách yêu thích");
      } else {
        showToast(data.message || "Không thể xóa sản phẩm");
      }
    } catch (err) {
      console.error("Remove wishlist error:", err);
      showToast("Có lỗi xảy ra khi xóa sản phẩm");
    }
  };

  const handleAddToCartItem = async (product) => {
    try {
      await addToCart(
        {
          product_id: product.product_id,
          name: product.name,
          alias: product.alias,
          image: product.image,
          price: product.price,
          original_price: product.original_price,
          brand: product.brand,
        },
        1,
      );
      showToast("Thêm vào giỏ hàng thành công!");
    } catch (err) {
      console.error("Add to cart error:", err);
      showToast("Thêm vào giỏ hàng thất bại");
    }
  };

  return (
    <div className="wishlist-layout">
      <div className="wishlist-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep">
          <img
            width="10"
            height="10"
            src="https://img.icons8.com/ios-filled/50/forward--v1.png"
            alt="forward"
          />
        </span>
        <span className="breadcrumb-current">Danh sách yêu thích</span>
      </div>
      <div className="wishlist-container">
        <div className="wishlist-sidebar-col">
          <AccountSidebar />
        </div>
        <main className="wishlist-main-col">
          <div className="wishlist-main-card">
            <h1 className="wishlist-title">
              Danh sách yêu thích ({wishlist.length} sản phẩm)
            </h1>
            {toastMessage && (
              <div className="wishlist-toast">{toastMessage}</div>
            )}
            {loading ? (
              <div className="wishlist-loading" role="status">
                Đang tải danh sách yêu thích...
              </div>
            ) : wishlist.length === 0 ? (
              <div className="wishlist-empty">
                <div className="wishlist-empty-icon">♡</div>
                <p className="wishlist-empty-title">
                  Danh sách yêu thích của bạn đang trống
                </p>
                <Link to="/products" className="wishlist-explore-btn">
                  Khám phá sản phẩm ngay
                </Link>
              </div>
            ) : (
              <div className="wishlist-table">
                <div className="wishlist-table-header">
                  <div>Sản phẩm</div>
                  <div className="col-center">Ngày</div>
                  <div className="col-center">Trạng thái</div>
                  <div>Đơn giá</div>
                  <div className="col-right">Nút thao tác</div>
                </div>
                {wishlist.map((item) => {
                  const isInStock = item.stock_quantity > 0;
                  const isService = item.item_type === "service";
                  const detailLink = isService
                    ? `/user/clinic-services/${item.alias}`
                    : `/products/${item.alias}`;
                  return (
                    <div
                      className="wishlist-item-row"
                      key={
                        item.wishlist_id || item.product_id || item.service_id
                      }
                    >
                      <div className="wishlist-product-info">
                        <img
                          src={getImageUrl(item.image)}
                          alt={item.name}
                          className="wishlist-product-thumb"
                        />
                        <div className="wishlist-product-details">
                          <Link to={detailLink} className="wishlist-brand-name">
                            {item.brand}
                          </Link>
                          <Link
                            to={detailLink}
                            className="wishlist-product-name"
                          >
                            {item.name}
                          </Link>
                        </div>
                      </div>
                      <div className="wishlist-date">
                        {item.createddate || item.updated_at || "11/11/2026"}
                      </div>
                      <div
                        className={`wishlist-status ${isInStock ? "in-stock" : "out-of-stock"}`}
                      >
                        {isInStock ? (
                          <>
                            <span>✓</span>{" "}
                            {isService ? "Hoạt động" : "Còn hàng"}
                          </>
                        ) : (
                          <>
                            <span>✕</span>{" "}
                            {isService ? "Ngừng hoạt động" : "Hết hàng"}
                          </>
                        )}
                      </div>
                      <div className="wishlist-price-box">
                        <div className="wishlist-price-sale">
                          {formatVND(item.price)}
                        </div>
                        {item.original_price > item.price && (
                          <div className="wishlist-price-original">
                            {formatVND(item.original_price)}
                          </div>
                        )}
                      </div>
                      <div className="wishlist-actions">
                        <div className="wishlist-actions-top">
                          <Link
                            to={detailLink}
                            className="wishlist-detail-link"
                          >
                            Xem chi tiết
                          </Link>
                          <button
                            type="button"
                            className="wishlist-delete-btn"
                            onClick={() =>
                              handleRemoveWishlist(item.wishlist_id)
                            }
                          >
                            <svg
                              width="16"
                              height="16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </div>
                        {isService ? (
                          <button
                            type="button"
                            className="wishlist-add-cart-btn"
                            onClick={() => navigate(detailLink)}
                          >
                            Đặt lịch hẹn
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="wishlist-add-cart-btn"
                            disabled={!isInStock}
                            onClick={() => handleAddToCartItem(item)}
                          >
                            Thêm vào giỏ hàng
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* SẢN PHẨM ĐÃ XEM GẦN ĐÂY */}
      <div className="account-card" style={{ marginTop: "20px" }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
