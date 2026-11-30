import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function Service() {
  const [tab, setTab] = useState("banchay");
  const [priceFrom, setPriceFrom] = useState("");
  const [priceTo, setPriceTo] = useState("");
  const [appliedPriceFrom, setAppliedPriceFrom] = useState("");
  const [appliedPriceTo, setAppliedPriceTo] = useState("");
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [currentCategoryName, setCurrentCategoryName] =
    useState("HOOGI Clinic & Spa");
  const [list, setServices] = useState([]);
  const [totalServices, setTotalServices] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get("q") || "";
  const [limit, setLimit] = useState(searchParams.get("limit") || "9");
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);

  const formatPriceInput = (val) => {
    if (!val) return "";
    const nums = val.toString().replace(/\D/g, "");
    if (!nums) return "";
    return Number(nums).toLocaleString("en-US");
  };

  const [suggestedList, setSuggestedList] = useState([]);
  const [activeSuggestedPage, setActiveSuggestedPage] = useState(0);
  const itemsPerPage = 6;
  const suggestedPages = [];
  for (let i = 0; i < suggestedList.length; i += itemsPerPage) {
    suggestedPages.push(suggestedList.slice(i, i + itemsPerPage));
  }
  useEffect(() => {
    const catParams = new URLSearchParams();
    if (searchQuery) catParams.append("q", searchQuery);
    const catQuery = catParams.toString() ? `?${catParams.toString()}` : "";

    fetch(`${API_URL}/api/services/categories${catQuery}`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          const formatted = res.data.map((cat) => ({
            id: cat.category_id,
            alias: cat.alias,
            name: cat.categoryname,
            count: cat.count || 0,
          }));
          setCategories(formatted);
        } else {
          setCategories([]);
        }
      })
      .catch((err) => console.error("Lỗi tải danh mục:", err));

    fetch(`${API_URL}/api/services/suggested`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          setSuggestedList(res.data);
        }
      })
      .catch((err) => console.error("Lỗi tải dịch vụ gợi ý:", err));
  }, [searchQuery]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (tab) params.append("sort", tab);
    if (selectedCategory) params.append("category", selectedCategory);
    if (appliedPriceFrom) params.append("priceFrom", appliedPriceFrom);
    if (appliedPriceTo) params.append("priceTo", appliedPriceTo);
    if (limit) params.append("limit", limit);
    if (page) params.append("page", page);
    if (searchQuery) params.append("q", searchQuery);

    fetch(`${API_URL}/api/services?${params.toString()}`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          setServices(res.data);
          setTotalServices(res.total || 0);
          if (searchQuery) {
            setCurrentCategoryName(`Kết quả tìm kiếm cho "${searchQuery}"`);
          } else if (selectedCategory) {
            const found = categories.find(
              (c) => c.alias === selectedCategory || c.id == selectedCategory,
            );
            if (found) setCurrentCategoryName(found.name);
          } else {
            setCurrentCategoryName("HOOGI Clinic & Spa");
          }
        }
      })
      .catch((err) => console.error("Lỗi tải dịch vụ:", err));
  }, [
    tab,
    selectedCategory,
    appliedPriceFrom,
    appliedPriceTo,
    limit,
    page,
    searchQuery,
    categories,
  ]);

  useEffect(() => {
    const params = {};
    if (selectedCategory) params.category = selectedCategory;
    if (appliedPriceFrom) params.priceFrom = appliedPriceFrom;
    if (appliedPriceTo) params.priceTo = appliedPriceTo;
    if (limit !== "9") params.limit = limit;
    if (page > 1) params.page = String(page);
    if (searchQuery) params.q = searchQuery;
    setSearchParams(params, { replace: true });
  }, [
    selectedCategory,
    appliedPriceFrom,
    appliedPriceTo,
    limit,
    page,
    searchQuery,
    setSearchParams,
  ]);

  const totalPages = Math.ceil(totalServices / Number(limit)) || 1;
  // Helper function to resolve image URL
  const getImageUrl = (imgPath) => {
    if (!imgPath) return "";
    if (imgPath.startsWith("http://") || imgPath.startsWith("https://")) {
      return imgPath;
    }
    if (imgPath.startsWith("/")) {
      return `${API_URL}${imgPath}`;
    }
    return `${API_URL}/${imgPath}`;
  };

  const cleanPrice = (val) => {
    if (!val) return "";
    return val.toString().replace(/\D/g, "");
  };

  const newsList = [
    {
      id: 1,
      title: "Kem chống nắng bị mốc là gì, xử lý thế nào an toàn?",
      img: "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?w=150",
    },
    {
      id: 2,
      title: "Kem chống nắng ung thư: Sự thật và cách dùng đúng?",
      img: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=150",
    },
    {
      id: 3,
      title: "Kem chống nắng giả là gì, nhận biết thế nào cho đúng?",
      img: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=150",
    },
  ];

  return (
    <div className="container service-inline-1">
      <div className="service-inline-2">
        <Link to="/" className="service-inline-3">
          Trang chủ
        </Link>
        <span className="service-inline-4">›</span>
        {searchQuery ? (
          <>
            <span className="service-inline-3">Từ khoá</span>
            <span className="service-inline-4">›</span>
            <span className="service-inline-5">"{searchQuery}"</span>
          </>
        ) : (
          <span className="service-inline-5">{currentCategoryName}</span>
        )}
      </div>

      <div className="service-inline-6">
        <img
          src="/backend/public/media/banners/1787211720369-dieu-tri-da-chuan-y-khoa-1-1787215476.jpg"
          alt="Banner"
          className="service-inline-7"
        />
      </div>

      <div className="service-inline-8">
        {/* Sidebar Left */}
        <aside>
          <div className="service-inline-9">
            <h3 className="service-inline-10">Danh mục</h3>
            <ul className="service-inline-11">
              <li className="service-tab">
                <Link
                  to="/user/clinic-services/bang-gia"
                  className="service-inline-13"
                >
                  <span>Giới thiệu</span>
                </Link>
              </li>
              <li className="service-tab">
                <Link
                  to="/user/clinic-services/bang-gia"
                  className="service-inline-13"
                >
                  <span>Bảng giá</span>
                </Link>
              </li>
              <li className="service-tab">
                <Link
                  to="/user/clinic-services/bang-gia"
                  className="service-inline-13"
                >
                  <span>Cẩm nang</span>
                </Link>
              </li>
            </ul>
          </div>
          <div className="service-inline-9">
            <h3 className="service-inline-10">HOOGI Clinic & Spa</h3>
            <ul className="service-inline-11">
              <li
                className={`service-inline-12 ${!selectedCategory ? "service-tab-active" : ""}`}
              >
                <Link
                  to="#"
                  onClick={(e) => {
                    e.preventDefault();
                    setPage(1);
                    setSelectedCategory("");
                    setCurrentCategoryName("HOOGI Clinic & Spa");
                  }}
                  className="service-inline-13"
                >
                  <span>Tất cả dịch vụ</span>
                  <span className="service-inline-14">
                    ({categories.reduce((acc, c) => acc + Number(c.count), 0)})
                  </span>
                </Link>
              </li>
              {categories.map((cat, idx) => (
                <li
                  key={idx}
                  className={`service-inline-12 ${selectedCategory === cat.alias ? "service-tab-active" : ""}`}
                >
                  <Link
                    to="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setPage(1);
                      setSelectedCategory(cat.alias);
                      setCurrentCategoryName(cat.name);
                    }}
                    className="service-inline-13"
                  >
                    <span>{cat.name}</span>
                    <span className="service-inline-14">({cat.count})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="service-inline-15">
            <h3 className="service-inline-16">Khoảng Giá</h3>
            <div className="service-inline-17">
              <input
                type="text"
                placeholder="đ TỪ"
                value={priceFrom}
                onChange={(e) => setPriceFrom(formatPriceInput(e.target.value))}
                className="service-inline-18"
              />
              <span className="service-inline-19">-</span>
              <input
                type="text"
                placeholder="đ ĐẾN"
                value={priceTo}
                onChange={(e) => setPriceTo(formatPriceInput(e.target.value))}
                className="service-inline-20"
              />
            </div>
            <button
              className="service-inline-21"
              onClick={() => {
                setPage(1);
                setAppliedPriceFrom(cleanPrice(priceFrom));
                setAppliedPriceTo(cleanPrice(priceTo));
              }}
            >
              Áp dụng
            </button>
          </div>
          <div className="service-inline-22">
            <h3 className="service-inline-23">Cẩm Nang Mới</h3>
            <div className="service-inline-24">
              {newsList.map((n) => (
                <Link key={n.id} to="#" className="service-inline-25">
                  <img src={n.img} alt="" className="service-inline-26" />
                  <span className="service-inline-27">{n.title}</span>
                </Link>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Content Right */}
        <main>
          {/* Toolbar */}
          <div className="service-inline-28">
            <div className="service-inline-29">
              <h1 className="service-inline-30">
                {currentCategoryName}{" "}
                <span className="service-inline-31">({totalServices})</span>
              </h1>
              <div className="service-inline-32">
                <span className="service-inline-33">
                  Hiển thị {list.length}
                </span>
                <select
                  className="service-inline-34"
                  value={limit}
                  onChange={(e) => {
                    setPage(1);
                    setLimit(e.target.value);
                  }}
                >
                  <option value="9">9</option>
                  <option value="27">27</option>
                  <option value="54">54</option>
                </select>
              </div>
            </div>
            <div className="service-inline-35">
              {[
                { id: "moinhat", label: "Mới nhất" },
                { id: "banchay", label: "Bán chạy" },
                { id: "giathap", label: "Giá thấp đến cao" },
                { id: "giacao", label: "Giá cao đến thấp" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setPage(1);
                    setTab(t.id);
                  }}
                  className={`service-inline-36 ${tab === t.id ? "service-tab-active" : ""}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="service-inline-37">
            {list.map((item) => (
              <Link
                to={`/user/clinic-services/${encodeURIComponent(item.alias || item.service_id)}`}
                className="service-service-link"
              >
                <div key={item.service_id} className="service-inline-38">
                  <div>
                    <div className="service-inline-39">
                      {item.categoryname || "Hasaki Clinic"}
                    </div>
                    <h3 className="service-inline-40">{item.servicename}</h3>
                    <div className="service-inline-41">
                      {/* <div className="service-inline-42">{item.badgetext || "AN TOÀN THẬT - HIỆU QUẢ THẬT"}</div> */}
                      <Link
                        to={`/user/clinic-services/${encodeURIComponent(item.alias || item.service_id)}`}
                        aria-label={`Xem chi tiết ${item.servicename}`}
                      >
                        <img
                          src={getImageUrl(item.imagemain)}
                          alt={item.servicename}
                          className="service-inline-43"
                        />
                      </Link>
                    </div>
                    <div className="service-inline-44">
                      {/* <span>👤 1.000+ người mua</span> */}
                      <span className="service-inline-45"> {item.star} ★</span>
                    </div>
                    <div className="service-inline-46">
                      <span className="service-inline-47">
                        {item.price
                          ? Number(item.price).toLocaleString("vi-VN") + " đ"
                          : ""}
                      </span>
                      <span className="service-inline-48">
                        {item.pricesale
                          ? Number(item.pricesale).toLocaleString("vi-VN") +
                            " đ"
                          : ""}
                      </span>
                    </div>
                    <div className="service-inline-49">
                      ⏱ {item.sessions ? `${item.sessions}` : "1 Lần"}{" "}
                      {item.duration ? `| ${item.duration}` : ""}
                    </div>
                    <p className="service-inline-50">
                      {item.subtitle ||
                        item.description ||
                        "Dịch vụ thẩm mỹ cao cấp"}{" "}
                      {/* <Link to="#" className="service-inline-51">
                      Xem thêm
                    </Link> */}
                    </p>
                  </div>
                  <div className="service-inline-52">
                    <button className="service-inline-53">1800 6324</button>
                    <button className="service-inline-54">📅 Đặt hẹn</button>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          {totalPages > 1 && (
            <div
              className="pagination"
              style={{
                display: "flex",
                justifyContent: "center",
                margin: "20px 0",
                gap: "5px",
              }}
            >
              <button
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(p - 1, 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                ‹
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  className={page === p ? "active" : ""}
                  onClick={() => {
                    setPage(p);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  style={
                    page === p
                      ? { backgroundColor: "#ec6c23", color: "#fff" }
                      : {}
                  }
                >
                  {p}
                </button>
              ))}
              <button
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(p + 1, totalPages));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                ›
              </button>
            </div>
          )}
        </main>
      </div>
      {/* Suggested Section */}
      <div className="service-inline-55 suggested-carousel">
        <h2 className="service-inline-56">GỢI Ý DÀNH RIÊNG CHO BẠN</h2>
        {suggestedPages.length > 1 && (
          <button
            type="button"
            className="suggested-carousel-btn suggested-carousel-btn--left"
            onClick={() =>
              setActiveSuggestedPage(
                (p) => (p - 1 + suggestedPages.length) % suggestedPages.length,
              )
            }
            aria-label="Sản phẩm trước"
          >
            ‹
          </button>
        )}
        <div className="suggested-carousel-viewport">
          <div
            className="suggested-carousel-track"
            style={{ transform: `translateX(-${activeSuggestedPage * 100}%)` }}
          >
            {suggestedPages.map((pageItems, pageIndex) => (
              <div
                className="suggested-carousel-page service-inline-57"
                key={pageIndex}
                style={{
                  gridTemplateColumns: `repeat(${itemsPerPage}, minmax(0, 1fr))`,
                }}
              >
                {pageItems.map((sug) => (
                  <div key={sug.id} className="service-inline-58">
                    <div>
                      <div className="service-inline-59">{sug.badge}</div>
                      <img
                        src={getImageUrl(sug.img)}
                        alt=""
                        className="service-inline-60"
                      />
                      <div className="service-inline-61">{sug.price}</div>
                      <div className="service-inline-62">{sug.title}</div>
                      <div className="service-inline-63">
                        <span className="service-inline-64">
                          {sug.rating} ★ ({sug.reviews})
                        </span>
                        <span>🛒 {sug.sales}</span>
                      </div>
                      {sug.progress && (
                        <div className="service-inline-65">
                          <div className="service-inline-66"></div>
                        </div>
                      )}
                    </div>
                    <div className="service-inline-67">⏱ {sug.time}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        {suggestedPages.length > 1 && (
          <button
            type="button"
            className="suggested-carousel-btn suggested-carousel-btn--right"
            onClick={() =>
              setActiveSuggestedPage((p) => (p + 1) % suggestedPages.length)
            }
            aria-label="Sản phẩm tiếp theo"
          >
            ›
          </button>
        )}
      </div>
      <div style={{ marginTop: "30px" }}>
        <RecentlyViewedProducts />
      </div>
    </div>
  );
}
