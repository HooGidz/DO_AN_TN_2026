import { Fragment, useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");
const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = API_URL.replace(/\/+$/, "");
  return image.startsWith("/")
    ? `${baseUrl}${image}`
    : `${baseUrl}/media/products/${image}`;
};

const logos = [
  "CeraVe",
  "COCOON",
  "dear Klairs",
  "BIODERMA",
  "Cetaphil",
  "L'ORÉAL",
  "LA ROCHE-POSAY",
  "SKIN1004",
  "Vichy",
  "Innisfree",
  "The Ordinary",
  "3CE",
  "Bioderma",
];
const filters = [
  [
    "THƯƠNG HIỆU",
    [
      "B.O.M(248)",
      "Cocoon(208)",
      "Maybelline(171)",
      "3CE(154)",
      "Vacosi(153)",
      "L'Oreal(152)",
      "Silkygirl(135)",
    ],
  ],
  [
    "TÌNH TRẠNG TÓC",
    [
      "Tóc khô xơ và hư tổn (140)",
      "Tóc dễ gãy rụng, mỏng và xẹp (121)",
      "Tóc dầu bết (67)",
      "Tóc xơ rối và khó vào nếp (55)",
      "Da đầu gàu ngứa (42)",
    ],
  ],
  [
    "PHÂN LOẠI",
    ["Có cồn (32)", "Dạng dầu (25)", "Không cồn (8)", "Vật lý (7)"],
  ],
  [
    "DÒNG SẢN PHẨM",
    [
      "Sản phẩm mới (26)",
      "Cấp ẩm (16)",
      "Phục hồi (163)",
      "Sản phẩm chăm sóc (85)",
      "Ngừa rụng tóc (19)",
    ],
  ],
  [
    "NHÓM HƯƠNG",
    [
      "Hương hoa cỏ (18)",
      "Hương phương Đông (10)",
      "Hương gỗ (18)",
      "Hương trái cây (10)",
    ],
  ],
  [
    "NỒNG ĐỘ NƯỚC HOA",
    [
      "Eau de Parfum (E.D.P)",
      "Eau de Toilette (E.D.T)",
      "Fragrance Mist/Body Spray",
    ],
  ],
  [
    "VẤN ĐỀ VỀ DA",
    [
      "Da lão, nhăn, nứt (9)",
      "Da mụn, sần, không đều màu (6)",
      "Da dầu, lỗ chân lông to (6)",
      "Da nhạy cảm, kích ứng (4)",
    ],
  ],
  [
    "DUNG TÍCH",
    [
      "Fullsize (352)",
      "Combo (500)",
      "1 miếng (162)",
      "Mini size (203)",
      "Cỡ lớn (55)",
    ],
  ],
  [
    "THÀNH PHẦN NỔI BẬT",
    [
      "Hyaluronic Acid (29)",
      "Niacinamide (16)",
      "BHA (Salicylic Acid) (15)",
      "Chống oxy hóa (14)",
    ],
  ],
  [
    "LOẠI DA",
    [
      "Da thường/hỗn hợp da dầu (11)",
      "Da dầu (9)",
      "Da thường/hỗn hợp da khô (5)",
      "Da khô (5)",
      "Da nhạy cảm (4)",
    ],
  ],
  [
    "CÔNG DỤNG CHÍNH",
    [
      "Làm sáng và đều màu da (8)",
      "Dưỡng ẩm và cấp nước (6)",
      "Ngừa nám, đồi mồi (5)",
      "Làm dịu, phục hồi và tái tạo da (2)",
    ],
  ],
  ["MÀU SẮC", ["Hồng (162)", "Nâu (98)", "Đỏ (93)", "Đen (68)", "Cam (41)"]],
  [
    "LOẠI SẢN PHẨM",
    [
      "Mặt nạ giấy (64)",
      "Sữa rửa mặt (27)",
      "Kem chống nắng (26)",
      "Serum (16)",
      "Sữa tắm (14)",
    ],
  ],
  [
    "KẾT CẤU",
    [
      "Mặt nạ (30)",
      "Dạng nước (38)",
      "Dạng muối (8)",
      "Miếng (28)",
      "Dạng serum (22)",
    ],
  ],
  [
    "GIỚI TÍNH",
    ["Unisex (87)", "Nữ (60)", "Nam (22)", "Bé trai và bé gái (7)"],
  ],
  [
    "ĐẶC TÍNH",
    [
      "Dạng kem (71)",
      "Dạng lỏng (140)",
      "Hương thảo mộc (33)",
      "Không cồn (22)",
      "Chống nắng phổ rộng (10)",
    ],
  ],
  [
    "XUẤT XỨ THƯƠNG HIỆU",
    [
      "Hàn Quốc (684)",
      "Mỹ (558)",
      "Việt Nam (109)",
      "Nhật Bản (85)",
      "Pháp (712)",
    ],
  ],
];
export default function Product() {
  const { setCartCount } = useOutletContext() || { setCartCount: () => {} };
  const { alias } = useParams();
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [currentCategory, setCurrentCategory] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState("Sản phẩm mới");
  const [price, setPrice] = useState(["", ""]);
  const [tempPrice, setTempPrice] = useState(["", ""]);

  const formatPriceInput = (val) => {
    if (!val) return "";
    const nums = val.toString().replace(/\D/g, "");
    if (!nums) return "";
    return Number(nums).toLocaleString("en-US");
  };

  const cleanPrice = (val) => {
    if (!val) return "";
    return val.toString().replace(/,/g, "");
  };
  // 1. STATE LƯU DANH SÁCH THƯƠNG HIỆU, LOẠI DA, DUNG TÍCH, XUẤT XỨ VÀ SẢN PHẨM BÁN CHẠY TỪ BACKEND
  const [brands, setBrands] = useState([]);
  const [sidebarCategories, setSidebarCategories] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [selectedBrand, setSelectedBrand] = useState("");
  const [skinTypes, setSkinTypes] = useState([]);
  const [selectedSkinType, setSelectedSkinType] = useState("");
  const [sizes, setSizes] = useState([]);
  const [selectedSize, setSelectedSize] = useState("");
  const [origins, setOrigins] = useState([]);
  const [selectedOrigin, setSelectedOrigin] = useState("");
  const [bestSellers, setBestSellers] = useState([]);

  useEffect(() => {
    setSelectedBrand("");
    setSelectedSkinType("");
    setSelectedSize("");
    setSelectedOrigin("");
  }, [alias]);

  // 2. FETCH CẢ DỮ LIỆU SẢN PHẨM, BRANDS, SKIN TYPES, SIZES, ORIGINS VÀ BEST SELLERS
  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      try {
        setLoading(true);

        // Chuẩn bị URL query sản phẩm
        let queryParams = [];
        if (alias) queryParams.push(`category=${encodeURIComponent(alias)}`);
        if (selectedBrand)
          queryParams.push(`brand=${encodeURIComponent(selectedBrand)}`);
        if (selectedSkinType)
          queryParams.push(`skintype=${encodeURIComponent(selectedSkinType)}`);
        if (selectedSize)
          queryParams.push(`size=${encodeURIComponent(selectedSize)}`);
        if (selectedOrigin)
          queryParams.push(`origin=${encodeURIComponent(selectedOrigin)}`);
        
        // Thêm lọc giá
        if (price[0]) queryParams.push(`minPrice=${cleanPrice(price[0])}`);
        if (price[1]) queryParams.push(`maxPrice=${cleanPrice(price[1])}`);

        // Thêm sắp xếp
        if (sort) queryParams.push(`sort=${encodeURIComponent(sort)}`);

        const queryString = queryParams.length
          ? `?${queryParams.join("&")}`
          : "";

        // Gọi đồng thời API: lấy sản phẩm, thương hiệu, loại da, dung tích, xuất xứ, bán chạy theo category nếu có
        const categoryQuery = alias ? `?category=${encodeURIComponent(alias)}` : "";
        const [prodRes, brandRes, skinRes, sizeRes, originRes, bestRes] = await Promise.all([
          fetch(`${API_URL}/api/products${queryString}`),
          fetch(`${API_URL}/api/products/brands${categoryQuery}`),
          fetch(`${API_URL}/api/products/skintypes${categoryQuery}`),
          fetch(`${API_URL}/api/products/sizes${categoryQuery}`),
          fetch(`${API_URL}/api/products/origins${categoryQuery}`),
          fetch(`${API_URL}/api/products/bestsellers${categoryQuery}`),
        ]);

        if (prodRes.ok) {
          const prodResult = await prodRes.json();
          if (prodResult.success && active) {
            if (Array.isArray(prodResult.data)) {
              setProducts(prodResult.data);
            }
            setTotalProducts(Number(prodResult.total) || 0);
            setCurrentCategory(prodResult.category || null);
            setSidebarCategories(prodResult.sidebarCategories || []);
            setAllCategories(Array.isArray(prodResult.allCategories) ? prodResult.allCategories : []);
            setBreadcrumbs(
              Array.isArray(prodResult.breadcrumbs) ? prodResult.breadcrumbs : [],
            );
          }
        }

        if (brandRes.ok) {
          const brandResult = await brandRes.json();
          const brandData = brandResult.success ? brandResult.data : brandResult;
          const activeBrands = Array.isArray(brandData)
            ? brandData.filter((b) => b.isactive !== false)
            : [];
          if (active) setBrands(activeBrands);
        }

        if (skinRes.ok) {
          const skinResult = await skinRes.json();
          const skinData = skinResult.success ? skinResult.data : skinResult;
          const activeSkins = Array.isArray(skinData) ? skinData : [];
          if (active) setSkinTypes(activeSkins);
        }

        if (sizeRes.ok) {
          const sizeResult = await sizeRes.json();
          const sizeData = sizeResult.success ? sizeResult.data : sizeResult;
          const activeSizes = Array.isArray(sizeData) ? sizeData : [];
          if (active) setSizes(activeSizes);
        }

        if (originRes.ok) {
          const originResult = await originRes.json();
          const originData = originResult.success ? originResult.data : originResult;
          const activeOrigins = Array.isArray(originData) ? originData : [];
          if (active) setOrigins(activeOrigins);
        }

        if (bestRes.ok) {
          const bestResult = await bestRes.json();
          const bestData = bestResult.success ? bestResult.data : bestResult;
          const activeBests = Array.isArray(bestData) ? bestData : [];
          if (active) setBestSellers(activeBests);
        }

      } catch (error) {
        console.error("Lỗi khi tải dữ liệu:", error);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, [alias, selectedBrand, selectedSkinType, selectedSize, selectedOrigin, price, sort]);

  const categoryTitle =
    currentCategory?.categoryname ||
    (alias ? alias.replace(/-/g, " ") : "Sức Khỏe - Làm Đẹp");

  return (
    <main className="catalog-page">
      <div className="catalog-shell">
        <div className="catalog-crumb">
          <Link to="/">Trang chủ</Link>
          {breadcrumbs.length > 0 ? (
            breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <Fragment key={crumb.category_id || idx}>
                  <span>{">"}</span>
                  {isLast ? (
                    <span>
                      {crumb.categoryname}
                    </span>
                  ) : (
                    <Link to={`/user/danh-muc/${crumb.alias}`}>
                      {crumb.categoryname}
                    </Link>
                  )}
                </Fragment>
              );
            })
          ) : (
            <>
              <span>{">"}</span>
              <span>
                {categoryTitle} ({totalProducts.toLocaleString("vi-VN")})
              </span>
            </>
          )}
        </div>
        {/* THƯƠNG HIỆU */}
        <section className="catalog-brands">
          <div className="catalog-brands-inner">
            <button
              className={`catalog-brand ${selectedBrand === "" ? "active" : ""}`}
              type="button"
              onClick={() => setSelectedBrand("")}
            >
              Tất cả thương hiệu
            </button>
            {brands.map((b, i) => (
              <button
                className={`catalog-brand brand-${i} ${selectedBrand === (b.alias || b.brandname) ? "active" : ""}`}
                type="button"
                key={b.brand_id || i}
                onClick={() => setSelectedBrand(b.alias || b.brandname)}
              >
                <img
                  src={getImageUrl(b.brandimage || b.logo || "")}
                  alt={b.brandname || b.alias || `Brand ${i + 1}`}
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = "/frontend/images/default-brand.png";
                  }}
                />
              </button>
            ))}
          </div>
        </section>

        <div className="catalog-heading">
          <h1>
            {categoryTitle} ({totalProducts.toLocaleString("vi-VN")})
          </h1>
          <span>Hiển thị 40</span>
        </div>
        
        <div className="catalog-layout">
          <aside className="catalog-filter">
            {/* <h3>DANH MỤC SẢN PHẨM</h3> */}
            <ul className="category-list">
              {sidebarCategories.map((x) => (
                <li
                  key={x.category_id}
                  className={`category-item level-${x.level || 0} ${
                    x.category_id === currentCategory?.category_id ? "active" : ""
                  }`}
                >
                  <Link to={`/user/danh-muc/${x.alias}`}>{x.categoryname}</Link>
                </li>
              ))}
            </ul>

            <div className="filter-section">
              <h3>KHOẢNG GIÁ</h3>
              <div className="price-inputs">
                <input
                  placeholder="TỪ"
                  value={tempPrice[0]}
                  onChange={(e) => setTempPrice([formatPriceInput(e.target.value), tempPrice[1]])}
                />
                <i>-</i>
                <input
                  placeholder="ĐẾN"
                  value={tempPrice[1]}
                  onChange={(e) => setTempPrice([tempPrice[0], formatPriceInput(e.target.value)])}
                />
              </div>
              <button 
                className="apply-price" 
                type="button"
                onClick={() => setPrice(tempPrice)}
              >
                ÁP DỤNG
              </button>
            </div>
            {/* 4. ĐƯA DANH SÁCH BRANDS VÀO BỘ LỌC BÊN SIDEBAR */}
            <div className="filter-section">
              <h3>THƯƠNG HIỆU</h3>
              {brands.slice(0, 10).map((b) => (
                <label className="check-row" key={b.brand_id}>
                  <input
                    type="checkbox"
                    checked={selectedBrand === (b.alias || b.brandname)}
                    onChange={() => {
                      if (selectedBrand === (b.alias || b.brandname)) {
                        setSelectedBrand("");
                      } else {
                        setSelectedBrand(b.alias || b.brandname);
                      }
                    }}
                  />
                  <span>{b.brandname} ({b.product_count || 0})</span>
                </label>
              ))}
            </div>
            <div className="filter-section">
              <h3>VẤN ĐỀ VỀ DA</h3>
              {skinTypes.slice(0, 10).map((s) => (
                <label className="check-row" key={s.skintype}>
                  <input
                    type="checkbox"
                    checked={selectedSkinType === s.skintype}
                    onChange={() => {
                      if (selectedSkinType === s.skintype) {
                        setSelectedSkinType("");
                      } else {
                        setSelectedSkinType(s.skintype);
                      }
                    }}
                  />
                  <span>{s.skintype} ({s.product_count || 0})</span>
                </label>
              ))}
            </div>
            <div className="filter-section">
              <h3>DUNG TÍCH</h3>
              {sizes.slice(0, 10).map((sz) => (
                <label className="check-row" key={sz.size}>
                  <input
                    type="checkbox"
                    checked={selectedSize === sz.size}
                    onChange={() => {
                      if (selectedSize === sz.size) {
                        setSelectedSize("");
                      } else {
                        setSelectedSize(sz.size);
                      }
                    }}
                  />
                  <span>{sz.size} ({sz.product_count || 0})</span>
                </label>
              ))}
            </div>
            <div className="filter-section">
              <h3>XUẤT XỨ THƯƠNG HIỆU</h3>
              {origins.slice(0, 10).map((o) => (
                <label className="check-row" key={o.origin}>
                  <input
                    type="checkbox"
                    checked={selectedOrigin === o.origin}
                    onChange={() => {
                      if (selectedOrigin === o.origin) {
                        setSelectedOrigin("");
                      } else {
                        setSelectedOrigin(o.origin);
                      }
                    }}
                  />
                  <span>{o.origin} ({o.product_count || 0})</span>
                </label>
              ))}
            </div>
            {/* {filters.map(([title, list]) => (
              <div className="filter-section" key={title}>
                <h3>{title}</h3>
                {list.map((x) => (
                  <label className="check-row" key={x}>
                    <input type="checkbox" />
                    <span>{x}</span>
                  </label>
                ))}
              </div>
            ))} */}
          </aside>
          <section className="catalog-results">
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
            {loading ? (
              <div className="catalog-loading">Đang tải sản phẩm...</div>
            ) : (
              <div className="catalog-grid">
                {products.slice(0, 40).map((p, i) => (
                  <Card
                    product={p}
                    index={i}
                    key={p.product_id ?? p.Product_ID ?? i}
                    onCart={() => setCartCount((c) => c + 1)}
                  />
                ))}
              </div>
            )}
            <nav className="catalog-pagination">
              <button>‹</button>
              {[1, 2, 3, 4, 5].map((x) => (
                <button className={x === 1 ? "active" : ""} key={x}>
                  {x}
                </button>
              ))}
              <em>...</em>
              <button>190</button>
              <button>›</button>
            </nav>
          </section>
        </div>
        {/* <section className="recently-viewed">
          <h2>SẢN PHẨM BÁN CHẠY</h2>
          <div className="recent-grid">
            {bestSellers.slice(0, 6).map((p, i) => (
              <Card compact product={p} index={i} key={p.product_id || i} />
            ))}
          </div>
        </section> */}
      </div>
    </main>
  );
}
// Sản phẩm
function Card({ product, index, onCart = () => {}, compact = false }) {
  const id = product.product_id ?? product.Product_ID ?? index;
  const name = product.name ?? product.Name ?? "";
  const brand = product.brandname ?? product.Brands ?? product.brands ?? "";
  const original = Number(product.price ?? product.Price ?? 0);
  const sale = Number(product.pricesale ?? product.PriceSale ?? original);
  const rating = Math.min(
    5,
    Math.max(0, Number(product.rating ?? product.star ?? 0) || 0),
  );
  const discount = Math.max(
    0,
    Number(
      product.discount_percent ??
        (original > 0 ? Math.round(((original - sale) / original) * 100) : 0),
    ) || 0,
  );
  const quantity = Math.max(0, Number(product.quantity) || 0);
  return (
    <article
      className={`catalog-card ${compact ? "catalog-card--compact" : ""}`}
    >
      <Link to={`/san-pham/${id}`} className="card-image">
        {/* <span className="time-badge">DUY NHẤT 9H - 24H</span> */}
        <span className="sale-badge">
          {discount > 0 ? `-${discount}%` : "ƯU ĐÃI"}
        </span>
        {/* <span className="price-badge">{`${Math.round(sale / 1000)}K`}</span> */}
        <img
          src={getImageUrl(
            product.image ?? product.imagemain ?? product.ImageMain ?? "",
          )}
          alt={name}
        />
      </Link>
      <div className="card-content">
        <p>Tặng quà hấp dẫn khi mua sản phẩm</p>
        <Link className="card-name" to={`/san-pham/${id}`}>
          <span class="home2-product-card__brand">{brand}</span>
          <a
            class="home2-product-card__name"
            href={`/san-pham/${id}`}
            data-discover="true"
          >
            {name}
          </a>
        </Link>
        <div className="card-prices">
          <strong>{sale.toLocaleString("vi-VN")}đ</strong>
          <del>{original.toLocaleString("vi-VN")}đ</del>
        </div>
        <div className="card-meta">
          <span>
            {Array.from({ length: 5 }, (_, starIndex) =>
              starIndex < Math.round(rating) ? "★" : "☆",
            ).join(" ")}
          </span>
          <small>{rating.toFixed(1)}</small>
        </div>
        {!compact && (
          <>
            <div className="card-stock">
              <i style={{ width: `${quantity > 0 ? 100 : 0}%` }} />
              <b>{quantity > 0 ? `CÒN LẠI ${quantity}` : "HẾT HÀNG"}</b>
            </div>
            <button onClick={onCart} type="button">
              ＋ Thêm vào giỏ
            </button>
          </>
        )}
      </div>
    </article>
  );
}
