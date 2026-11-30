import React, { Children, useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

function imageUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith("/") ? `${API_URL}${path}` : `${API_URL}/${path}`;
}

function GroupedCarousel({
  children,
  label,
  railClassName,
  carouselClassName = "",
  pageSize,
  tabletPageSize = pageSize,
  mobilePageSize = tabletPageSize,
  pauseAutoSlideOnHover = true,
  pauseAutoSlideOnFocus = true,
  respectReducedMotion = true,
}) {
  const [activePage, setActivePage] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const pauseAutoSlide = useRef(false);
  const items = Children.toArray(children);
  const itemsPerPage =
    viewportWidth <= 720
      ? mobilePageSize
      : viewportWidth <= 1050
        ? tabletPageSize
        : pageSize;
  const pages = Array.from(
    { length: Math.ceil(items.length / itemsPerPage) },
    (_, page) => items.slice(page * itemsPerPage, (page + 1) * itemsPerPage),
  );
  const visiblePage = pages.length ? activePage % pages.length : 0;

  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", updateViewportWidth);
    return () => window.removeEventListener("resize", updateViewportWidth);
  }, []);

  useEffect(() => {
    if (
      pages.length < 2 ||
      (respectReducedMotion &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    )
      return undefined;

    const interval = window.setInterval(() => {
      if (!pauseAutoSlide.current) {
        setActivePage((page) => (page + 1) % pages.length);
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [pages.length, respectReducedMotion]);

  return (
    <div
      className={`home2-carousel${carouselClassName ? ` ${carouselClassName}` : ""}`}
      onMouseEnter={
        pauseAutoSlideOnHover
          ? () => {
              pauseAutoSlide.current = true;
            }
          : undefined
      }
      onMouseLeave={
        pauseAutoSlideOnHover
          ? () => {
              pauseAutoSlide.current = false;
            }
          : undefined
      }
      onFocusCapture={
        pauseAutoSlideOnFocus
          ? () => {
              pauseAutoSlide.current = true;
            }
          : undefined
      }
      onBlurCapture={
        pauseAutoSlideOnFocus
          ? (event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                pauseAutoSlide.current = false;
              }
            }
          : undefined
      }
    >
      {pages.length > 1 && (
        <button
          className="home2-carousel__button home2-carousel__button--left"
          type="button"
          aria-label={`${label}: nhóm trước`}
          onClick={() =>
            setActivePage((page) => (page - 1 + pages.length) % pages.length)
          }
        >
          ‹
        </button>
      )}
      <div
        className="home2-carousel__viewport"
        role="region"
        aria-label={label}
      >
        <div
          className="home2-carousel__track"
          style={{ transform: `translateX(-${visiblePage * 100}%)` }}
        >
          {pages.map((pageItems, pageIndex) => (
            <div
              className={`home2-carousel__page ${railClassName}${pageIndex === visiblePage ? " is-active" : ""}`}
              key={pageIndex}
            >
              {pageItems}
            </div>
          ))}
        </div>
      </div>
      {pages.length > 1 && (
        <button
          className="home2-carousel__button home2-carousel__button--right"
          type="button"
          aria-label={`${label}: nhóm tiếp theo`}
          onClick={() => setActivePage((page) => (page + 1) % pages.length)}
        >
          ›
        </button>
      )}
    </div>
  );
}

export function saveRecentlyViewedProduct(product) {
  if (!product || !product.product_id) return;
  try {
    const stored = localStorage.getItem("recently_viewed_products");
    let list = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(list)) list = [];

    // Loại bỏ sản phẩm nếu đã trùng product_id
    list = list.filter(
      (item) => String(item.product_id) !== String(product.product_id),
    );

    // Thêm sản phẩm vừa xem vào đầu mảng (unshift)
    list.unshift({
      product_id: product.product_id,
      alias: product.alias || product.Product_ID || product.product_id,
      name: product.name || product.Name || "Sản phẩm",
      brandname:
        product.brandname ||
        product.brand ||
        product.Brands ||
        product.brands ||
        "HOOGI Cosmetic",
      image: product.image || product.imagemain || product.ImageMain || "",
      pricesale:
        product.pricesale ||
        product.PriceSale ||
        product.price ||
        product.Price ||
        0,
      price: product.price || product.Price || 0,
      original_price:
        product.original_price || product.price || product.Price || 0,
      discount:
        product.discount ||
        (product.Price && product.pricesale
          ? Math.round((1 - product.pricesale / product.price) * 100)
          : 0),
    });

    // Giới hạn lưu tối đa 15 sản phẩm gần nhất
    if (list.length > 15) {
      list = list.slice(0, 15);
    }

    localStorage.setItem("recently_viewed_products", JSON.stringify(list));
  } catch (err) {
    console.error("Error saving recently viewed product:", err);
  }
}

export default function RecentlyViewedProducts({ variant = "carousel" }) {
  const [recentProducts, setRecentProducts] = useState([]);
  const { addToCart } = useCart();

  useEffect(() => {
    try {
      const stored = localStorage.getItem("recently_viewed_products");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setRecentProducts(parsed);
        }
      }
    } catch (err) {
      console.error("Error loading recently viewed products:", err);
    }
  }, []);

  const handleAddToCart = async (product) => {
    try {
      await addToCart(product);
    } catch (err) {
      console.error("Add to cart error:", err);
    }
  };

  if (variant === "sidebar") {
    return (
      <section className="recently-viewed-section recently-viewed-sidebar">
        <h3 className="recently-viewed-title">
          Sản phẩm bạn đã xem gần đây
        </h3>
        {recentProducts.length ? (
          <div className="user-blog-recent-list">
            {recentProducts.slice(0, 4).map((product) => (
              <Link
                className="user-blog-recent-item"
                key={product.product_id}
                to={`/products/${encodeURIComponent(product.alias || product.product_id)}`}
              >
                <img
                  src={imageUrl(product.image || product.imagemain)}
                  alt=""
                  loading="lazy"
                />
                <span>
                  <strong>{product.name || "Sản phẩm"}</strong>
                  <small>
                    {Number(
                      product.pricesale || product.price || 0,
                    ).toLocaleString("vi-VN")}{" "}
                    đ
                  </small>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="user-blog-sidebar-empty">
            Sản phẩm bạn xem gần đây sẽ xuất hiện tại đây.
          </p>
        )}
      </section>
    );
  }

  if (!recentProducts || recentProducts.length === 0) return null;

  return (
    <section className="recently-viewed-section">
      <div className="recently-viewed-container">
        <h3 className="recently-viewed-title">Sản phẩm bạn đã xem gần đây</h3>

        <GroupedCarousel
          label="Sản phẩm bạn đã xem gần đây"
          railClassName="home2-deals__rail"
          carouselClassName="home2-deals-carousel"
          pauseAutoSlideOnHover={true}
          pauseAutoSlideOnFocus={true}
          respectReducedMotion={false}
          pageSize={6}
          tabletPageSize={4}
          mobilePageSize={2}
        >
          {recentProducts.map((product) => (
            <article key={product.product_id} className="home2-product-card">
              <a
                href={`/products/${product.alias || product.product_id}`}
                className="home2-product-card__image"
              >
                <img
                  src={imageUrl(product.image || product.imagemain)}
                  alt={product.name}
                  loading="lazy"
                />
                {product.discount > 0 && (
                  <span className="home2-product-card__discount">
                    -{product.discount}%
                  </span>
                )}
              </a>
              <div className="home2-product-card__body">
                <span className="home2-product-card__brand">
                  {product.brandname || product.brand}
                </span>
                <h4 className="home2-product-card__name">{product.name}</h4>
                <div className="home2-product-card__price-box">
                  <span className="home2-product-card__price">
                    {Number(
                      product.pricesale || product.price || 0,
                    ).toLocaleString("vi-VN")}{" "}
                    đ
                  </span>
                  {product.original_price &&
                    Number(product.original_price) >
                      Number(product.pricesale || product.price || 0) && (
                      <span className="home2-product-card__original-price">
                        {Number(product.original_price).toLocaleString("vi-VN")}{" "}
                        đ
                      </span>
                    )}
                </div>
                <button
                  className="home2-product-card__btn-cart"
                  onClick={() => handleAddToCart(product)}
                >
                  + Thêm vào giỏ
                </button>
              </div>
            </article>
          ))}
        </GroupedCarousel>
      </div>
    </section>
  );
}
