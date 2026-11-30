import { Children, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function PriceService() {
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const [phone, setPhone] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/price-service`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data) {
          const cats = res.data.categories || [];
          const srvs = res.data.services || [];
          setCategories(cats);
          setServices(srvs);
          if (cats.length > 0) {
            setActiveCategoryId(cats[0].category_id);
          }
        }
      })
      .catch((err) => console.error("Lỗi:", err));
  }, []);

  const handleBooking = (e) => {
    e.preventDefault();
    if (!phone.trim()) {
      alert("Vui lòng nhập số điện thoại!");
      return;
    }
    setSuccessMsg("Đặt hẹn giữ chỗ thành công!");
    setPhone("");
    setTimeout(() => setSuccessMsg(""), 3000);
  };

  const getImg = (p) => {
    if (!p)
      return "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=300";
    if (p.startsWith("http")) return p;
    return `${API_URL}${p.startsWith("/") ? "" : "/"}${p}`;
  };

  const normalizeService = (service, index) => ({
    id: service.id ?? service.service_id ?? service.serviceid ?? index,
    categoryId: service.category_id ?? service.categoryid,
    name:
      service.name ??
      service.servicename ??
      service.title ??
      "Dịch vụ chăm sóc da",
    price: service.pricesale ?? service.price ?? 0,
    image: service.image ?? service.imagemain ?? service.img ?? "",
    badge: service.badge,
    sessions: service.sessions,
    duration: service.duration,
    star: service.star,
    booking: service.booking ?? service.bookingcount,
  });

  const fallbackServices = [
    {
      id: 1,
      categoryId: 1,
      name: "Điều Trị Mụn Y Khoa",
      price: 800000,
      image: "",
      sessions: "1 Lần",
      duration: "54 phút",
      star: 4.8,
      booking: "126.1k/tháng",
    },
    {
      id: 2,
      categoryId: 1,
      name: "Mesoderm Trị Mụn",
      price: 400000,
      image: "",
      sessions: "1 Lần",
      duration: "36 phút",
      star: 4.8,
      booking: "126.1k/tháng",
    },
    {
      id: 3,
      categoryId: 1,
      name: "Trẻ Hóa Da Pico Laser",
      price: 1200000,
      image: "",
      sessions: "1 Lần",
      duration: "60 phút",
      star: 4.8,
      booking: "126.1k/tháng",
    },
  ];

  const allNormalizedServices = (
    services.length ? services : fallbackServices
  ).map(normalizeService);

  const currentCategory =
    categories.find((c) => c.category_id === activeCategoryId) || categories[0];
  const displayGroupName = currentCategory
    ? currentCategory.categoryname || currentCategory.name
    : "Dịch Vụ Phòng Khám";

  const displayServices = activeCategoryId
    ? allNormalizedServices.filter(
        (s) => String(s.categoryId) === String(activeCategoryId),
      )
    : allNormalizedServices;

  return (
    <div className="service-price-page">
      <div className="service-price-shell">
        <div className="service-price-breadcrumb">
          <Link to="/">Trang chủ</Link>
          <span className="separator">›</span>
          <Link to="/user/clinic-services">HOOGI Clinic & Spa</Link>
          <span className="separator">›</span>
          <span className="current">Bảng giá dịch vụ</span>
        </div>

        <div className="service-price-layout">
          <aside className="service-price-sidebar">
            <div className="service-booking-widget">
              <h3 className="service-sidebar-title">Đặt hẹn giữ chỗ nhanh</h3>
              <form onSubmit={handleBooking}>
                <div className="service-input-group">
                  <span className="service-phone-icon" aria-hidden="true">
                    ☎
                  </span>
                  <input
                    type="text"
                    placeholder="Nhập SĐT (VD: 0905 xxx)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="service-booking-input"
                  />
                </div>
                <button type="submit" className="service-booking-btn">
                  Đặt hẹn giữ chỗ <span aria-hidden="true">›</span>
                </button>
              </form>
              {successMsg && (
                <div className="service-success-toast">{successMsg}</div>
              )}
            </div>

            <div className="service-bestseller-widget">
              <h3 className="service-sidebar-title uppercase-title">
                DỊCH VỤ BÁN CHẠY
              </h3>
              <div className="service-bestseller-list">
                {displayServices.slice(0, 2).map((item) => (
                  <div key={item.id} className="service-bestseller-card">
                    <div className="service-card-img-wrap">
                      <img
                        src={getImg(item.image)}
                        alt={item.name}
                        className="service-card-img"
                      />
                    </div>
                    <div className="service-card-body">
                      <div className="service-card-price">
                        {Number(item.price || 400000).toLocaleString("vi-VN")} đ
                      </div>
                      <h4 className="service-card-name">{item.name}</h4>
                      <div className="service-card-meta-row">
                        <span className="service-rating-star">
                          {item.star || "4.8"} ★
                        </span>
                        <span className="service-sold-count">
                          🛒{" "}
                          {item.booking !== undefined && item.booking !== null
                            ? Number(item.booking) >= 1000
                              ? (Number(item.booking) / 1000).toFixed(1)
                              : item.booking
                            : "126.1"}
                          k/tháng
                        </span>
                      </div>
                      <div className="service-card-duration">
                        <span aria-hidden="true">◷</span>{" "}
                        {item.sessions || "1 Lần"}
                        {item.duration ? ` | ${item.duration}` : ""}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <main className="service-price-main">
            {categories.length > 0 && (
              <div
                className="service-category-tabs"
                style={{
                  display: "flex",
                  gap: "10px",
                  flexWrap: "wrap",
                  marginBottom: "20px",
                }}
              >
                {categories.map((cat) => (
                  <button
                    key={cat.category_id}
                    onClick={() => setActiveCategoryId(cat.category_id)}
                    className={`service-cat-tab-btn ${activeCategoryId === cat.category_id ? "active" : ""}`}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "6px",
                      border: "1px solid #287454",
                      background:
                        activeCategoryId === cat.category_id
                          ? "#287454"
                          : "#fff",
                      color:
                        activeCategoryId === cat.category_id
                          ? "#fff"
                          : "#145b3f",
                      cursor: "pointer",
                      fontWeight: "600",
                      fontSize: "14px",
                      transition: "all 0.2s",
                    }}
                  >
                    {cat.categoryname}
                  </button>
                ))}
              </div>
            )}

            <div className="service-table-header-wrap">
              <h2 className="service-group-title">{displayGroupName}</h2>
              <div className="service-title-underline"></div>
            </div>

            <div className="service-price-table">
              {displayServices.length === 0 ? (
                <div
                  style={{
                    padding: "20px",
                    textAlign: "center",
                    color: "#666",
                  }}
                >
                  Không có dịch vụ trong danh mục này.
                </div>
              ) : (
                displayServices.map((s, idx) => (
                  <div key={s.id || idx} className="price-row">
                    <div className="price-row-name">
                      <span>{s.name}</span>
                    </div>
                    <div className="price-row-duration">
                      {s.sessions || s.duration
                        ? `${s.sessions || "1 Lần"}${s.duration ? ` | ${s.duration}` : ""}`
                        : idx % 2 === 0
                          ? "1 Lần | 54 phút"
                          : "Tùy tình trạng | 36 phút"}
                    </div>
                    <div className="price-row-price">
                      {Number(s.price || 400000).toLocaleString("vi-VN")} đ
                    </div>
                  </div>
                ))
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
