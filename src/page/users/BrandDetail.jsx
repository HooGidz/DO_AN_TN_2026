import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useCart } from "../../context/CartContext";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const getImageUrl = (image, type = "products") => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = API_URL.replace(/\/+$/, "");
  return image.startsWith("/")
    ? `${baseUrl}${image}`
    : `${baseUrl}/media/${type}/${image}`;
};

export default function BrandPage() {
  const { addToCart } = useCart();
  const { brandAlias } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [brandInfo, setBrandInfo] = useState(null);
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filters state
  const [sort, setSort] = useState(searchParams.get("sort") || "Mới nhất");
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);
  const [limit, setLimit] = useState(searchParams.get("limit") || "10");
  const [priceRange, setPriceRange] = useState([
    searchParams.get("minPrice") || "",
    searchParams.get("maxPrice") || "",
  ]);
  const [tempPrice, setTempPrice] = useState([
    searchParams.get("minPrice") || "",
    searchParams.get("maxPrice") || "",
  ]);

  // Sidebar filters data
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || "");
  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState(
    searchParams.get("category")?.split(",").filter(Boolean) || [],
  );
  const [skinTypes, setSkinTypes] = useState([]);
  const [selectedSkinTypes, setSelectedSkinTypes] = useState(
    searchParams.get("skintype")?.split(",").filter(Boolean) || [],
  );
  const [sizes, setSizes] = useState([]);
  const [selectedSizes, setSelectedSizes] = useState(
    searchParams.get("size")?.split(",").filter(Boolean) || [],
  );
  const [origins, setOrigins] = useState([]);
  const [selectedOrigins, setSelectedOrigins] = useState(
    searchParams.get("origin")?.split(",").filter(Boolean) || [],
  );

  const formatPrice = (val) => {
    if (!val) return "";
    return Number(val.toString().replace(/\D/g, "")).toLocaleString("en-US");
  };

  const cleanPrice = (val) => val.toString().replace(/,/g, "");

  // Update search params
  useEffect(() => {
    const params = {};
    if (selectedCategories.length)
      params.category = selectedCategories.join(",");
    if (selectedSkinTypes.length) params.skintype = selectedSkinTypes.join(",");
    if (selectedSizes.length) params.size = selectedSizes.join(",");
    if (selectedOrigins.length) params.origin = selectedOrigins.join(",");
    if (priceRange[0]) params.minPrice = priceRange[0];
    if (priceRange[1]) params.maxPrice = priceRange[1];
    if (sort !== "Mới nhất") params.sort = sort;
    if (limit !== "10") params.limit = limit;
    if (page > 1) params.page = page;
    setSearchParams(params, { replace: true });
  }, [
    selectedCategories,
    selectedSkinTypes,
    selectedSizes,
    selectedOrigins,
    priceRange,
    sort,
    limit,
    page,
    setSearchParams,
  ]);

  // Fetch brand & filters & products
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch brand details
        const brandRes = await fetch(`${API_URL}/api/products/brands`);
        const brandList = await brandRes.json();
        const brands = brandList.success ? brandList.data : brandList;
        const currentBrand = (Array.isArray(brands) ? brands : []).find(
          (brand) =>
            brand.alias === brandAlias || brand.brandname === brandAlias,
        );
        setBrandInfo(currentBrand);

        const brandQuery = `brand=${brandAlias}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}`;
        const [catRes, skinRes, sizeRes, originRes] = await Promise.all([
          fetch(`${API_URL}/api/home/categories?${brandQuery}`),
          fetch(`${API_URL}/api/products/skintypes?${brandQuery}`),
          fetch(`${API_URL}/api/products/sizes?${brandQuery}`),
          fetch(`${API_URL}/api/products/origins?${brandQuery}`),
        ]);

        const [cats, skins, szs, orgs] = await Promise.all([
          catRes.json(),
          skinRes.json(),
          sizeRes.json(),
          originRes.json(),
        ]);
        const categoryData = Array.isArray(cats) ? cats : cats.data || [];
        setCategories(
          categoryData.map((category) => ({
            ...category,
            category_id: category.category_id ?? category.Category_ID,
            categoryname: category.categoryname ?? category.CategoryName,
            alias:
              category.alias ??
              category.Alias ??
              String(category.category_id ?? category.Category_ID),
            product_count: category.product_count ?? category.ProductCount ?? 0,
          })),
        );
        setSkinTypes(
          skins.success ? skins.data : Array.isArray(skins) ? skins : [],
        );
        setSizes(szs.success ? szs.data : Array.isArray(szs) ? szs : []);
        setOrigins(orgs.success ? orgs.data : Array.isArray(orgs) ? orgs : []);

        // Fetch products
        const productParams = new URLSearchParams(searchParams);
        productParams.set("brand", brandAlias);
        productParams.set("limit", limit);
        const prodRes = await fetch(
          `${API_URL}/api/products?${productParams.toString()}`,
        );
        const prods = await prodRes.json();
        setProducts(prods.data || []);
        setTotalProducts(prods.total || 0);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [brandAlias, searchParams, limit]);
  const handlePriceApply = () => {
    setPriceRange([cleanPrice(tempPrice[0]), cleanPrice(tempPrice[1])]);
    setPage(1);
  };

  const toggleFilter = (list, setList, value) => {
    setList((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );
    setPage(1);
  };

  return (
    <main className="brand-page">
      <div className="container">
        {/* Breadcrumb (Simplified) */}
        <nav className="brand-breadcrumb">
          <Link to="/">Trang chủ</Link> <span>›</span> <span>Thương hiệu</span>{" "}
          <span>›</span> <strong>{brandInfo?.brandname || brandAlias}</strong>
        </nav>

        {/* Brand Header */}
        {brandInfo && (
          <div className="brand-header-wrapper">
            {/* A. KHỐI TÊN & MÔ TẢ THƯƠNG HIỆU (TOP ROW) */}
            <div className="brand-top-row">
              <div className="brand-logo">
                <img
                  src={getImageUrl(brandInfo.logo, "brands")}
                  alt={brandInfo.brandname}
                />
              </div>
              <div className="brand-meta">
                <h1>{brandInfo.brandname}</h1>
                <p className="brand-desc-short">{brandInfo.description}</p>
              </div>
            </div>

            {/* B. THANH MENU ĐIỀU HƯỚNG PHỤ (BRAND SUB-NAV BAR - MIDDLE ROW) */}
            <div className="brand-sub-nav">
              <div className="brand-sub-nav__left">
                <Link to="#" className="brand-nav-item">
                  Shop
                </Link>
                <Link to="#" className="brand-nav-item active">
                  Sản phẩm
                </Link>
                <Link to="#" className="brand-nav-item">
                  Deals
                </Link>
              </div>
              {/* <div className="brand-sub-nav__right">
                <div className="brand-dropdown">
                  Danh mục ▾
                </div>
                <div className="brand-search-box">
                  <input type="text" placeholder="Tìm kiếm trong cửa hàng" />
                  <span className="search-icon">🔍</span>
                </div>
              </div> */}
            </div>

            {/* C. HERO BANNER KHỔ LỚN (BOTTOM BANNER IMAGE) */}
            {(brandInfo.banner ||
              brandInfo.brandproductimage ||
              brandInfo.BrandProductImage) && (
              <div className="brand-banner">
                <img
                  src={getImageUrl(
                    brandInfo.banner ||
                      brandInfo.brandproductimage ||
                      brandInfo.BrandProductImage,
                    "brands",
                  )}
                  alt={`${brandInfo.brandname} banner`}
                />
              </div>
            )}
          </div>
        )}

        <div className="catalog-layout">
          {/* Sidebar Filters */}
          <aside className="catalog-filter">
            {/* A. KHOẢNG GIÁ */}
            <div className="filter-section">
              <h3>KHOẢNG GIÁ</h3>
              <div className="price-inputs">
                <input
                  placeholder="TỪ"
                  value={formatPrice(tempPrice[0])}
                  onChange={(e) =>
                    setTempPrice([cleanPrice(e.target.value), tempPrice[1]])
                  }
                />
                <i>-</i>
                <input
                  placeholder="ĐẾN"
                  value={formatPrice(tempPrice[1])}
                  onChange={(e) =>
                    setTempPrice([tempPrice[0], cleanPrice(e.target.value)])
                  }
                />
              </div>
              <button
                className="apply-price"
                type="button"
                onClick={handlePriceApply}
              >
                ÁP DỤNG
              </button>
            </div>

            {/* B. DANH MỤC SẢN PHẨM */}
            <div className="filter-section">
              <h3>DANH MỤC SẢN PHẨM</h3>
              {categories.map((c) => {
                const catKey = c.alias || String(c.category_id);
                return (
                  <label className="check-row" key={c.category_id}>
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(catKey)}
                      onChange={() =>
                        toggleFilter(
                          selectedCategories,
                          setSelectedCategories,
                          catKey,
                        )
                      }
                    />
                    <span>
                      {c.categoryname} ({c.product_count || 0})
                    </span>
                  </label>
                );
              })}
            </div>

            {/* C. DUNG TÍCH */}
            <div className="filter-section">
              <h3>DUNG TÍCH</h3>
              {sizes.slice(0, 10).map((s) => (
                <label className="check-row" key={s.size}>
                  <input
                    type="checkbox"
                    checked={selectedSizes.includes(s.size)}
                    onChange={() =>
                      toggleFilter(selectedSizes, setSelectedSizes, s.size)
                    }
                  />
                  <span>
                    {s.size} ({s.product_count || 0})
                  </span>
                </label>
              ))}
            </div>

            {/* D. VẤN ĐỀ VỀ DA */}
            <div className="filter-section">
              <h3>VẤN ĐỀ VỀ DA</h3>
              {skinTypes.slice(0, 10).map((st) => (
                <label className="check-row" key={st.skintype}>
                  <input
                    type="checkbox"
                    checked={selectedSkinTypes.includes(st.skintype)}
                    onChange={() =>
                      toggleFilter(
                        selectedSkinTypes,
                        setSelectedSkinTypes,
                        st.skintype,
                      )
                    }
                  />
                  <span>
                    {st.skintype} ({st.product_count || 0})
                  </span>
                </label>
              ))}
            </div>

            {/* E. XUẤT XỨ THƯƠNG HIỆU */}
            <div className="filter-section">
              <h3>XUẤT XỨ THƯƠNG HIỆU</h3>
              {origins.slice(0, 10).map((o) => (
                <label className="check-row" key={o.origin}>
                  <input
                    type="checkbox"
                    checked={selectedOrigins.includes(o.origin)}
                    onChange={() =>
                      toggleFilter(
                        selectedOrigins,
                        setSelectedOrigins,
                        o.origin,
                      )
                    }
                  />
                  <span>
                    {o.origin} ({o.product_count || 0})
                  </span>
                </label>
              ))}
            </div>
          </aside>

          {/* Product List */}
          <section className="catalog-results">
            <div className="catalog-sort-container">
              <div className="catalog-sort">
                <span>Sắp xếp theo:</span>
                {[
                  "Mới nhất",
                  "Bán chạy",
                  "Giá thấp đến cao",
                  "Giá cao đến thấp",
                ].map((x) => (
                  <button
                    type="button"
                    onClick={() => setSort(x)}
                    className={sort === x ? "active" : ""}
                    key={x}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <div className="catalog-heading">
                <div className="service-inline-32">
                  <span className="service-inline-33">
                    Hiển thị {products.length}
                  </span>
                  <select
                    className="service-inline-34"
                    value={limit}
                    onChange={(e) => {
                      setPage(1);
                      setLimit(e.target.value);
                    }}
                  >
                    <option value="10">10</option>
                    <option value="20">20</option>
                    <option value="50">50</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="product-grid">
              {loading ? (
                <div className="loading">Đang tải sản phẩm...</div>
              ) : products.length > 0 ? (
                products.map((p, i) => (
                  <ProductCard
                    key={p.product_id || i}
                    product={p}
                    addToCart={async (product) => {
                      const added = await addToCart(product);
                      window.alert(
                        added
                          ? "Đã thêm sản phẩm vào giỏ hàng."
                          : "Không thể thêm sản phẩm vào giỏ hàng.",
                      );
                    }}
                  />
                ))
              ) : (
                <div className="no-products">Không tìm thấy sản phẩm nào.</div>
              )}
            </div>

            {/* Pagination */}
            {totalProducts > 0 && (
              <div className="pagination">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                  ‹
                </button>
                <span>Trang {page}</span>
                <button
                  disabled={products.length < 10}
                  onClick={() => setPage(page + 1)}
                >
                  ›
                </button>
              </div>
            )}
          </section>
        </div>
        <div style={{ marginTop: "30px" }}>
          <RecentlyViewedProducts />
        </div>
      </div>
    </main>
  );
}

function ProductCard({ product, addToCart }) {
  const id = product.product_id ?? product.Product_ID;
  const alias = product.alias ?? product.Alias ?? String(id);
  const name = product.name ?? product.Name ?? "";
  const brand = product.brandname ?? product.Brands ?? product.brands ?? "";
  const original = Number(product.price ?? product.Price ?? 0);
  const sale = Number(product.pricesale ?? product.PriceSale ?? original);
  const rating = Math.min(
    5,
    Math.max(0, Number(product.rating ?? product.star ?? 0) || 0),
  );
  const quantity = Math.max(0, Number(product.quantity) || 0);
  const discount = Math.max(
    0,
    Number(
      product.discount_percent ??
        (original > 0 ? Math.round(((original - sale) / original) * 100) : 0),
    ) || 0,
  );

  return (
    <article className="catalog-card">
      <Link to={`/products/${alias}`} className="card-image">
        <span className="sale-badge">
          {discount > 0 ? `-${discount}%` : "ƯU ĐÃI"}
        </span>
        <img
          src={getImageUrl(product.image ?? product.imagemain, "products")}
          alt={name}
        />
      </Link>
      <div className="card-content">
        <p>Tặng quà hấp dẫn khi mua sản phẩm</p>
        <Link to={`/products/${alias}`} className="card-name">
          <span className="home2-product-card__brand">{brand}</span>
          <span className="home2-product-card__name">{name}</span>
        </Link>
        <div className="card-prices">
          <strong>{sale.toLocaleString("vi-VN")}đ</strong>
          <del>{original.toLocaleString("vi-VN")}đ</del>
        </div>
        <div className="card-meta">
          <span>
            {Array.from({ length: 5 }, (_, index) =>
              index < Math.round(rating) ? "★" : "☆",
            ).join(" ")}
          </span>
          <small>{rating.toFixed(1)}</small>
        </div>
        <div className="card-stock">
          <i style={{ width: `${quantity > 0 ? 100 : 0}%` }} />
          <b>{quantity > 0 ? `CÒN LẠI ${quantity}` : "HẾT HÀNG"}</b>
        </div>
        <button type="button" onClick={() => addToCart(product)}>
          ＋ Thêm vào giỏ
        </button>
      </div>
    </article>
  );
}
