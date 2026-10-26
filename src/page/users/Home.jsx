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
function ProductCard({ product, index, onAddToCart, compact = false }) {
  const productId = product.Product_ID ?? product.product_id ?? index;
  const productAlias = product.alias ?? product.Alias ?? String(productId);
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
      <Link
        className="home2-product-card__image"
        to={`/san-pham/${productAlias}`}
      >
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
          to={`/san-pham/${productAlias}`}
        >
          {product.Name ?? product.name ?? "Sản phẩm"}
        </Link>
        {(product.EnglishName ||
          product.englishname ||
          product.english_name) && (
          <small className="product-card-english-name">
            {product.EnglishName || product.englishname || product.english_name}
          </small>
        )}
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

  const clinicServiceGroups = useMemo(() => {
    const groups = new Map();
    data.clinicServices.forEach((service) => {
      const category = service.category ?? service.Category;
      const categoryId =
        service.Category_ID ??
        service.category_id ??
        category?.Category_ID ??
        category?.category_id;
      const categoryName =
        category?.CategoryName ??
        category?.categoryname ??
        service.CategoryName ??
        service.categoryname ??
        "Chưa phân loại";
      const groupId = categoryId ?? categoryName;

      if (!groups.has(groupId)) {
        groups.set(groupId, { id: groupId, name: categoryName, services: [] });
      }
      groups.get(groupId).services.push(service);
    });
    return [...groups.values()];
  }, [data.clinicServices]);

  const featuredBrands = useMemo(
    () =>
      data.featuredBrands
        .filter((brand) =>
          Boolean(brand.BrandProductImage ?? brand.brandprodcutimage),
        )
        .map((brand) => ({
          id: brand.Brand_ID ?? brand.brand_id,
          name: brand.BrandName ?? brand.brandname,
          logo: brand.Logo ?? brand.logo,
          brandProductImage: brand.BrandProductImage ?? brand.brandprodcutimage,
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
      brandProductImage: brand.BrandProductImage ?? brand.brandprodcutimage,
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
                alt={
                  index === activeBanner ? banner.Name || "Ưu đãi nổi bật" : ""
                }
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
              {/* Xem tất cả <span>›</span> */}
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
            {/* <a href="/danh-muc">Xem tất cả ›</a> */}
          </div>
          <GroupedCarousel
            label="Danh mục sản phẩm"
            railClassName="home2-category-rail"
            pageSize={9}
            tabletPageSize={4}
            mobilePageSize={4}
          >
            {categoryItems.map((category) => (
              <Link
                className="home2-category"
                to={`/user/danh-muc/${encodeURIComponent(
                  category.Alias || category.alias,
                )}`}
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
              </Link>
            ))}
          </GroupedCarousel>
        </section>

        <section className="home2-panel home2-shell" id="home2-brands">
          <div className="home2-section-head">
            <h2>Thương hiệu</h2>
            {/* <a href="#home2-products">Xem tất cả ›</a> */}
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
            {/* <a href="#home2-products">Xem tất cả ›</a> */}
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
            {/* <a href="#home2-products">Khám phá ›</a> */}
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
          <div
            className="home2-clinic__tabs"
            role="tablist"
            aria-label="Dịch vụ phòng khám"
          >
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
              {data.clinicServices.length ? (
                <GroupedCarousel
                  label="Dịch vụ HooGi Clinic"
                  railClassName="home2-clinic__cards"
                  pageSize={5}
                  tabletPageSize={4}
                  mobilePageSize={2}
                >
                  {data.clinicServices.map((service, index) => {
                    const serviceId =
                      service.Service_ID ?? service.service_id ?? index;
                    const serviceName =
                      service.ServiceName ??
                      service.servicename ??
                      "Dịch vụ phòng khám";
                    const image = home2ImageUrl(
                      service.ImageMain ?? service.imagemain,
                      "clinic",
                    );
                    const priceSale = service.PriceSale ?? service.pricesale;
                    const price =
                      Number(priceSale) > 0
                        ? priceSale
                        : (service.Price ?? service.price);
                    const originalPrice = service.Price ?? service.price;

                    return (
                      <Link
                        to={`/user/dich-vu/${encodeURIComponent(service.Alias || service.alias || serviceId)}`}
                        className="related-item-vertical"
                        key={serviceId}
                      >
                        <div className="related-image-container">
                          {image && (
                            <img src={image} alt={serviceName} loading="lazy" />
                          )}
                          <div className="related-badge-banner">
                            <b>BÁC SĨ DA LIỄU</b>
                            <span>
                              {service.BadgeText ||
                                service.badgetext ||
                                "Tư vấn chăm sóc da miễn phí"}
                            </span>
                          </div>
                        </div>
                        <div className="related-price">
                          {formatHome2Price(price)}
                          {Number(originalPrice) > Number(price) && (
                            <del
                              style={{
                                marginLeft: "8px",
                                fontSize: "12px",
                                color: "#999",
                                fontWeight: 400,
                              }}
                            >
                              {formatHome2Price(originalPrice)}
                            </del>
                          )}
                        </div>
                        <div className="related-name">{serviceName}</div>
                        <div className="related-metrics-row">
                          <span className="related-star-badge">
                            ★ {service.Star || service.star || "5.0"} (
                            {service.ReviewCount || service.reviewcount || 0})
                          </span>
                          <span className="related-sales">
                            🛒{" "}
                            {service.BookingCount || service.bookingcount
                              ? Number(
                                  service.BookingCount || service.bookingcount,
                                ).toLocaleString("vi-VN")
                              : "234.5k"}{" "}
                            người mua
                          </span>
                        </div>
                        <div className="related-duration">
                          ⏱ {service.Sessions || service.sessions || "1 Lần"} |{" "}
                          {service.Duration || service.duration || "54 phút"}
                        </div>
                      </Link>
                    );
                  })}
                </GroupedCarousel>
              ) : (
                <p className="home2-state">Hiện chưa có dịch vụ phòng khám.</p>
              )}
              <Link to="/user/dich-vu">
                {/* Khám phá dịch vụ <span aria-hidden="true">›</span> */}
                <button class="home2-show-more" type="button">
                  Khám phá dịch vụ
                </button>
              </Link>
            </div>
          ) : (
            <div
              className="home2-clinic__panel home2-clinic__panel--prices"
              id="clinic-prices-panel"
              role="tabpanel"
              aria-labelledby="clinic-prices-tab"
            >
              {/* <h2 className="home2-clinic__price-heading">
                DỊCH VỤ PHÒNG KHÁM
              </h2> */}
              {clinicServiceGroups.length ? (
                <GroupedCarousel
                  label="Bảng giá dịch vụ phòng khám"
                  railClassName="home2-clinic__price-categories"
                  carouselClassName="home2-clinic__price-carousel"
                  pageSize={1}
                  tabletPageSize={1}
                  mobilePageSize={1}
                >
                  {clinicServiceGroups.map((group) => (
                    <section
                      className="home2-clinic__category-panel"
                      key={group.id}
                      aria-label={group.name}
                    >
                      <h2 className="home2-clinic__category-heading">
                        {group.name}
                      </h2>
                      <div className="home2-clinic__price-list">
                        {group.services.map((service, index) => {
                          const serviceId =
                            service.Service_ID ?? service.service_id ?? index;
                          const priceSale =
                            service.PriceSale ?? service.pricesale;
                          const price =
                            Number(priceSale) > 0
                              ? priceSale
                              : (service.Price ?? service.price);

                          return (
                            <div
                              className="home2-clinic__price-row"
                              key={serviceId}
                            >
                              <span>
                                {service.ServiceName ??
                                  service.servicename ??
                                  "Dịch vụ phòng khám"}
                              </span>
                              <strong>{formatHome2Price(price)}</strong>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </GroupedCarousel>
              ) : (
                <p className="home2-state">Hiện chưa có bảng giá dịch vụ.</p>
              )}
              <a className="home2-clinic__all" href="#home2-footer">
                {/* Xem tất cả <span aria-hidden="true">›</span> */}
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
              <span>
                <img
                  width="48"
                  height="48"
                  src="https://img.icons8.com/arcade/64/for-you.png"
                  alt="for-you"
                />
              </span>{" "}
              Gợi ý cho bạn
            </a>
            <a href="#home2-categories">
              <span>
                <img
                  width="48"
                  height="48"
                  src="https://img.icons8.com/external-filled-line-andi-nur-abdillah/64/external-Make-Up-wedding-(filled-line)-filled-line-andi-nur-abdillah.png"
                  alt="external-Make-Up-wedding-(filled-line)-filled-line-andi-nur-abdillah"
                />
              </span>{" "}
              Thiết bị làm đẹp
            </a>
            <a href="#home2-categories">
              <span>
                <img
                  width="48"
                  height="48"
                  src="https://img.icons8.com/color/48/defend-family--v2.png"
                  alt="defend-family--v2"
                />
              </span>{" "}
              Gia dụng & đời sống
            </a>
            <a href="#home2-deals">
              <span>
                <img
                  width="48"
                  height="48"
                  src="https://img.icons8.com/color/48/babys-room.png"
                  alt="babys-room"
                />
              </span>{" "}
              Sản phẩm cho bé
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
