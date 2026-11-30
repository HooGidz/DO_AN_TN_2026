import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

const getImageUrl = (image) => {
  if (!image) return "https://via.placeholder.com/150";
  if (/^https?:\/\//i.test(image)) return image;
  return `${API_URL}/${image.replace(/^\/+/, "")}`;
};

const PASTEL_COLORS = [
  "#fdf2f8", // pink-50
  "#f5f3ff", // purple-50
  "#eff6ff", // blue-50
  "#ecfdf5", // emerald-50
  "#fffbeb", // amber-50
  "#fef2f2", // red-50
  "#f0fdf4", // green-50
  "#fefce8", // yellow-50
];

const getPastelColor = (id) => PASTEL_COLORS[(id || 0) % PASTEL_COLORS.length];

export default function BrandListPage() {
  const [groupedBrands, setGroupedBrands] = useState({});
  const [totalBrands, setTotalBrands] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeLetter, setActiveLetter] = useState("0-9");
  const navigate = useNavigate();

  useEffect(() => {
    fetch(`${API_URL}/api/brands/all-grouped`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setGroupedBrands(data.data || {});
          setTotalBrands(data.total || 0);
        }
      })
      .catch((err) => console.error("Error fetching grouped brands:", err))
      .finally(() => setLoading(false));
  }, []);

  const alphabetKeys = ["0-9", ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))];

  const scrollToLetter = (letter) => {
    setActiveLetter(letter);
    const el = document.getElementById(`brand-group-${letter}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="brand-list-page">
      <nav className="product-breadcrumb">
          <Link to="/user/home">Trang chủ</Link>
          <span>›</span>
          <strong>Thương hiệu</strong>
        </nav>

      <div className="brand-list-container">
        <h1 className="brand-list-page-title">Thương hiệu</h1>
        <p className="brand-list-subtitle">Xem {totalBrands} thương hiệu</p>

        {/* Alphabet Filter Bar */}
        <div className="brand-alphabet-bar">
          {alphabetKeys.map((letter) => {
            const count = groupedBrands[letter]?.length || 0;
            const hasItems = count > 0;
            return (
              <button
                key={letter}
                type="button"
                className={`brand-alphabet-btn ${activeLetter === letter ? "active" : ""} ${!hasItems ? "disabled" : ""}`}
                onClick={() => hasItems && scrollToLetter(letter)}
                disabled={!hasItems}
              >
                {letter}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="brand-loading">Đang tải danh sách thương hiệu...</div>
        ) : (
          <div className="brand-groups-wrapper">
            {alphabetKeys.map((letter) => {
              const brandsInGroup = groupedBrands[letter] || [];
              if (brandsInGroup.length === 0) return null;

              return (
                <div key={letter} id={`brand-group-${letter}`} className="brand-group-section">
                  <h2 className="brand-group-title">{letter}</h2>
                  <div className="brand-cards-grid">
                    {brandsInGroup.map((brand) => {
                      const pastelBg = getPastelColor(brand.brand_id);
                      const coverImg = brand.logo_url;
                      return (
                        <div
                          key={brand.brand_id}
                          className="brand-item-card"
                          onClick={() =>
                            navigate(
                              `/user/brands/${encodeURIComponent(brand.slug)}`,
                            )
                          }
                        >
                          <div
                            className="brand-card-cover"
                            style={{ backgroundColor: pastelBg }}
                          >
                            {coverImg && (
                              <img
                                src={getImageUrl(coverImg)}
                                alt={brand.brandname}
                                className="brand-cover-img"
                              />
                            )}
                            {/* <div className="brand-card-logo-box">
                              <img
                                src={getImageUrl(brand.logo_url || coverImg)}
                                alt={brand.brandname}
                                className="brand-logo-img"
                              />
                            </div> */}
                          </div>
                          <div className="brand-card-name">{brand.brandname}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
