import { Children, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");
const {
  addHome2CartItem,
  fallbackBanners,
  formatHome2Price,
  home2ImageUrl,
  normalizeHomeData,
  productDiscount,
  setHome2ApiUrl,
} = globalThis.HogiCustom;
setHome2ApiUrl(API_URL);

const promoBanners = fallbackBanners;
const fallbackCategories = [
  "Chăm sóc da mặt",
  "Trang điểm",
  "Chăm sóc cơ thể",
  "Làm sạch da",
  "Thời trang",
  "Chăm sóc tóc",
  "Nước hoa",
  "Chăm sóc nam",
  "Chăm sóc em bé",
].map((CategoryName, index) => ({
  CategoryName,
  image: `/frontend/img/categories/cat-${(index % 5) + 1}.jpg`,
}));
const clinicServices = [
  {
    title: "Combo Lấy Mụn + Mặt Nạ Kháng Khuẩn + Chiếu Ánh Sáng",
    price: 149000,
    type: "Chăm sóc da",
  },
  {
    title: "Điều Trị Mụn Bằng IPL (Cơ Bản) (F-AC)",
    price: 650000,
    type: "Điều trị mụn",
  },
  {
    title: "Điều Trị Mụn, Giảm Thâm Bằng BHA 20%",
    price: 500000,
    type: "Điều trị mụn",
  },
  {
    title: "Xóa Nốt Ruồi Công Nghệ Laser Fractional CO2",
    price: 100000,
    type: "Công nghệ laser",
  },
  {
    title: "Triệt Lông Bikini Nữ Diode Laser (10 Buổi)",
    price: 3000000,
    type: "Triệt lông",
  },
  {
    title: "Trẻ Hóa Toning Pico Platinum Pro - Focus Lens",
    price: 2000000,
    type: "Trẻ hóa da",
  },
];
const clinicPriceList = [
  { name: "Xóa Nốt Ruồi Công Nghệ Laser Fractional CO2", price: 100000 },
  { name: "Đốt U Ống Tuyến Mồ Hôi - Mụn Thịt Bằng Laser CO2", price: 100000 },
  { name: "Điều Trị Tàn Nhang Bằng Laser Pico Pro (1 nốt)", price: 150000 },
  { name: "Điều Trị Mụn Bằng IPL (Cơ Bản) (F-AC)", price: 650000 },
  { name: "Trẻ hóa da bằng IPL (F-SR)", price: 650000 },
  { name: "Điều Trị Bớt Sắc Tố Với Laser RevLite", price: 800000 },
  {
    name: "Điều Trị Nám Bằng Laser RevLite + Điện Di Matrix Repair",
    price: 1200000,
  },
  { name: "Trẻ Hóa Toning Pico Platinum Pro - Focus Lens", price: 2000000 },
];

function ProductCard({ product, index, onAddToCart, compact = false }) {
  const productId = product.Product_ID ?? product.product_id ?? index;
  const image = home2ImageUrl(
    product.ImageMain ?? product.imagemain,
    "products",
  );
  const discount = productDiscount(product);
  const price =
    product.PriceSale ?? product.pricesale ?? product.Price ?? product.price;
  const originalPrice = product.Price ?? product.price;

  return (
    <article
      className={`home2-product-card${compact ? " home2-product-card--compact" : ""}`}
    >
      <Link className="home2-product-card__image" to={`/san-pham/${productId}`}>
        {image ? (
          <img
            src={image}
            alt={product.Name ?? product.name ?? "Sản phẩm"}
            loading="lazy"
          />
        ) : (
          <span>Chưa có ảnh</span>
        )}
        {discount && (
          <span className="home2-product-card__discount">-{discount}%</span>
        )}
      </Link>
      <div className="home2-product-card__body">
        <span className="home2-product-card__brand">
          {product.Brands || product.brands || "Hogi Cosmetic"}
        </span>
        <Link
          className="home2-product-card__name"
          to={`/san-pham/${productId}`}
        >
          {product.Name ?? product.name ?? "Sản phẩm"}
        </Link>
        <div className="home2-product-card__prices">
          <strong>{formatHome2Price(price)}</strong>
          {Number(originalPrice) > Number(price) && (
            <del>{formatHome2Price(originalPrice)}</del>
          )}
        </div>
        {!compact && discount && (
          <div
            className="home2-deal-meter"
            aria-label={`Giảm giá ${discount}%`}
          >
            <span style={{ width: `${Math.min(discount, 100)}%` }} />
            <b>{discount}%</b>
          </div>
        )}
        {!compact && (
          <button
            type="button"
            className="home2-add-cart"
            onClick={() => onAddToCart(product)}
            aria-label={`Thêm ${product.Name ?? product.name} vào giỏ`}
          >
            <span aria-hidden="true">＋</span> Thêm vào giỏ
          </button>
        )}
      </div>
    </article>
  );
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
    if (
      pages.length < 2 ||
      (respectReducedMotion &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) return undefined;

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
      onMouseEnter={pauseAutoSlideOnHover
        ? () => {
            pauseAutoSlide.current = true;
          }
        : undefined}
      onMouseLeave={pauseAutoSlideOnHover
        ? () => {
            pauseAutoSlide.current = false;
          }
        : undefined}
      onFocusCapture={pauseAutoSlideOnFocus
        ? () => {
            pauseAutoSlide.current = true;
          }
        : undefined}
      onBlurCapture={pauseAutoSlideOnFocus
        ? (event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              pauseAutoSlide.current = false;
            }
          }
        : undefined}
    >
      {pages.length > 1 && (
        <button
          className="home2-carousel__button home2-carousel__button--left"
          type="button"
          aria-label={`${label}: nhóm trước`}
          onClick={() => setActivePage((page) => (page - 1 + pages.length) % pages.length)}
        >
          ‹
        </button>
      )}
      <div className="home2-carousel__viewport" role="region" aria-label={label}>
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

function ProductRail({ products, onAddToCart, label }) {
  const items = products.slice(0, 36);
  if (!items.length) return null;
  return (
    <GroupedCarousel
      label={label}
      railClassName="home2-rail"
      pageSize={7}
      tabletPageSize={5}
      mobilePageSize={2}
    >
      {items.map((product, index) => (
        <ProductCard
          key={product.Product_ID ?? product.product_id ?? `${label}-${index}`}
          product={product}
          index={index}
          onAddToCart={onAddToCart}
          compact
        />
      ))}
    </GroupedCarousel>
  );
}

function Home_2() {
  const { setCartCount, setSearchInput, searchTerm, setSearchTerm } =
    useOutletContext();
  const [data, setData] = useState(() => normalizeHomeData(null));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeBanner, setActiveBanner] = useState(0);
  const [activeClinicTab, setActiveClinicTab] = useState("clinic");
  const [visibleCount, setVisibleCount] = useState(18);
  const [notice, setNotice] = useState("");
  const [timeLeft, setTimeLeft] = useState(() => {
    const now = new Date();
    return Math.floor(
      (new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) /
        1000,
    );
  });

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/home`)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(result?.message || "Không thể tải dữ liệu trang chủ");
        return result;
      })
      .then((result) => {
        if (active) setData(normalizeHomeData(result));
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    try {
      const cart = JSON.parse(window.localStorage.getItem("hogi_cart") || "[]");
      if (!Array.isArray(cart))
        throw new Error("Dữ liệu giỏ hàng không hợp lệ");
      setCartCount(
        cart.reduce((count, item) => count + Number(item.quantity || 0), 0),
      );
    } catch (storageError) {
      setError((current) => current || storageError.message);
    }

    return () => {
      active = false;
    };
  }, [setCartCount]);

  useEffect(() => {
    if (data.banners.length < 2) return undefined;
    const interval = window.setInterval(() => {
      setActiveBanner((current) => (current + 1) % data.banners.length);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [data.banners.length]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimeLeft((remaining) => (remaining > 0 ? remaining - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const allProducts = useMemo(() => {
    const unique = new Map();
    [
      ...data.products,
      ...data.hotProducts,
      ...data.latestProducts,
      ...data.topRatedProducts,
    ].forEach((product) => {
      const id = product.Product_ID ?? product.product_id;
      if (id !== undefined && !unique.has(String(id)))
        unique.set(String(id), product);
    });
    return [...unique.values()];
  }, [data]);

  const filteredProducts = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("vi");
    if (!query) return allProducts;
    return allProducts.filter((product) =>
      `${product.Name || product.name || ""} ${product.Brands || product.brands || ""}`
        .toLocaleLowerCase("vi")
        .includes(query),
    );
  }, [allProducts, searchTerm]);

  const featuredBrands = useMemo(
    () =>
      data.featuredBrands
        .filter((brand) =>
          Boolean(
            brand.BrandProductImage ??
              brand.brandprodcutimage,
          ),
        )
        .map((brand) => ({
          id: brand.Brand_ID ?? brand.brand_id,
          name: brand.BrandName ?? brand.brandname,
          logo: brand.Logo ?? brand.logo,
          brandProductImage:
            brand.BrandProductImage ?? brand.brandprodcutimage,
        })),
    [data.featuredBrands],
  );
  const otherBrands = data.imageBrands
    .filter((brand) =>
      Boolean(brand.BrandProductImage ?? brand.brandprodcutimage),
    )
    .map((brand) => ({
      id: brand.Brand_ID ?? brand.brand_id,
      name: brand.BrandName ?? brand.brandname,
      logo: brand.Logo ?? brand.logo,
      brandProductImage:
        brand.BrandProductImage ?? brand.brandprodcutimage,
    }));

  const bannerItems = data.banners.length
    ? data.banners
    : fallbackBanners.map((Image, index) => ({ Image, Banner_ID: index }));
  const flashProducts = useMemo(() => {
    const unique = new Map();
    [
      ...data.hotProducts,
      ...data.products,
      ...data.latestProducts,
      ...data.topRatedProducts,
    ].forEach((product) => {
      const id = product.Product_ID ?? product.product_id;
      if (id !== undefined && !unique.has(String(id)))
        unique.set(String(id), product);
    });
    return [...unique.values()];
  }, [data]);
  const categoryImages = (
    data.allCategories.length ? data.allCategories : data.categories
  ).map((category, index) => ({
    ...category,
    image:
      allProducts[index % Math.max(allProducts.length, 1)]?.ImageMain ||
      `/frontend/img/categories/cat-${(index % 5) + 1}.jpg`,
  }));
  const categoryItems = categoryImages.length
    ? categoryImages
    : fallbackCategories;
  const clinicItems = data.blogs.length
    ? data.blogs
    : [
        {
          Title: "Chọn sản phẩm chăm sóc da phù hợp với nhu cầu của bạn",
          Image: "/frontend/img/blog/blog-1.jpg",
        },
        {
          Title: "Những bước dưỡng da cơ bản mỗi ngày",
          Image: "/frontend/img/blog/blog-2.jpg",
        },
        {
          Title: "Gợi ý quà tặng làm đẹp cho người thân",
          Image: "/frontend/img/blog/blog-3.jpg",
        },
      ];
  const time = (value) => String(value).padStart(2, "0");

  const handleAddToCart = (product) => {
    try {
      const nextCount = addHome2CartItem(product);
      setCartCount(nextCount);
      setNotice(`Đã thêm “${product.Name || product.name}” vào giỏ hàng`);
      window.setTimeout(() => setNotice(""), 3000);
    } catch (cartError) {
      setError(cartError.message);
    }
  };

  const searchBrand = (brand) => {
    setSearchInput(brand);
    setSearchTerm(brand);
    setVisibleCount(18);
    document
      .getElementById("home2-products")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="home2">
      <main>
        {(loading || error) && (
          <div className="home2-shell">
            {loading && (
              <p className="home2-state" role="status">
                Đang tải sản phẩm...
              </p>
            )}
            {error && (
              <p className="home2-state home2-state--error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        <section className="home2-hero home2-shell" aria-label="Ưu đãi nổi bật">
          <div className="home2-hero__main">
            {bannerItems.map((banner, index) => (
              <img
                className={`home2-hero__banner${index === activeBanner ? " is-active" : ""}`}
                key={banner.Banner_ID ?? banner.Image ?? banner.image ?? index}
                src={home2ImageUrl(banner.Image ?? banner.image, "banners")}
                alt={index === activeBanner
                  ? banner.Name || "Ưu đãi nổi bật"
                  : ""}
                aria-hidden={index !== activeBanner}
              />
            ))}
            {bannerItems.length > 1 && (
              <>
                <button
                  className="home2-arrow home2-arrow--left"
                  type="button"
                  aria-label="Banner trước"
                  onClick={() =>
                    setActiveBanner(
                      (activeBanner - 1 + bannerItems.length) %
                        bannerItems.length,
                    )
                  }
                >
                  ‹
                </button>
                <button
                  className="home2-arrow home2-arrow--right"
                  type="button"
                  aria-label="Banner tiếp theo"
                  onClick={() =>
                    setActiveBanner((activeBanner + 1) % bannerItems.length)
                  }
                >
                  ›
                </button>
                <div className="home2-dots">
                  {bannerItems.map((banner, index) => (
                    <button
                      key={banner.Banner_ID ?? banner.Image ?? index}
                      type="button"
                      aria-label={`Banner ${index + 1}`}
                      aria-current={index === activeBanner}
                      onClick={() => setActiveBanner(index)}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="home2-hero__side">
            {bannerItems.slice(1, 3).map((banner, index) => (
              <button
                className="home2-hero__side-card"
                type="button"
                key={banner.Banner_ID ?? banner.Image ?? index}
                onClick={() => setActiveBanner(index + 1)}
              >
                <img
                  src={home2ImageUrl(banner.Image ?? banner.image, "banners")}
                  alt={banner.Name || "Ưu đãi Hogi"}
                />
              </button>
            ))}
            {bannerItems.length < 2 && (
              <img
                className="home2-hero__side-fallback"
                src={fallbackBanners[1]}
                alt="Khám phá các sản phẩm chăm sóc và làm đẹp"
              />
            )}
          </div>
        </section>

        <nav
          className="home2-shortcuts home2-shell"
          aria-label="Danh mục nhanh"
        >
          {data.categories.length &&
            [
              {
                name: "Một Điểm Đến - Mọi Nhu Cầu",
                icon: "https://img.icons8.com/3d-fluency/30/hot-sales-hours.png",
              },
              {
                name: "Ở Đâu Rẻ HoGi Rẻ Hơn",
                icon: "https://img.icons8.com/3d-fluency/48/hot-price.png",
              },
              {
                name: "Sản Phẩm Cho Bé",
                icon: "https://img.icons8.com/color/48/babys-room.png",
              },
              {
                name: "Gia Dụng & Đời Sống",
                icon: "https://img.icons8.com/color/48/defend-family--v2.png",
              },
              {
                name: "Đăt Hẹn",
                icon: "https://img.icons8.com/color/48/tear-off-calendar--v1.png",
              },
              {
                name: "Cẩm Nang",
                icon: "https://img.icons8.com/color/48/story-book.png",
              },
            ].map(({ name, icon }, index) => (
              <a
                key={name}
                href={index === 1 ? "#home2-best" : "#home2-categories"}
              >
                <span
                  className={`home2-shortcuts__icon home2-shortcuts__icon--${index % 6}`}
                >
                  <img src={icon} alt="" />
                </span>
                <small>{name}</small>
              </a>
            ))}
        </nav>

        <section className="home2-deals home2-shell" id="home2-deals">
          <div className="home2-section-head home2-section-head--light">
            <div>
              <h2>Flash deals</h2>
              <span className="home2-countdown">
                <b>{time(Math.floor(timeLeft / 3600))}</b> :{" "}
                <b>{time(Math.floor((timeLeft % 3600) / 60))}</b> :{" "}
                <b>{time(timeLeft % 60)}</b>
              </span>
            </div>
            <a href="#home2-products">
              Xem tất cả <span>›</span>
            </a>
          </div>
          {flashProducts.length ? (
            <GroupedCarousel
              label="Flash deals"
              railClassName="home2-deals__rail"
              carouselClassName="home2-deals-carousel"
              pauseAutoSlideOnHover={false}
              pauseAutoSlideOnFocus={false}
              respectReducedMotion={false}
              pageSize={6}
              tabletPageSize={4}
              mobilePageSize={2}
            >
              {flashProducts.slice(0, 24).map((product, index) => (
                <ProductCard
                  key={product.Product_ID ?? index}
                  product={product}
                  index={index}
                  onAddToCart={handleAddToCart}
                />
              ))}
              {flashProducts.length < 6 && (
                <a className="home2-deal-more" href="#home2-products">
                  <span aria-hidden="true">＋</span>
                  <strong>Khám phá thêm ưu đãi</strong>
                  <small>Xem toàn bộ sản phẩm đang có tại Hogi</small>
                </a>
              )}
            </GroupedCarousel>
          ) : (
            <p className="home2-empty">Chưa có ưu đãi sản phẩm.</p>
          )}
        </section>

        <section
          className="home2-promos home2-shell"
          aria-label="Ưu đãi theo bộ sưu tập"
        >
          {promoBanners.map((image, index) => (
            <a
              href="#home2-products"
              className="home2-promo"
              key={`${image}-${index}`}
            >
              <img
                src={image}
                alt={`Khám phá bộ sưu tập làm đẹp ${index + 1}`}
                loading="lazy"
              />
              {/* <span>
                Mua ngay <b>›</b>
              </span> */}
            </a>
          ))}
        </section>

        <section className="home2-panel home2-shell" id="home2-categories">
          <div className="home2-section-head">
            <h2>Danh mục</h2>
            <a href="#home2-products">Xem tất cả ›</a>
          </div>
          <GroupedCarousel
            label="Danh mục sản phẩm"
            railClassName="home2-category-rail"
            pageSize={9}
            tabletPageSize={4}
            mobilePageSize={4}
          >
            {categoryItems.map((category) => (
              <a
                className="home2-category"
                href="#home2-products"
                key={category.Category_ID ?? category.CategoryName}
              >
                <span className="home2-category__image">
                  <img
                    src={home2ImageUrl(category.image)}
                    alt=""
                    loading="lazy"
                  />
                </span>
                <span className="home2-category__name">
                  {category.CategoryName}
                </span>
              </a>
            ))}
          </GroupedCarousel>
        </section>

        <section className="home2-panel home2-shell" id="home2-brands">
          <div className="home2-section-head">
            <h2>Thương hiệu</h2>
            <a href="#home2-products">Xem tất cả ›</a>
          </div>
          {featuredBrands.length || otherBrands.length ? (
            <div
              className={`home2-brands-layout${featuredBrands.length ? "" : " home2-brands-layout--images-only"}`}
            >
              {featuredBrands.length ? (
                <GroupedCarousel
                  label="Thương hiệu nổi bật"
                  railClassName="home2-brand-feature-rail"
                  carouselClassName="home2-brand-feature-carousel"
                  pageSize={1}
                  pauseAutoSlideOnHover={false}
                  pauseAutoSlideOnFocus={false}
                  respectReducedMotion={false}
                >
                  {featuredBrands.map(({ name, brandProductImage, logo }) => (
                    <button
                      className="home2-brand-tile home2-brand-tile--feature"
                      type="button"
                      key={name}
                      onClick={() => searchBrand(name)}
                      aria-label={name}
                    >
                      {brandProductImage ? (
                        <img
                          className="home2-brand-tile__background"
                          src={home2ImageUrl(brandProductImage, "brands")}
                          alt=""
                          loading="lazy"
                        />
                      ) : null}
                      {/* {logo ? (
                        <img
                          className="home2-brand-tile__logo"
                          src={home2ImageUrl(logo, "brands")}
                          alt=""
                          loading="lazy"
                        />
                      ) : null} */}
                    </button>
                  ))}
                </GroupedCarousel>
              ) : null}
              {otherBrands.length ? (
                <div className="home2-brands-card">
                  <GroupedCarousel
                    label="Thương hiệu khác"
                    railClassName="home2-brands-grid"
                    carouselClassName="home2-brands-grid-carousel"
                    pageSize={8}
                    tabletPageSize={8}
                    mobilePageSize={8}
                  >
                    {otherBrands.map(({ name, brandProductImage, logo }) => (
                      <button
                        className="home2-brand-tile"
                        type="button"
                        key={name}
                        onClick={() => searchBrand(name)}
                        aria-label={name}
                      >
                        {brandProductImage ? (
                          <img
                            className="home2-brand-tile__background"
                            src={home2ImageUrl(brandProductImage, "brands")}
                            alt=""
                            loading="lazy"
                          />
                        ) : null}
                        {logo ? (
                          <img
                            className="home2-brand-tile__logo"
                            src={home2ImageUrl(logo, "brands")}
                            alt=""
                            loading="lazy"
                          />
                        ) : null}
                      </button>
                    ))}
                  </GroupedCarousel>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="home2-empty">
              Thương hiệu nổi bật sẽ được cập nhật sớm.
            </p>
          )}
        </section>

        <section className="home2-shell home2-rail-section" id="home2-best">
          <div className="home2-section-head">
            <h2>Bán chạy</h2>
            <a href="#home2-products">Xem tất cả ›</a>
          </div>
          <ProductRail
            products={
              data.hotProducts.length ? data.hotProducts : data.topRatedProducts
            }
            onAddToCart={handleAddToCart}
            label="Sản phẩm bán chạy"
          />
        </section>

        <section className="home2-shell home2-rail-section" id="home2-searches">
          <div className="home2-section-head">
            <h2>Top tìm kiếm</h2>
            <a href="#home2-products">Khám phá ›</a>
          </div>
          <div className="home2-searches">
            {data.topRatedProducts.slice(0, 4).map((product, index) => (
              <button
                type="button"
                className="home2-search-tile"
                key={product.Product_ID ?? index}
                onClick={() => searchBrand(product.Name || "")}
              >
                <img
                  src={home2ImageUrl(product.ImageMain, "products")}
                  alt=""
                  loading="lazy"
                />
                <span>{product.Name}</span>
                <small>{product.Brands || "Được yêu thích"}</small>
              </button>
            ))}
            {!data.topRatedProducts.length &&
              allProducts.slice(0, 4).map((product, index) => (
                <button
                  type="button"
                  className="home2-search-tile"
                  key={product.Product_ID ?? index}
                  onClick={() => searchBrand(product.Name || "")}
                >
                  <img
                    src={home2ImageUrl(product.ImageMain, "products")}
                    alt=""
                    loading="lazy"
                  />
                  <span>{product.Name}</span>
                  <small>{product.Brands || "Được yêu thích"}</small>
                </button>
              ))}
          </div>
        </section>

        <section className="home2-clinic home2-shell" id="home2-clinic">
          <div className="home2-clinic__tabs" role="tablist" aria-label="Dịch vụ phòng khám">
            <button
              id="clinic-tab"
              className={`home2-clinic__tab${activeClinicTab === "clinic" ? " is-active" : ""}`}
              type="button"
              role="tab"
              aria-selected={activeClinicTab === "clinic"}
              aria-controls="clinic-panel"
              onClick={() => setActiveClinicTab("clinic")}
            >
              HooGi Clinic
            </button>
            <button
              id="clinic-prices-tab"
              className={`home2-clinic__tab${activeClinicTab === "prices" ? " is-active" : ""}`}
              type="button"
              role="tab"
              aria-selected={activeClinicTab === "prices"}
              aria-controls="clinic-prices-panel"
              onClick={() => setActiveClinicTab("prices")}
            >
              Bảng giá
            </button>
          </div>

          {activeClinicTab === "clinic" ? (
            <div
              className="home2-clinic__panel"
              id="clinic-panel"
              role="tabpanel"
              aria-labelledby="clinic-tab"
            >
              <GroupedCarousel
                label="Dịch vụ HooGi Clinic"
                railClassName="home2-clinic__cards"
                pageSize={5}
                tabletPageSize={4}
                mobilePageSize={2}
              >
                {clinicServices.map((service, index) => {
                  const article = clinicItems[index % clinicItems.length];
                  return (
                    <article className="home2-clinic-card" key={service.title}>
                      <div className="home2-clinic-card__image">
                        <img
                          src={home2ImageUrl(article.Image, "blog")}
                          alt=""
                          loading="lazy"
                        />
                        <span className="home2-clinic-card__brand">
                          <b>BÁC SĨ DA LIỄU</b>
                          <small>TƯ VẤN CHĂM SÓC DA MIỄN PHÍ</small>
                        </span>
                        <span className="home2-clinic-card__type">
                          {service.type}
                        </span>
                      </div>
                      <div className="home2-clinic-card__body">
                        <strong>{formatHome2Price(service.price)}</strong>
                        <h3>{service.title}</h3>
                        <span className="home2-clinic-card__note">
                          Thông tin dịch vụ tại phòng khám
                        </span>
                      </div>
                    </article>
                  );
                })}
              </GroupedCarousel>
              <button
                className="home2-clinic__all"
                type="button"
                onClick={() => setActiveClinicTab("prices")}
              >
                Khám phá dịch vụ <span aria-hidden="true">›</span>
              </button>
            </div>
          ) : (
            <div
              className="home2-clinic__panel home2-clinic__panel--prices"
              id="clinic-prices-panel"
              role="tabpanel"
              aria-labelledby="clinic-prices-tab"
            >
              <h2 className="home2-clinic__price-heading">
                DỊCH VỤ PHÒNG KHÁM
              </h2>
              <GroupedCarousel
                label="Bảng giá dịch vụ phòng khám"
                railClassName="home2-clinic__price-list"
                pageSize={4}
                tabletPageSize={4}
                mobilePageSize={4}
              >
                {clinicPriceList.map((service) => (
                  <div className="home2-clinic__price-row" key={service.name}>
                    <span>{service.name}</span>
                    <strong>{formatHome2Price(service.price)}</strong>
                  </div>
                ))}
              </GroupedCarousel>
              <a className="home2-clinic__all" href="#home2-footer">
                Xem tất cả <span aria-hidden="true">›</span>
              </a>
            </div>
          )}
        </section>

        <nav
          className="home2-category-nav"
          aria-label="Điều hướng danh mục sản phẩm"
        >
          <div className="home2-shell">
            <a href="#home2-products">
              <span><img width="48" height="48" src="https://img.icons8.com/arcade/64/for-you.png" alt="for-you"/></span> Gợi ý cho bạn
            </a>
            <a href="#home2-categories">
              <span><img width="48" height="48" src="https://img.icons8.com/external-filled-line-andi-nur-abdillah/64/external-Make-Up-wedding-(filled-line)-filled-line-andi-nur-abdillah.png" alt="external-Make-Up-wedding-(filled-line)-filled-line-andi-nur-abdillah"/></span> Thiết bị làm đẹp
            </a>
            <a href="#home2-categories">
              <span><img width="48" height="48" src="https://img.icons8.com/color/48/defend-family--v2.png" alt="defend-family--v2"/></span> Gia dụng & đời sống
            </a>
            <a href="#home2-deals">
              <span><img width="48" height="48" src="https://img.icons8.com/color/48/babys-room.png" alt="babys-room"/></span> Sản phẩm cho bé
            </a>
          </div>
        </nav>

        <section className="home2-catalog home2-shell" id="home2-products">
          {/* <div className="home2-section-head">
            <div>
              <h2>
                {searchTerm
                  ? `Kết quả cho “${searchTerm}”`
                  : "Sản phẩm dành cho bạn"}
              </h2>
              <p>{filteredProducts.length} sản phẩm đang được quan tâm</p>
            </div>
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSearchTerm("");
                }}
              >
                Xóa tìm kiếm ×
              </button>
            )}
          </div> */}
          {filteredProducts.length ? (
            <>
              <div className="home2-product-grid">
                {filteredProducts
                  .slice(0, visibleCount)
                  .map((product, index) => (
                    <ProductCard
                      key={product.Product_ID ?? index}
                      product={product}
                      index={index}
                      onAddToCart={handleAddToCart}
                    />
                  ))}
              </div>
              {visibleCount < filteredProducts.length && (
                <button
                  className="home2-show-more"
                  type="button"
                  onClick={() => setVisibleCount((count) => count + 18)}
                >
                  Xem thêm sản phẩm
                </button>
              )}
            </>
          ) : (
            <p className="home2-empty">
              {searchTerm
                ? "Không tìm thấy sản phẩm phù hợp."
                : "Chưa có sản phẩm."}
            </p>
          )}
        </section>

      </main>

      {notice && (
        <div className="home2-toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

export default Home_2;
