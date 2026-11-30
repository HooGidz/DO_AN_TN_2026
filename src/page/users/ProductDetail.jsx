import axios from "axios";
import Cookies from "js-cookie";
import {
  Children,
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Link,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";
import { useCart } from "../../context/CartContext";
import RecentlyViewedProducts, {
  saveRecentlyViewedProduct,
} from "../../component/RecentlyViewedProducts";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const PRODUCT_TABS = [
  ["section-mota", "Mô tả"],
  ["section-thongso", "Thông số"],
  ["section-thanhphan", "Thành phần"],
  ["section-hdsd", "HDSD"],
  ["section-danhgia", "Đánh giá"],
  ["section-hoidap", "Hỏi đáp"],
];

function imageUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith("/") ? `${API_URL}${path}` : `${API_URL}/${path}`;
}

function getInitials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function scrollToProductSection(sectionId) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  const stickyHeight =
    document.querySelector(".sticky-purchase-bar")?.getBoundingClientRect()
      .height || 0;
  const top =
    section.getBoundingClientRect().top + window.scrollY - stickyHeight - 8;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

function renderProductDetailHtml(value) {
  if (!value) return "";

  const documentParser = new DOMParser();
  const parsed = documentParser.parseFromString(String(value), "text/html");
  const allowedTags = new Set([
    "A",
    "B",
    "BLOCKQUOTE",
    "BR",
    "CODE",
    "EM",
    "H1",
    "H2",
    "H3",
    "I",
    "IMG",
    "LI",
    "OL",
    "P",
    "PRE",
    "S",
    "SPAN",
    "STRONG",
    "U",
    "UL",
  ]);

  parsed.body.querySelectorAll("*").forEach((element) => {
    if (!allowedTags.has(element.tagName)) {
      element.replaceWith(...element.childNodes);
      return;
    }

    [...element.attributes].forEach((attribute) => {
      if (attribute.name.toLowerCase().startsWith("on")) {
        element.removeAttribute(attribute.name);
      }
    });

    if (element.tagName === "A") {
      const href = element.getAttribute("href") || "";
      if (!/^https?:\/\//i.test(href)) {
        element.removeAttribute("href");
      } else {
        element.setAttribute("rel", "noreferrer");
        element.setAttribute("target", "_blank");
      }
    }

    if (element.tagName === "IMG") {
      const source = element.getAttribute("src") || "";
      if (/^data:|^javascript:/i.test(source)) {
        element.remove();
      } else {
        element.setAttribute("src", imageUrl(source));
        element.setAttribute("loading", "lazy");
        element.setAttribute(
          "alt",
          element.getAttribute("alt") || "Ảnh chi tiết sản phẩm",
        );
      }
    }
  });

  return parsed.body.innerHTML;
}

function ProductRichContent({ value, fallback }) {
  const html = useMemo(() => renderProductDetailHtml(value), [value]);

  if (!html) {
    return <p>{fallback}</p>;
  }

  return (
    <div
      className="product-rich-detail"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Icon({ name, size = 18 }) {
  const paths = {
    heart: (
      <path d="M20.8 8.7c0 5.5-8.8 10.5-8.8 10.5S3.2 14.2 3.2 8.7A4.7 4.7 0 0 1 12 6.1a4.7 4.7 0 0 1 8.8 2.6Z" />
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="2.5" />
        <circle cx="6" cy="12" r="2.5" />
        <circle cx="18" cy="19" r="2.5" />
        <path d="m8.2 10.8 7.5-4.5M8.2 13.2l7.5 4.5" />
      </>
    ),
    truck: (
      <>
        <path d="M3 6h11v10H3zM14 10h3l3 3v3h-6z" />
        <circle cx="7" cy="18" r="1.7" />
        <circle cx="17" cy="18" r="1.7" />
      </>
    ),
    shield: (
      <path d="M12 3 20 6v5c0 5-3.3 8.2-8 10-4.7-1.8-8-5-8-10V6l8-3Zm-3 9 2 2 4-4" />
    ),
    refresh: (
      <path d="M20 11a8 8 0 0 0-14.7-3L3 11m0 0V6m0 5h5M4 13a8 8 0 0 0 14.7 3L21 13m0 0v5m0-5h-5" />
    ),
  };
  return (
    <svg
      className="product-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function ProductDetail() {
  const { alias } = useParams();
  const { onOpenAuth = () => {} } = useOutletContext() || {};
  const { addToCart: addCartItem, user } = useCart();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [clinicServices, setClinicServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeImage, setActiveImage] = useState("");
  const [isHovered, setIsHovered] = useState(false);

  const [selectedOption, setSelectedOption] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [loadingWishlist, setLoadingWishlist] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  const getToken = () =>
    Cookies.get("userToken") ||
    localStorage.getItem("userToken") ||
    localStorage.getItem("HOOGI_user_token") ||
    "";

  const [followed, setFollowed] = useState(false);
  const [activeTab, setActiveTab] = useState("section-mota");
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  const [timeLeft, setTimeLeft] = useState(5946); // 0 days, 1 hour, 39 mins, 6 secs
  const purchaseCardRef = useRef(null);

  const handleAuthAction = (callback) => {
    if (!user) {
      onOpenAuth();
    } else if (callback) {
      callback();
    }
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimeLeft((remaining) => (remaining > 0 ? remaining - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const time = (value) => String(value).padStart(2, "0");
  const days = Math.floor(timeLeft / 86400);
  const hours = Math.floor((timeLeft % 86400) / 3600);
  const minutes = Math.floor((timeLeft % 3600) / 60);
  const seconds = timeLeft % 60;

  useEffect(() => {
    let active = true;
    const loadProduct = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await axios.get(
          `${API_URL}/api/product-detail/${encodeURIComponent(alias)}`,
        );
        if (active) {
          const data = response.data?.data || {};
          const loadedProduct = data.product || null;
          setProduct(loadedProduct);
          setRelatedProducts(data.relatedProducts || []);
          setClinicServices(data.clinicServices || []);
          setSelectedOption(loadedProduct?.options?.[0] || "");
          setActiveImage(
            loadedProduct?.galleryImages?.[0] ||
              loadedProduct?.gallery?.[0] ||
              loadedProduct?.imagemain ||
              "",
          );
          if (loadedProduct) {
            saveRecentlyViewedProduct(loadedProduct);
          }
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              "Không thể tải thông tin sản phẩm.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProduct();
    return () => {
      active = false;
    };
  }, [alias]);

  const selectedProduct = useMemo(
    () => product || { alias, name: "" },
    [alias, product],
  );
  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      setIsWishlisted(false);
      const token = getToken();
      if (!token || !selectedProduct?.product_id) return;
      try {
        const res = await axios.get(
          `${API_URL}/api/wishlist/check/${selectedProduct.product_id}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (active && res.data?.success) {
          setIsWishlisted(Boolean(res.data.isWishlisted));
        }
      } catch (err) {
        console.error("Check wishlist status error:", err);
      }
    };
    checkStatus();
    return () => {
      active = false;
    };
  }, [selectedProduct?.product_id, user]);

  const handleToggleWishlist = async () => {
    const token = getToken();
    if (!token) {
      setToastMessage("Vui lòng đăng nhập để thực hiện chức năng này");
      setTimeout(() => setToastMessage(""), 3500);
      onOpenAuth();
      return;
    }
    if (loadingWishlist) return;

    setLoadingWishlist(true);
    try {
      const res = await axios.post(
        `${API_URL}/api/wishlist/toggle`,
        { product_id: selectedProduct.product_id },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (res.data.success) {
        setIsWishlisted(res.data.isWishlisted);
        setToastMessage(res.data.message);
        setTimeout(() => setToastMessage(""), 3500);
      }
    } catch (err) {
      console.error("Toggle wishlist error:", err);
      if (err.response?.status === 401) {
        setToastMessage("Vui lòng đăng nhập để thực hiện chức năng này");
        onOpenAuth();
      } else {
        setToastMessage(
          err.response?.data?.message || "Có lỗi xảy ra, vui lòng thử lại.",
        );
      }
      setTimeout(() => setToastMessage(""), 3500);
    } finally {
      setLoadingWishlist(false);
    }
  };

  const gallery = selectedProduct.galleryImages?.length
    ? selectedProduct.galleryImages
    : selectedProduct.gallery?.length
      ? selectedProduct.gallery
      : [selectedProduct.imagemain].filter(Boolean);
  const activeImageIndex = useMemo(() => {
    const idx = gallery.findIndex((img) => img === activeImage);
    return idx !== -1 ? idx : 0;
  }, [gallery, activeImage]);

  const setActiveImageIndex = (indexOrUpdater) => {
    const newIndex =
      typeof indexOrUpdater === "function"
        ? indexOrUpdater(activeImageIndex)
        : indexOrUpdater;
    if (gallery[newIndex]) {
      setActiveImage(gallery[newIndex]);
    }
  };

  const handleImageClick = (url) => setActiveImage(url);
  const scrollRef = useRef(null);
  const handleScrollLeft = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: -200, behavior: "smooth" });
    }
  };
  const handleScrollRight = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: 200, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (!gallery || gallery.length <= 1 || isHovered) return;

    const timer = setInterval(() => {
      setActiveImageIndex((prevIndex) =>
        prevIndex === gallery.length - 1 ? 0 : prevIndex + 1,
      );
    }, 5000);

    return () => clearInterval(timer);
  }, [gallery, isHovered, activeImageIndex]);

  useEffect(() => {
    const container = scrollRef.current;
    const thumbnail = container?.children[activeImageIndex];
    if (!container || !thumbnail) return;

    const containerRect = container.getBoundingClientRect();
    const thumbnailRect = thumbnail.getBoundingClientRect();
    const thumbnailOffset = thumbnailRect.left - containerRect.left;
    const centeredOffset = (container.clientWidth - thumbnail.clientWidth) / 2;

    container.scrollTo({
      left: container.scrollLeft + thumbnailOffset - centeredOffset,
      behavior: "smooth",
    });
  }, [activeImageIndex]);
  const displayRelatedProducts = relatedProducts.length ? relatedProducts : [];
  const sameBrandProducts = useMemo(
    () =>
      relatedProducts
        .filter(
          (item) =>
            item.brand_id === selectedProduct.brand_id ||
            (item.brandname &&
              selectedProduct.brandname &&
              item.brandname.toLowerCase() ===
                selectedProduct.brandname.toLowerCase()),
        )
        .slice(0, 5),
    [relatedProducts, selectedProduct],
  );

  const recentlyViewedProducts = useMemo(
    () =>
      relatedProducts
        .filter(
          (item) =>
            item.product_id !== selectedProduct.product_id &&
            !sameBrandProducts.some((b) => b.product_id === item.product_id),
        )
        .slice(0, 5),
    [relatedProducts, selectedProduct, sameBrandProducts],
  );
  const formatPrice = (value) =>
    `${Number(value || 0).toLocaleString("vi-VN")} đ`;
  const discount = selectedProduct.discountPercent || 0;

  const addToCart = async () => {
    if (!selectedProduct) return;
    await addCartItem(selectedProduct, quantity);
  };

  const buyNow = async () => {
    if (!selectedProduct) return;
    const added = await addCartItem(selectedProduct, quantity, {
      suppressNotification: true,
    });
    if (added) navigate("/checkout");
  };

  useEffect(() => {
    const handleScroll = () => {
      const purchaseCard = purchaseCardRef.current;
      if (!purchaseCard) return;
      setShowStickyHeader(
        window.scrollY >
          purchaseCard.getBoundingClientRect().bottom + window.scrollY,
      );
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [product]);

  if (loading) {
    return (
      <main className="product-page">
        <div className="product-shell product-loading">
          Đang tải thông tin sản phẩm...
        </div>
      </main>
    );
  }
  if (error || !product) {
    return (
      <main className="product-page">
        <div className="product-shell product-error">
          {error || "Không tìm thấy sản phẩm."}
        </div>
      </main>
    );
  }

  return (
    <main className="product-page">
      {showStickyHeader && (
        <StickyPurchaseBar
          product={selectedProduct}
          image={gallery[0]}
          formatPrice={formatPrice}
          onAddToCart={addToCart}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      )}
      <div className="product-shell">
        <nav className="product-breadcrumb" aria-label="Breadcrumb">
          <Link to="/user/home">Trang chủ</Link>
          {(selectedProduct.categoryPaths?.[0] || []).map((category) => (
            <Fragment key={category.category_id}>
              <span>›</span>
              <Link
                to={`/user/categories/${encodeURIComponent(category.alias)}`}
              >
                {category.categoryname}
              </Link>
            </Fragment>
          ))}
          <span>›</span>
          <strong>{selectedProduct.name}</strong>
        </nav>

        <div className="product-layout">
          <section className="product-main">
            <div className="product-card" ref={purchaseCardRef}>
              <div className="gallery">
                <div
                  className="gallery-stage"
                  onMouseEnter={() => setIsHovered(true)}
                  onMouseLeave={() => setIsHovered(false)}
                >
                  <img
                    className="main-product-image"
                    src={imageUrl(activeImage || gallery[0])}
                    alt={selectedProduct.name}
                  />
                  <div className="thumbnail-slider-wrapper">
                    {/* Nút mũi tên Trái */}
                    <button
                      type="button"
                      className="slider-nav-btn prev-btn"
                      onClick={handleScrollLeft}
                      aria-label="Previous"
                    >
                      ‹
                    </button>

                    {/* Container chứa danh sách ảnh phụ */}
                    <div className="thumbnail-list-container" ref={scrollRef}>
                      {gallery.map((image, index) => (
                        <div
                          key={`${image}-${index}`}
                          className={`thumbnail-item ${activeImageIndex === index ? "active" : ""}`}
                          onClick={() => setActiveImageIndex(index)}
                          onMouseEnter={() => setActiveImageIndex(index)}
                        >
                          <img
                            src={imageUrl(image)}
                            alt={`Thumbnail ${index + 1}`}
                          />
                        </div>
                      ))}
                    </div>

                    {/* Nút mũi tên Phải */}
                    <button
                      type="button"
                      className="slider-nav-btn next-btn"
                      onClick={handleScrollRight}
                      aria-label="Next"
                    >
                      ›
                    </button>
                  </div>

                  <div className="gallery-actions">
                    <button>
                      <Icon name="share" size={15} /> Chia sẻ
                    </button>
                    <button
                      type="button"
                      className={`${isWishlisted ? "is-favorite" : ""} ${loadingWishlist ? "is-loading" : ""}`}
                      onClick={handleToggleWishlist}
                      disabled={loadingWishlist}
                      aria-pressed={isWishlisted}
                      aria-label={
                        isWishlisted
                          ? "Xóa sản phẩm khỏi danh sách yêu thích"
                          : "Thêm sản phẩm vào danh sách yêu thích"
                      }
                    >
                      <Icon name="heart" size={15} />{" "}
                      {isWishlisted
                        ? "Đã yêu thích"
                        : "Thêm vào danh sách yêu thích"}
                    </button>
                    {toastMessage && (
                      <div
                        className="toast-notification"
                        style={{
                          position: "fixed",
                          bottom: "20px",
                          right: "20px",
                          backgroundColor: "#333",
                          color: "#fff",
                          padding: "10px 20px",
                          borderRadius: "5px",
                          zIndex: 9999,
                        }}
                      >
                        {toastMessage}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="purchase-info">
                <div className="brand-label">
                  <img
                    className="h-[15px]"
                    alt=""
                    width="93"
                    height="15"
                    src="https://media.hcdn.vn/hsk/icons/icon_nowfree_162x26_img_93x15_bdc3db_fit_center.png"
                    loading="eager"
                  ></img>
                  {selectedProduct.brandname || "Thương hiệu"}
                </div>
                <h1>
                  <span></span>
                  {selectedProduct.name}
                </h1>
                <p className="product-subtitle">
                  {selectedProduct.englishname || ""}
                </p>
                <p className="product-codes">
                  Số công bố: 8662/22/CBMP-QLD <span>|</span> Mã sản phẩm:
                  {selectedProduct.specs?.sku || "N/A"}
                </p>

                <div className="rating-row">
                  <b>
                    {selectedProduct.star || 0} <span>★</span>
                  </b>
                  <a href="#section-danhgia">
                    {selectedProduct.reviewCount || 0} đánh giá
                  </a>
                  <i />{" "}
                  <a href="#section-hoidap">
                    {selectedProduct.questionCount || 0} hỏi đáp
                  </a>
                </div>
                <div className="flash-deal">
                  <strong>
                    <img
                      width="20"
                      height="20"
                      src="https://img.icons8.com/fluency-systems-filled/48/ffffff/lightning-bolt.png"
                      alt="lightning-bolt"
                    />{" "}
                    FLASH DEAL
                  </strong>
                  <span>KẾT THÚC TRONG</span>
                  <b>
                    {time(days)} : {time(hours)} : {time(minutes)} :{" "}
                    {time(seconds)}
                  </b>
                </div>
                {/* <p className="gift-line">
                  Bill La Roche-Posay 390K tặng Gel rửa mặt dịu nhẹ 50ml (Số có
                  hạn)
                </p> */}

                <div className="price-row">
                  <strong>
                    {formatPrice(
                      selectedProduct.pricesale ?? selectedProduct.price,
                    )}
                  </strong>
                  <string> (Đã bao gồm VAT)</string>
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    color: "#333333",
                    marginBottom: "8px",
                  }}
                >
                  Giá thị trường:{" "}
                  <span>{formatPrice(selectedProduct.price)}</span>
                  <span>
                    {" "}
                    - Tiết kiệm:{" "}
                    {formatPrice(
                      selectedProduct.price -
                        (selectedProduct.pricesale ?? selectedProduct.price),
                    )}
                    <string style={{ color: "#e85016" }}>
                      {" "}
                      ({discount}%)
                    </string>{" "}
                  </span>
                </div>

                <div className="size-row">
                  <span>Dung tích:</span>
                  {(selectedProduct.options || []).map((size) => (
                    <button
                      key={size}
                      className={selectedOption === size ? "is-selected" : ""}
                      onClick={() => setSelectedOption(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>

                <div className="quantity-row">
                  <span>Số lượng:</span>
                  <div className="quantity-control">
                    <button
                      onClick={() =>
                        setQuantity((value) => Math.max(1, value - 1))
                      }
                    >
                      −
                    </button>
                    <b
                      style={{
                        width: "20px",
                        justifyContent: "center",
                        display: "flex",
                      }}
                    >
                      {quantity}
                    </b>
                    <button onClick={() => setQuantity((value) => value + 1)}>
                      +
                    </button>
                  </div>
                </div>
                <div className="delivery-note">
                  <b>⚡ NowFree Giao Hàng Miễn Phí 2H</b>
                  <span>
                    Bạn muốn nhận hàng trước 10h hôm nay. Đặt hàng trước 8h và
                    chọn giao hàng 2H để được hoàn toàn. Xem thêm
                  </span>
                </div>
                <div className="buy-actions">
                  <button className="cart-button" onClick={addToCart}>
                    🛒 GIỎ HÀNG
                  </button>
                  <button
                    className="buy-button"
                    onClick={() => {
                      if (!user) {
                        onOpenAuth();
                        return;
                      }
                      buyNow();
                    }}
                  >
                    MUA NGAY NOWFREE 2H<small>Trả trễ tặng 100k</small>
                  </button>
                </div>
              </div>
            </div>

            <ProductDescription
              key={selectedProduct.product_id || selectedProduct.alias}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              product={selectedProduct}
              stickyVisible={showStickyHeader}
            />
            <ReviewSection
              reviews={selectedProduct.reviews || []}
              productId={selectedProduct.product_id}
              user={user}
              onWriteReview={() => handleAuthAction()}
              onOpenAuth={onOpenAuth}
            />
            <QuestionsSection
              questions={selectedProduct.questions || []}
              productId={selectedProduct.product_id}
              user={user}
              onOpenAuth={onOpenAuth}
            />
            <SuggestedProducts
              addToCart={(item) => addCartItem(item, 1)}
              products={displayRelatedProducts}
              formatPrice={formatPrice}
            />
          </section>

          <aside className="product-sidebar">
            <ShippingWidget />
            <div className="sidebar-card brand-card">
              <div>
                {selectedProduct.brandlogo ? (
                  <img
                    src={imageUrl(selectedProduct.brandlogo)}
                    alt={selectedProduct.brandname || "Thương hiệu"}
                  />
                ) : (
                  <span>{selectedProduct.brandname || "Thương hiệu"}</span>
                )}
              </div>
              <div className="brand-follow">
                <button onClick={() => setFollowed((value) => !value)}>
                  {followed ? "Đang theo dõi" : "Theo dõi +"}
                </button>
                <span>25.760</span>
              </div>
            </div>

            <ProductWidgetList
              title="Sản phẩm cùng thương hiệu"
              products={sameBrandProducts}
              formatPrice={formatPrice}
            />

            <ProductWidgetList
              title="Sản phẩm xem cùng"
              products={
                recentlyViewedProducts.length
                  ? recentlyViewedProducts
                  : displayRelatedProducts
              }
              formatPrice={formatPrice}
            />

            <ClinicServiceWidgetList
              services={clinicServices}
              formatPrice={formatPrice}
            />
          </aside>
        </div>
      </div>
    </main>
  );
}

function StickyPurchaseBar({
  product,
  image,
  formatPrice,
  onAddToCart,
  activeTab,
  onTabChange,
}) {
  const tabs = PRODUCT_TABS;

  const handleTabClick = (key) => {
    onTabChange(key);
    scrollToProductSection(key);
  };

  return (
    <div className="sticky-purchase-bar">
      <div className="sticky-purchase-main">
        <div className="sticky-product-summary">
          <img src={imageUrl(image)} alt="" />
          <div className="sticky-product-info">
            <strong>{product.name}</strong>
            <div className="sticky-product-price-inline">
              <strong>{formatPrice(product.pricesale ?? product.price)}</strong>
              {Number(product.price) > Number(product.pricesale) && (
                <del>{formatPrice(product.price)}</del>
              )}
              <div className="sticky-product-brand">
                <span> | {product.brandname || "Thương hiệu"}</span>
              </div>
            </div>
          </div>
        </div>

        <button type="button" onClick={onAddToCart}>
          <img
            width="18"
            height="18"
            src="https://img.icons8.com/material-rounded/24/ffffff/shopping-cart.png"
            alt="shopping-cart"
          />{" "}
          THÊM VÀO GIỎ HÀNG
        </button>
      </div>
      <nav className="sticky-purchase-tabs" aria-label="Điều hướng sản phẩm">
        {tabs.map(([key, label]) => (
          <button
            type="button"
            key={key}
            className={activeTab === key ? "active" : ""}
            onClick={() => handleTabClick(key)}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function ShippingWidget() {
  const benefits = [
    {
      icon: "https://media.hcdn.vn/hsk/icons/delivery-120-minutes-100x100.png",
      title: "Giao nhanh 2H",
      text: "Giao nhanh miễn phí 2H, trên 100.000đ",
    },
    {
      icon: "https://media.hcdn.vn/hsk/icons/img_quality_3_100x100.png",
      title: "Cam kết 100% chính hãng",
      text: "HOOGI đền bù 100% hàng giả nếu bạn phát hiện",
    },
    {
      icon: "https://media.hcdn.vn/hsk/icons/img_quality_2_100x100.png",
      title: "Giao hàng miễn phí",
      text: "Đơn từ 60.000đ toàn quốc",
    },
    {
      icon: "https://media.hcdn.vn/hsk/icons/img_quality_44_100x100.png",
      title: "Đổi trả trong 30 ngày",
      text: "Đổi trả dễ dàng, nhanh chóng",
    },
  ];
  return (
    <div className="sidebar-card shipping-card">
      <h2>
        <span>—</span> MIỄN PHÍ VẬN CHUYỂN <span>—</span>
      </h2>
      {benefits.map((item) => (
        <div className="benefit" key={item.title}>
          <span className="benefit-icon-1">
            <img
              className="shrink-0"
              width="100"
              height="100"
              alt=""
              src={item.icon}
              loading="eager"
            />
          </span>
          <p>
            <b>{item.title}</b>
            <small>{item.text}</small>
          </p>
        </div>
      ))}
    </div>
  );
}

function ProductDescription({
  activeTab,
  setActiveTab,
  product,
  stickyVisible,
}) {
  const [isDetailExpanded, setIsDetailExpanded] = useState(false);
  const detailHtml = useMemo(
    () => renderProductDetailHtml(product.detail),
    [product.detail],
  );

  const tabs = PRODUCT_TABS;

  useEffect(() => {
    const sections = PRODUCT_TABS.map(([id]) =>
      document.getElementById(id),
    ).filter(Boolean);
    if (!sections.length) return undefined;

    const stickyBar = document.querySelector(".sticky-purchase-bar");
    const stickyHeight = stickyBar?.getBoundingClientRect().height || 0;
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleSections = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (first, second) =>
              first.boundingClientRect.top - second.boundingClientRect.top,
          );
        if (visibleSections[0]) {
          setActiveTab(visibleSections[0].target.id);
        }
      },
      {
        rootMargin: `-${stickyHeight + 8}px 0px -65% 0px`,
        threshold: [0, 0.1, 0.5],
      },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [product.product_id, product.alias, stickyVisible, setActiveTab]);

  const scrollToSection = (key) => {
    setActiveTab(key);
    scrollToProductSection(key);
  };

  return (
    <div className="product-content-stack">
      <section className="description-card content-panel" id="section-mota">
        <nav
          className="description-tabs"
          aria-label="Điều hướng nội dung sản phẩm"
        >
          {tabs.map(([key, label]) => (
            <button
              key={key}
              className={activeTab === key ? "active" : ""}
              onClick={() => scrollToSection(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        {/* <h2 className="panel-title">Mô tả sản phẩm</h2> */}
        <div className="description-content">
          <p>
            {product.description?.replace(/&nbsp;/g, " ") ||
              product.detail?.replace(/&nbsp;/g, " ") ||
              "Chưa có mô tả sản phẩm."}
          </p>
          <div
            className={`product-detail-collapsible ${
              isDetailExpanded ? "is-expanded" : ""
            }`}
          >
            {detailHtml ? (
              <div
                className="product-rich-detail"
                dangerouslySetInnerHTML={{
                  __html: detailHtml.replace(/&nbsp;/g, " "),
                }}
              />
            ) : (
              <p>Chưa có chi tiết sản phẩm.</p>
            )}
          </div>
          <div className="notice-box">
            <h3>Làm sao để phân biệt hàng có trộn hay không?</h3>
            <ul>
              <li>
                Hàng trộn sẽ không thể{" "}
                <strong>xuất hoá đơn GTGT (VAT) 100%</strong> được do có hàng
                không nguồn gốc trong đó.
              </li>
              <li>
                Tại HOOGI, 100% hàng bán ra sẽ được{" "}
                <strong>xuất hoá đơn GTGT</strong> cho dù khách hàng có lấy hay
                không. Nếu có nhu cầu lấy hoá đơn GTGT, quý khách vui lòng cung
                cấp thông tin xuất hóa đơn trong vòng 30 phút sau khi nhận hàng
                và trước 22h30 cùng ngày. 30 phút sau khi giao hàng thành công,
                hệ thống HOOGI sẽ tự động xuất hết hoá đơn cho những hàng hoá mà
                khách hàng không đăng kí lấy hoá đơn.
              </li>
              <li>
                Do <strong>100%</strong> hàng hóa bán ra đều được xuất hết hóa
                đơn GTGT trong ngày nên đảm bảo 100% hàng tại HOOGI là hàng
                chính hãng có nguồn gốc rõ ràng.
              </li>
            </ul>
          </div>
          {detailHtml && (
            <button
              type="button"
              className="product-detail-toggle"
              onClick={() => setIsDetailExpanded((expanded) => !expanded)}
              aria-expanded={isDetailExpanded}
            >
              {isDetailExpanded ? "Thu gọn" : "Xem thêm"}
              <span aria-hidden="true">
                {isDetailExpanded ? (
                  <img
                    width="18"
                    height="18"
                    src="https://img.icons8.com/ios-glyphs/30/1677c8/circled-chevron-up.png"
                    alt="circled-chevron-up"
                  />
                ) : (
                  <img
                    width="18"
                    height="18"
                    src="https://img.icons8.com/ios-glyphs/30/1677c8/circled-chevron-down.png"
                    alt="circled-chevron-down"
                  />
                )}
              </span>
            </button>
          )}
        </div>
      </section>
      <section className="description-card content-panel" id="section-thongso">
        <h2 className="panel-title">Thông số sản phẩm</h2>
        <div className="description-content">
          <InfoTable product={product} />
        </div>
      </section>
      <section
        className="description-card content-panel"
        id="section-thanhphan"
      >
        <h2 className="panel-title">Thành phần sản phẩm</h2>
        <div className="description-content">
          <ProductRichContent
            value={product.ingredients.replace(/&nbsp;/g, " ")}
            fallback="Chưa có thông tin thành phần sản phẩm."
          />
        </div>
      </section>
      <section className="description-card content-panel" id="section-hdsd">
        <h2 className="panel-title">Hướng dẫn sử dụng</h2>
        <div className="description-content">
          <ProductRichContent
            value={product.usageguide.replace(/&nbsp;/g, " ")}
            fallback="Chưa có hướng dẫn sử dụng."
          />
        </div>
      </section>
    </div>
  );
}

function InfoTable({ product }) {
  const rows = [
    ["Thương hiệu", product.brandname],
    ["Barcode", product.specs?.barcode],
    ["Xuất xứ", product.specs?.origin],
    ["Loại da", product.specs?.skintype],
    ["Dung tích", product.size],
    ["Đơn vị", product.specs?.unit],
  ];
  return (
    <table className="specification-table">
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th>{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReviewSection({
  reviews,
  productId,
  user,
  onWriteReview,
  onOpenAuth,
}) {
  const [filter, setFilter] = useState("Tất cả");
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState([]);
  const fileInputRef = useRef(null);
  const [showThankYouPopup, setShowThankYouPopup] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const QUESTIONS_PER_PAGE = 5;
  const REVIEWS_PER_PAGE = 5;

  const averageStar = useMemo(() => {
    if (!reviews || reviews.length === 0) return "0";
    const total = reviews.reduce((sum, r) => sum + Number(r.star || 0), 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    setCurrentPage(1); // Reset page when filter changes
    if (filter === "Tất cả") return reviews;
    const starMatch = filter.match(/(\d+)/);
    if (!starMatch) return reviews;
    const targetStar = parseInt(starMatch[1], 10);
    return reviews.filter((r) => Number(r.star) === targetStar);
  }, [reviews, filter]);

  const totalPages = Math.ceil(filteredReviews.length / REVIEWS_PER_PAGE);
  const paginatedReviews = filteredReviews.slice(
    (currentPage - 1) * REVIEWS_PER_PAGE,
    currentPage * REVIEWS_PER_PAGE,
  );

  const starLabels = {
    1: "Rất tệ",
    2: "Tệ",
    3: "Bình thường",
    4: "Hài lòng",
    5: "Rất hài lòng",
  };

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    const newImages = files.slice(0, 5 - images.length).map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setImages((prev) => [...prev, ...newImages].slice(0, 5));
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }

    try {
      const formData = new FormData();
      formData.append("product_id", productId);
      formData.append("account_id", user.account_id);
      formData.append("star", rating);
      formData.append("reviewcontent", comment);

      if (images[0]) formData.append("image", images[0].file);

      await axios.post(`${API_URL}/api/product-review`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
          Authorization: `Bearer ${localStorage.getItem("HOOGI_user_token") || ""}`,
        },
      });

      setShowReviewForm(false);
      setComment("");
      setImages([]);
      setRating(5);
      setShowThankYouPopup(true);
    } catch (err) {
      console.error(err);
      alert("Có lỗi xảy ra khi gửi đánh giá.");
    }
  };

  return (
    <section className="content-section review-section" id="section-danhgia">
      <div className="section-heading">
        <h2>
          Đánh giá <small>({reviews.length})</small>
        </h2>
        <button
          type="button"
          className="outline-button"
          onClick={() => {
            onWriteReview();
            setShowReviewForm((prev) => !prev);
          }}
        >
          Viết đánh giá
        </button>
      </div>

      {showReviewForm && (
        <form className="review-form-container" onSubmit={handleSubmitReview}>
          <div className="review-form-group">
            <label className="review-form-label">Đánh giá sản phẩm này *</label>
            <div className="review-form-stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  className={(hoverRating || rating) >= star ? "active" : ""}
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                >
                  ★
                </button>
              ))}
              <span className="review-form-star-label">
                {starLabels[hoverRating || rating]}
              </span>
            </div>
          </div>

          <div className="review-form-group">
            <div className="review-textarea-header">
              <label className="review-form-label" style={{ margin: 0 }}>
                Mô tả nhận xét *
              </label>
              <span>Ký tự còn lại {2500 - comment.length}</span>
            </div>
            <textarea
              className="review-form-textarea"
              placeholder="Nhập mô tả tại đây"
              maxLength={2500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required
            />
          </div>

          <div className="review-form-group">
            <div className="review-upload-section">
              <span className="review-upload-label">
                Thêm hình ảnh nếu có (Tối đa 5 hình)
              </span>
              <button
                type="button"
                className="review-upload-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Thêm ảnh{" "}
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </button>
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: "none" }}
                accept="image/*"
                multiple
                onChange={handleImageChange}
              />
            </div>
            {images.length > 0 && (
              <div className="review-previews">
                {images.map((img, idx) => (
                  <div key={idx} className="review-preview-thumb">
                    <img src={img.preview} alt="preview" />
                    <button
                      type="button"
                      className="review-preview-remove"
                      onClick={() => removeImage(idx)}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="review-form-actions">
            <button
              type="button"
              className="review-cancel-btn"
              onClick={() => setShowReviewForm(false)}
            >
              Bỏ qua
            </button>
            <button type="submit" className="review-submit-btn">
              Gửi
            </button>
          </div>
        </form>
      )}
      {showThankYouPopup && (
        <div className="thankyou-modal-overlay">
          <div className="thankyou-modal">
            <div className="thankyou-icon-wrapper">✓</div>
            <h3>Cảm ơn đánh giá của bạn!</h3>
            <p>
              Đánh giá của bạn đã được gửi thành công và sẽ được hiển thị sau
              khi kiểm duyệt.
            </p>
            <button
              type="button"
              className="thankyou-btn"
              onClick={() => {
                setShowThankYouPopup(false);
                window.location.reload();
              }}
            >
              Hoàn tất
            </button>
          </div>
        </div>
      )}
      <div className="review-summary">
        <div className="review-score">
          <strong>{averageStar}</strong>
          <span>/ 5 ★</span>
          <small>{reviews.length} đánh giá</small>
        </div>
        <div className="review-filters">
          {["Tất cả", "5 sao", "4 sao", "3 sao", "2 sao", "1 sao"].map(
            (item) => (
              <button
                className={filter === item ? "active" : ""}
                key={item}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="review-list">
        {paginatedReviews.length === 0 ? (
          <p
            className="no-reviews"
            style={{ padding: "20px", textAlign: "center", color: "#666" }}
          >
            Hiện chưa có đánh giá nào phù hợp.
          </p>
        ) : (
          paginatedReviews.map((review) => (
            <article className="review-item" key={review.productreview_id}>
              <div className="review-author">
                <span className="avatar">
                  {(review.reviewername || review.account_fullname || "?")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <div>
                  <b>
                    {review.reviewername ||
                      review.account_fullname ||
                      "Khách hàng"}
                  </b>
                  <small>
                    {review.createddate
                      ? new Date(review.createddate).toLocaleDateString("vi-VN")
                      : ""}{" "}
                    {review.isverifiedpurchase && <em>✓ Đã mua hàng</em>}
                  </small>
                </div>
              </div>
              <div className="review-stars">{"★".repeat(review.star || 0)}</div>
              <p>{review.reviewcontent}</p>
              <img src={imageUrl(review.images)} alt="Review" />
              {review.reply && (
                <div className="admin-reply">
                  <b>HOOGI</b>
                  <span>{review.reply}</span>
                  <small style={{ color: "#9c9898", fontSize: "12px" }}>
                    {review.replydate
                      ? new Date(review.replydate).toLocaleString("vi-VN", {
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </small>
                </div>
              )}
            </article>
          ))
        )}
      </div>
      {totalPages > 1 && (
        <div className="pagination">
          <button
            disabled={currentPage === 1}
            onClick={() => {
              setCurrentPage(currentPage - 1);
              scrollToProductSection("section-danhgia");
            }}
          >
            Trước
          </button>
          {[...Array(totalPages)].map((_, i) => (
            <button
              key={i + 1}
              className={currentPage === i + 1 ? "active" : ""}
              onClick={() => {
                setCurrentPage(i + 1);
                scrollToProductSection("section-danhgia");
              }}
            >
              {i + 1}
            </button>
          ))}
          <button
            disabled={currentPage === totalPages}
            onClick={() => {
              setCurrentPage(currentPage + 1);
              scrollToProductSection("section-danhgia");
            }}
          >
            Tiếp
          </button>
        </div>
      )}
    </section>
  );
}

function QuestionsSection({ questions, productId, user, onOpenAuth }) {
  const [questionText, setQuestionText] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showThankYouPopup, setShowThankYouPopup] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const QUESTIONS_PER_PAGE = 5;

  const handleSubmitQuestion = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!questionText.trim()) return;

    try {
      await axios.post(
        `${API_URL}/api/product-qa`,
        {
          product_id: productId,
          account_id: user.account_id,
          question: questionText,
          isactive: true,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("HOOGI_user_token") || ""}`,
          },
        },
      );
      setQuestionText("");
      setShowThankYouPopup(true);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err?.response?.data?.message ||
          "Có lỗi xảy ra khi gửi câu hỏi. Vui lòng thử lại sau.",
      );
    }
  };

  const totalPages = Math.ceil(questions.length / QUESTIONS_PER_PAGE);
  const paginatedQuestions = questions.slice(
    (currentPage - 1) * QUESTIONS_PER_PAGE,
    currentPage * QUESTIONS_PER_PAGE,
  );

  return (
    <section className="content-section questions-section" id="section-hoidap">
      <div className="section-heading">
        <h2>
          Hỏi đáp <small>({questions.length})</small>
        </h2>
      </div>
      <form className="question-form" onSubmit={handleSubmitQuestion}>
        <input
          style={{ backgroundColor: "#FFFFFF" }}
          placeholder="Nhập câu hỏi của bạn về sản phẩm..."
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
        />
        <button type="submit">Gửi câu hỏi</button>
      </form>
      {errorMessage && (
        <div style={{ color: "#dc3545", marginTop: "8px", fontSize: "14px" }}>
          {errorMessage}
        </div>
      )}
      {paginatedQuestions.map((item, index) => {
        const userName =
          item.account_fullname || item.account_username || "Khách hàng";
        return (
          <article
            className="question-item"
            key={item.qa_id || item.id || index}
          >
            <div className="qa-item-header">
              <div className="qa-avatar">{getInitials(userName)}</div>
              <div className="question-body">
                <div className="qa-user-name">{userName}</div>
                <div className="qa-question-content">{item.question}</div>
                <div className="qa-meta">
                  <span className="qa-date">
                    {item.createdat
                      ? new Date(item.createdat).toLocaleString("vi-VN", {
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </div>
              </div>
            </div>

            {item.answer && (
              <div className="answer-wrapper">
                <div className="answer-shop-name">HOOGI</div>
                <div className="answer-content">{item.answer}</div>
                <div className="qa-meta">
                  <span className="qa-date">
                    {item.answeredat
                      ? new Date(item.answeredat).toLocaleString("vi-VN", {
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : ""}
                  </span>
                </div>
              </div>
            )}
          </article>
        );
      })}
      {totalPages > 1 && (
        <div className="pagination">
          <button
            disabled={currentPage === 1}
            onClick={() => {
              setCurrentPage(currentPage - 1);
              scrollToProductSection("section-hoidap");
            }}
          >
            Trước
          </button>
          {[...Array(totalPages)].map((_, i) => (
            <button
              key={i + 1}
              className={currentPage === i + 1 ? "active" : ""}
              onClick={() => {
                setCurrentPage(i + 1);
                scrollToProductSection("section-hoidap");
              }}
            >
              {i + 1}
            </button>
          ))}
          <button
            disabled={currentPage === totalPages}
            onClick={() => {
              setCurrentPage(currentPage + 1);
              scrollToProductSection("section-hoidap");
            }}
          >
            Tiếp
          </button>
        </div>
      )}

      {showThankYouPopup && (
        <div className="thankyou-modal-overlay">
          <div className="thankyou-modal">
            <div className="thankyou-icon-wrapper">✓</div>
            <h3>Cảm ơn câu hỏi của bạn!</h3>
            <p>
              Câu hỏi của bạn đã được gửi thành công và sẽ được quản trị viên
              phản hồi sớm nhất.
            </p>
            <button
              type="button"
              className="thankyou-btn"
              onClick={() => {
                setShowThankYouPopup(false);
                window.location.reload();
              }}
            >
              Hoàn tất
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function ProductCarousel({
  children,
  pageSize = 5,
  tabletPageSize = 3,
  mobilePageSize = 2,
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
    if (pages.length < 2) return undefined;
    const interval = window.setInterval(() => {
      if (!pauseAutoSlide.current) {
        setActivePage((page) => (page + 1) % pages.length);
      }
    }, 6000);
    return () => window.clearInterval(interval);
  }, [pages.length]);

  if (!items.length) return null;

  return (
    <div
      className="suggested-carousel"
      onMouseEnter={() => {
        pauseAutoSlide.current = true;
      }}
      onMouseLeave={() => {
        pauseAutoSlide.current = false;
      }}
    >
      {pages.length > 1 && (
        <button
          type="button"
          className="suggested-carousel-btn suggested-carousel-btn--left"
          onClick={() =>
            setActivePage((p) => (p - 1 + pages.length) % pages.length)
          }
          aria-label="Sản phẩm trước"
        >
          ‹
        </button>
      )}
      <div className="suggested-carousel-viewport">
        <div
          className="suggested-carousel-track"
          style={{ transform: `translateX(-${visiblePage * 100}%)` }}
        >
          {pages.map((pageItems, pageIndex) => (
            <div
              className="suggested-carousel-page"
              key={pageIndex}
              style={{
                gridTemplateColumns: `repeat(${itemsPerPage}, minmax(0, 1fr))`,
              }}
            >
              {pageItems}
            </div>
          ))}
        </div>
      </div>
      {pages.length > 1 && (
        <button
          type="button"
          className="suggested-carousel-btn suggested-carousel-btn--right"
          onClick={() => setActivePage((p) => (p + 1) % pages.length)}
          aria-label="Sản phẩm tiếp theo"
        >
          ›
        </button>
      )}
    </div>
  );
}

function SuggestedProducts({ addToCart, products, formatPrice }) {
  return (
    <section className="suggested-section">
      <div className="section-heading">
        <h2>Có thể bạn thích</h2>
      </div>
      <ProductCarousel pageSize={5} tabletPageSize={3} mobilePageSize={2}>
        {products.map((item) => {
          const price = Number(item.price || 0);
          const priceSale = Number(item.pricesale ?? item.price ?? 0);
          const discount =
            price > 0 && priceSale < price
              ? Math.round((1 - priceSale / price) * 100)
              : 0;

          return (
            <article className="suggested-item" key={item.product_id}>
              <Link
                to={`/products/${item.alias}`}
                style={{
                  textDecoration: "none",
                  color: "inherit",
                  display: "block",
                }}
              >
                <div className="suggested-image">
                  <img src={imageUrl(item.imagemain)} alt={item.name} />
                  {discount > 0 && <span>-{discount}%</span>}
                </div>
                <div className="suggested-prices">
                  <strong>{formatPrice(priceSale)}</strong>
                  {price > priceSale && <del>{formatPrice(price)}</del>}
                </div>
                <div className="suggested-brand">
                  {item.brandname || "Thương hiệu"}
                </div>
                <p>{item.name}</p>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await addToCart(item);
                }}
              >
                Thêm vào giỏ
              </button>
            </article>
          );
        })}
      </ProductCarousel>
    </section>
  );
}

function ProductWidgetList({ title, products, formatPrice }) {
  if (!products || products.length === 0) return null;

  return (
    <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 hover:border-orange-400 transition-colors">
      <h3 className="text-base font-bold text-gray-800 mb-3">{title}</h3>
      <div className="flex flex-col">
        {products.map((item) => {
          const p = Number(item.price || 0);
          const ps = Number(item.pricesale ?? item.price ?? 0);
          const disc = p > 0 && ps < p ? Math.round((1 - ps / p) * 100) : 0;
          const salePrice = ps;

          return (
            <Link
              to={`/products/${item.alias}`}
              key={item.product_id}
              className="product-widget-item"
            >
              <div className="product-widget-image">
                <img src={imageUrl(item.imagemain)} alt={item.name} />
                {disc > 0 && (
                  <span className="product-widget-discount">-{disc}%</span>
                )}
              </div>
              <div className="product-widget-content">
                <div className="product-widget-price">
                  <span>{formatPrice(salePrice)}</span>
                  {p > salePrice && <del>{formatPrice(p)}</del>}
                </div>
                <div className="product-widget-brand">
                  {item.brandname || "Thương hiệu"}
                </div>
                <p className="product-widget-name">{item.name}</p>
                {disc > 20 && (
                  <div className="product-widget-gift">Quà tặng hấp dẫn</div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function ClinicServiceWidgetList({ services, formatPrice }) {
  if (!services || services.length === 0) return null;

  return (
    <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 hover:border-emerald-600 transition-colors mb-4 product-detail-page">
      <h3 className="text-base font-bold text-gray-800 mb-3">
        Dịch vụ gợi ý cho bạn
      </h3>
      <div className="flex flex-col">
        {services.map((service) => {
          const price = Number(service.pricesale ?? service.price ?? 0);
          return (
            <Link
              key={service.service_id}
              to={`/user/clinic-services/${encodeURIComponent(service.alias || service.service_id)}`}
              className="related-item-vertical"
            >
              <div className="related-image-container">
                <img
                  src={imageUrl(service.imagemain)}
                  alt={service.servicename}
                />
              </div>
              <div className="related-price">{formatPrice(price)}</div>
              <div className="related-name">{service.servicename}</div>
              <div className="related-metrics-row">
                <span className="related-star-badge">
                  ★ {service.star || "5.0"} ({service.reviewcount || 0})
                </span>
                <span className="related-sales">
                  🛒{" "}
                  {service.bookingcount
                    ? Number(service.bookingcount).toLocaleString("vi-VN")
                    : "234.5k"}{" "}
                  người mua
                </span>
              </div>
              <div className="related-duration">
                ⏱ {service.sessions || "1 Lần"} |{" "}
                {service.duration || "54 phút"}
              </div>
            </Link>
          );
        })}
      </div>

      <span className="text-xs text-gray-500 hover:text-[#006838] cursor-pointer text-center block pt-1 font-medium">
        Xem thêm
      </span>
    </div>
  );
}

export default ProductDetail;
