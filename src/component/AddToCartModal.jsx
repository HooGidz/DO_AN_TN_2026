import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";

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

export default function AddToCartModal() {
  const { lastAddedItem, closeAddToCartPopup } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    if (!lastAddedItem) return;
    const timer = setTimeout(() => {
      closeAddToCartPopup();
    }, 5000);
    return () => clearTimeout(timer);
  }, [lastAddedItem, closeAddToCartPopup]);

  if (!lastAddedItem) return null;

  const { product, quantity } = lastAddedItem;
  const productName = product.name || product.servicename || "Sản phẩm";
  const productImage = product.image || product.imagemain || product.gallery?.[0];
  const productPrice = product.pricesale ?? product.price ?? 0;

  return (
    <div className="add-to-cart-modal-overlay" onClick={closeAddToCartPopup}>
      <div
        className="add-to-cart-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="add-to-cart-modal-close"
          onClick={closeAddToCartPopup}
          aria-label="Đóng"
        >
          ✕
        </button>

        <div className="add-to-cart-modal-header">
          <div className="add-to-cart-success-icon">✓</div>
          <h3>Đã thêm vào giỏ hàng thành công!</h3>
        </div>

        <div className="add-to-cart-modal-body">
          {productImage && (
            <img
              src={imageUrl(productImage)}
              alt={productName}
              className="add-to-cart-item-img"
            />
          )}
          <div className="add-to-cart-item-info">
            <h4 className="add-to-cart-item-name">{productName}</h4>
            <div className="add-to-cart-item-meta">
              <div className="add-to-cart-line-quantity">
                Số lượng: <strong>{quantity || 1}</strong>
              </div>
              <div className="add-to-cart-line-price">
                Giá: <strong>{formatPrice(productPrice)}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="add-to-cart-modal-actions">
          <button
            type="button"
            className="add-to-cart-btn-secondary"
            onClick={closeAddToCartPopup}
          >
            Tiếp tục mua sắm
          </button>
          <button
            type="button"
            className="add-to-cart-btn-primary"
            onClick={() => {
              closeAddToCartPopup();
              navigate("/user/checkout/cart");
            }}
          >
            Xem giỏ hàng
          </button>
        </div>
      </div>
    </div>
  );
}


