import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../../context/CartContext";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const imageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  return image.startsWith("/")
    ? `${API_URL}${image}`
    : `${API_URL}/media/products/${image}`;
};

const formatPrice = (value) =>
  `${Number(value || 0).toLocaleString("vi-VN")} đ`;

function CartItemRow({ item, updateQuantity, removeFromCart }) {
  const productId = item.id ?? item.product_id;
  const [localQty, setLocalQty] = useState(String(item.quantity));

  useEffect(() => {
    setLocalQty(String(item.quantity));
  }, [item.quantity]);

  const handleChange = (e) => {
    const val = e.target.value;
    setLocalQty(val);
    if (val !== "") {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        updateQuantity(productId, num);
      }
    }
  };

  const handleBlur = () => {
    const num = Number(localQty);
    if (!Number.isFinite(num) || num <= 0 || localQty.trim() === "") {
      setLocalQty(String(item.quantity));
      updateQuantity(productId, item.quantity);
    } else {
      updateQuantity(productId, num);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.target.blur();
    }
  };

  const handleDecrement = () => {
    if (item.quantity > 1) {
      const next = item.quantity - 1;
      setLocalQty(String(next));
      updateQuantity(productId, next);
    }
  };

  const handleIncrement = () => {
    const next = item.quantity + 1;
    setLocalQty(String(next));
    updateQuantity(productId, next);
  };

  return (
    <div className="cart-item-row">
      <div className="cart-item-info">
        <img
          src={imageUrl(item.image)}
          alt={item.name || "Sản phẩm"}
          className="cart-item-image"
        />
        <div className="cart-item-details">
          <div className="cart-item-brand">
            {item.brand || "HOOGI Cosmetic"}
          </div>
          <Link
            to={`/products/${item.alias || productId}`}
            className="cart-item-name"
          >
            {item.name || "Sản phẩm"}
          </Link>
          {/* <button
            type="button"
            className="cart-item-action remove"
            onClick={() => removeFromCart(productId)}
          >
            Xóa
          </button> */}
        </div>
      </div>
      <div className="cart-price">
        <div className="cart-price-promo">{formatPrice(item.price)}</div>
        {/* {Number(item.originalPrice) > Number(item.price) && (
          <div className="cart-price-original">
            {formatPrice(item.originalPrice)}
          </div>
        )} */}
      </div>
      <div className="cart-quantity">
        <div className="quantity-control">
          <button
            type="button"
            disabled={item.quantity <= 1}
            onClick={handleDecrement}
            aria-label="Giảm số lượng"
          >
            −
          </button>
          <input
            type="number"
            min="1"
            value={localQty}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            aria-label={`Số lượng ${item.name}`}
          />
          <button
            type="button"
            onClick={handleIncrement}
            aria-label="Tăng số lượng"
          >
            +
          </button>
        </div>
      </div>
      <div className="cart-total-price">
        {formatPrice(Number(item.price) * Number(item.quantity))}
      </div>
      <div className="cart-actions">
        <button
          type="button"
          className="cart-item-action remove"
          onClick={() => removeFromCart(productId)}
        >
          Xóa
        </button>
      </div>
    </div>
  );
}

export default function Cart() {
  const navigate = useNavigate();
  const {
    cartItems,
    totalPrice,
    totalCount,
    loading,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();
  const [suggestedProducts, setSuggestedProducts] = useState([]);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/products/bestsellers`)
      .then((response) => (response.ok ? response.json() : null))
      .then((result) => {
        const products = Array.isArray(result)
          ? result
          : Array.isArray(result?.data)
            ? result.data
            : [];
        if (active) setSuggestedProducts(products);
      })
      .catch((error) => console.error("Lỗi tải sản phẩm gợi ý:", error));
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="cart-page">
      <div className="cart-shell">
        <div className="cart-breadcrumb">
          <Link to="/">Trang chủ</Link>
          <span className="cart-breadcrumb-sep">&gt;</span>
          <span className="cart-breadcrumb-current">Giỏ hàng</span>
        </div>
        <h1 className="cart-heading">Giỏ hàng ({totalCount} sản phẩm)</h1>

        <div className="cart-layout">
          <section className="cart-main">
            {loading ? (
              <div className="cart-table">
                <div className="cart-empty">Đang tải giỏ hàng...</div>
              </div>
            ) : (
              <div className="cart-table">
                <div className="cart-table-header">
                  <div>Sản phẩm</div>
                  <div>Giá tiền</div>
                  <div>Số lượng</div>
                  <div>Thành tiền</div>
                  <div>Thao tác</div>
                </div>
                {cartItems.length === 0 ? (
                  <div className="cart-empty">Giỏ hàng của bạn đang trống.</div>
                ) : (
                  cartItems.map((item) => (
                    <CartItemRow
                      key={item.id ?? item.product_id}
                      item={item}
                      updateQuantity={updateQuantity}
                      removeFromCart={removeFromCart}
                    />
                  ))
                )}
              </div>
            )}

            {cartItems.length > 0 && (
              <button
                type="button"
                className="cart-clear-btn"
                onClick={clearCart}
              >
                Xóa toàn bộ
              </button>
            )}
            <div className="cart-bottom-actions">
              <Link to="/user/home" className="cart-continue-link">
                ‹ Tiếp tục mua hàng
              </Link>
              <div className="cart-summary-subtotal">
                <div>
                  Tạm tính:{" "}
                  <span className="cart-subtotal-price">
                    {formatPrice(totalPrice)}
                  </span>
                </div>
                <button
                  type="button"
                  className="cart-proceed-btn"
                  disabled={!cartItems.length}
                  onClick={() => navigate("/checkout")}
                >
                  Tiến hành đặt hàng
                </button>
              </div>
            </div>
          </section>

          <aside className="cart-sidebar">
            <h3>Hóa đơn của bạn</h3>
            <div className="cart-sidebar-row">
              <span>Tạm tính:</span>
              <span>{formatPrice(totalPrice)}</span>
            </div>
            <div className="cart-sidebar-row">
              <span>Giảm giá:</span>
              <span>0 đ</span>
            </div>
            <div className="cart-sidebar-total">
              <div className="cart-sidebar-row">
                <strong>Tổng cộng:</strong>
                <strong className="cart-sidebar-total-price">
                  {formatPrice(totalPrice)}
                </strong>
              </div>
            </div>
            <button
              type="button"
              className="cart-sidebar-cta"
              disabled={!cartItems.length}
              onClick={() => navigate("/checkout")}
            >
              Tiến hành đặt hàng
            </button>
          </aside>
        </div>

        {suggestedProducts.length > 0 && (
          <section className="recently-viewed">
            <h2>Có thể bạn thích</h2>
            <div className="recent-grid">
              {suggestedProducts.slice(0, 6).map((product) => (
                <Link
                  to={`/products/${product.alias}`}
                  key={product.product_id}
                  className="catalog-card catalog-card--compact"
                >
                  <img
                    src={imageUrl(product.imagemain)}
                    alt={product.name}
                    className="card-image"
                  />
                  <span className="card-name">{product.name}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        <div style={{ marginTop: "30px" }}>
          <RecentlyViewedProducts />
        </div>
      </div>
    </main>
  );
}
