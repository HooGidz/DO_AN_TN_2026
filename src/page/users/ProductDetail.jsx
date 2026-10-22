import axios from "axios";
import { Children, Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const productImages = [
  "/media/products/kem-duong-la-roche-posay-giup-phuc-hoi-da-da-cong-dung-40ml-1791701598055-691225633.jpg",
  "/media/products/gel-rua-mat-la-roche-posay-danh-cho-da-dau-nhay-cam-400ml-1792133725333-5827662.jpg",
  "/media/products/kem-chong-nang-la-roche-posay-pho-rong-nang-tong-kiem-dau-50ml-1792136910833-62609355.jpg",
  "/media/products/serum-la-roche-posay-giam-tham-nam-duong-sang-da-30ml-1792133795445-493572131.png",
];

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
  const { setCartCount = () => {} } = useOutletContext() || {};
  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [clinicServices, setClinicServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedOption, setSelectedOption] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [favorite, setFavorite] = useState(false);
  const [followed, setFollowed] = useState(false);
  const [activeTab, setActiveTab] = useState("section-mota");
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  const [timeLeft, setTimeLeft] = useState(5946); // 0 days, 1 hour, 39 mins, 6 secs
  const purchaseCardRef = useRef(null);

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
          setProduct(data.product || null);
          setRelatedProducts(data.relatedProducts || []);
          setClinicServices(data.clinicServices || []);
          setSelectedOption(data.product?.options?.[0] || "");
          setSelectedImage(0);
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
  const gallery = selectedProduct.gallery?.length
    ? selectedProduct.gallery
    : productImages;
  const displayRelatedProducts = relatedProducts.length ? relatedProducts : [];
  const sameBrandProducts = useMemo(
    () =>
      relatedProducts.filter(
        (item) =>
          item.brand_id === selectedProduct.brand_id ||
          (item.brandname &&
            selectedProduct.brandname &&
            item.brandname.toLowerCase() ===
              selectedProduct.brandname.toLowerCase()),
      ).slice(0, 5),
    [relatedProducts, selectedProduct],
  );

  const recentlyViewedProducts = useMemo(
    () =>
      relatedProducts.filter(
        (item) =>
          item.product_id !== selectedProduct.product_id &&
          !sameBrandProducts.some((b) => b.product_id === item.product_id),
      ).slice(0, 5),
    [relatedProducts, selectedProduct, sameBrandProducts],
  );
  const formatPrice = (value) =>
    `${Number(value || 0).toLocaleString("vi-VN")} đ`;
  const discount = selectedProduct.discountPercent || 0;

  const addToCart = () => setCartCount((count) => count + quantity);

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
          <Link to="/user/trang-chu">Trang chủ</Link>
          {(selectedProduct.categoryPaths?.[0] || []).map((category) => (
            <Fragment key={category.category_id}>
              <span>›</span>
              <Link to={`/user/danh-muc/${encodeURIComponent(category.alias)}`}>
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
                <div className="gallery-thumbnails">
                  {gallery.map((image, index) => (
                    <button
                      className={selectedImage === index ? "is-active" : ""}
                      key={image}
                      onClick={() => setSelectedImage(index)}
                      aria-label={`Xem ảnh ${index + 1}`}
                    >
                      <img src={imageUrl(image)} alt="" />
                    </button>
                  ))}
                </div>
                <div className="gallery-stage">
                  <div className="image-badges">
                    <span>✓ Chính hãng</span>
                    <span>NowFree 2H</span>
                  </div>
                  <img
                    className="main-product-image"
                    src={imageUrl(gallery[selectedImage] || gallery[0])}
                    alt={selectedProduct.name}
                  />
                  <p className="real-photo-title">
                    Hình ảnh thực tế từ khách hàng
                  </p>
                  <div className="real-photos">
                    {gallery.map((image) => (
                      <img key={`real-${image}`} src={imageUrl(image)} alt="" />
                    ))}
                  </div>
                  <div className="gallery-actions">
                    <button>
                      <Icon name="share" size={15} /> Chia sẻ
                    </button>
                    <button
                      className={favorite ? "is-favorite" : ""}
                      onClick={() => setFavorite((value) => !value)}
                    >
                      <Icon name="heart" size={15} />{" "}
                      {favorite
                        ? "Đã yêu thích"
                        : "Thêm vào danh sách yêu thích"}
                    </button>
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
                    <b>{quantity}</b>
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
                  <button className="buy-button" onClick={addToCart}>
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
            <ReviewSection reviews={selectedProduct.reviews || []} />
            <QuestionsSection questions={selectedProduct.questions || []} />
            <SuggestedProducts
              addToCart={addToCart}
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
          <img width="18" height="18" src="https://img.icons8.com/material-rounded/24/ffffff/shopping-cart.png" alt="shopping-cart"/> THÊM VÀO GIỎ HÀNG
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
    ["truck", "Giao nhanh 2H", "Giao nhanh miễn phí 2H, trên 100.000đ"],
    [
      "shield",
      "Cam kết 100% chính hãng",
      "HooGi đền bù 100% hàng giả nếu bạn phát hiện",
    ],
    ["truck", "Giao hàng miễn phí", "Đơn từ 60.000đ toàn quốc"],
    ["refresh", "Đổi trả trong 30 ngày", "Đổi trả dễ dàng, nhanh chóng"],
  ];
  return (
    <div className="sidebar-card shipping-card">
      <h2>
        <span>—</span> MIỄN PHÍ VẬN CHUYỂN <span>—</span>
      </h2>
      {benefits.map(([icon, title, text]) => (
        <div className="benefit" key={title}>
          <span className="benefit-icon">
            <Icon name={icon} size={23} />
          </span>
          <p>
            <b>{title}</b>
            <small>{text}</small>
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
                Hàng trộn sẽ không thể <strong>xuất hoá đơn GTGT (VAT) 100%</strong> được do có hàng không nguồn gốc trong đó.
              </li>
              <li>
                Tại HooGi, 100% hàng bán ra sẽ được <strong>xuất hoá đơn GTGT</strong> cho dù khách hàng có lấy hay không. Nếu có nhu cầu lấy hoá đơn GTGT, quý khách vui lòng cung cấp thông tin xuất hóa đơn trong vòng 30 phút sau khi nhận hàng và trước 22h30 cùng ngày. 30 phút sau khi giao hàng thành công, hệ thống HooGi sẽ tự động xuất hết hoá đơn cho những hàng hoá mà khách hàng không đăng kí lấy hoá đơn.
              </li>
              <li>
                Do <strong>100%</strong> hàng hóa bán ra đều được xuất hết hóa đơn GTGT trong ngày nên đảm bảo 100% hàng tại HooGi là hàng chính hãng có nguồn gốc rõ ràng.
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

function ReviewSection({ reviews }) {
  const [filter, setFilter] = useState("Tất cả");
  return (
    <section className="content-section review-section" id="section-danhgia">
      <div className="section-heading">
        <h2>Đánh giá <small>({reviews.length})</small></h2>
        <button className="outline-button">Viết đánh giá</button>
      </div>
      <div className="review-summary">
        <div className="review-score">
          <strong>4.9</strong>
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
        {reviews.map((review) => (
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
            <div className="admin-reply">
              <b>HooGi</b>
              <span>
                {review.reply || "Chưa có phản hồi từ HooGi."}
              </span>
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
          </article>
        ))}
      </div>
      <div className="pagination">
        <button className="active">1</button>
        <button>2</button>
        <button>3</button>
        <span>...</span>
        <button>Tiếp</button>
      </div>
    </section>
  );
}

function QuestionsSection({ questions }) {
  return (
    <section className="content-section questions-section" id="section-hoidap">
      <div className="section-heading">
        <h2>
          Hỏi đáp <small>({questions.length})</small>
        </h2>
      </div>
      <form
        className="question-form"
        onSubmit={(event) => event.preventDefault()}
      >
        <input
          style={{ backgroundColor: "#FFFFFF" }}
          placeholder="Nhập câu hỏi của bạn về sản phẩm..."
        />
        <button>Gửi câu hỏi</button>
      </form>
      {questions.map((item, index) => {
        const userName = item.account_fullname || item.account_username || "Khách hàng";
        return (
          <article className="question-item" key={item.qa_id || item.id || index}>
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
                <div className="answer-shop-name">HooGi</div>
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
    </section>
  );
}

function ProductCarousel({ children, pageSize = 5, tabletPageSize = 3, mobilePageSize = 2 }) {
  const [activePage, setActivePage] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const pauseAutoSlide = useRef(false);
  const items = Children.toArray(children);

  const itemsPerPage = viewportWidth <= 720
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
      onMouseEnter={() => { pauseAutoSlide.current = true; }}
      onMouseLeave={() => { pauseAutoSlide.current = false; }}
    >
      {pages.length > 1 && (
        <button
          type="button"
          className="suggested-carousel-btn suggested-carousel-btn--left"
          onClick={() => setActivePage((p) => (p - 1 + pages.length) % pages.length)}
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
              style={{ gridTemplateColumns: `repeat(${itemsPerPage}, minmax(0, 1fr))` }}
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
          const discount = price > 0 && priceSale < price ? Math.round((1 - priceSale / price) * 100) : 0;

          return (
            <article className="suggested-item" key={item.product_id}>
              <Link to={`/user/san-pham/${item.alias}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
                <div className="suggested-image">
                  <img src={imageUrl(item.imagemain)} alt={item.name} />
                  {discount > 0 && <span>-{discount}%</span>}
                </div>
                <div className="suggested-prices">
                  <strong>{formatPrice(priceSale)}</strong>
                  {price > priceSale && <del>{formatPrice(price)}</del>}
                </div>
                <div className="suggested-brand">{item.brandname || "Thương hiệu"}</div>
                <p>{item.name}</p>
              </Link>
              <button onClick={addToCart}>Thêm vào giỏ</button>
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
              to={`/user/san-pham/${item.alias}`}
              key={item.product_id}
              className="product-widget-item"
            >
              <div className="product-widget-image">
                <img
                  src={imageUrl(item.imagemain)}
                  alt={item.name}
                />
                {disc > 0 && (
                  <span className="product-widget-discount">
                    -{disc}%
                  </span>
                )}
              </div>
              <div className="product-widget-content">
                <div className="product-widget-price">
                  <span>
                    {formatPrice(salePrice)}
                  </span>
                  {p > salePrice && (
                    <del>
                      {formatPrice(p)}
                    </del>
                  )}
                </div>
                <div className="product-widget-brand">
                  {item.brandname || "Thương hiệu"}
                </div>
                <p className="product-widget-name">
                  {item.name}
                </p>
                {disc > 20 && (
                  <div className="product-widget-gift">
                    Quà tặng hấp dẫn
                  </div>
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
    <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 hover:border-emerald-600 transition-colors mb-4">
      <h3 className="text-base font-bold text-gray-800 mb-3">
        Dịch vụ gợi ý cho bạn
      </h3>
      <div className="flex flex-col">
        {services.map((service) => {
          const price = Number(service.pricesale ?? service.price ?? 0);
          return (
            <div
              key={service.service_id}
              className="clinic-service-widget-item"
            >
              <div className="clinic-service-widget-image">
                <img
                  src={imageUrl(service.imagemain)}
                  alt={service.servicename}
                />
                <span className="clinic-service-widget-badge">
                  {service.badgetext || "HASAKI CLINIC"}
                </span>
              </div>
              <div className="clinic-service-widget-content">
                <div className="clinic-service-widget-price">
                  {formatPrice(price)}
                </div>
                <h4 className="clinic-service-widget-name">
                  {service.servicename}
                </h4>
                <div className="clinic-service-widget-meta">
                  <span className="star-badge">
                    ★ {service.star || "4.9"}
                  </span>
                  <span>
                    <img width="12" height="12" src="https://img.icons8.com/color/48/alarm-clock--v1.png" alt="alarm-clock--v1"/>{service.duration || service.sessions || "1 lần / 60 phút"}
                  </span>
                </div>
              </div>
            </div>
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
