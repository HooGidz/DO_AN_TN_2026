import axios from "axios";
import Cookies from "js-cookie";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const SERVICE_TABS = [
  ["section-mota", "Mô tả"],
  ["section-thongso", "Thông số"],
  ["section-danhgia", "Đánh giá"],
  ["section-hoidap", "Hỏi đáp"],
];

const BOOKING_TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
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

function formatBookingDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1].slice(-2)}` : "";
}

function getLocalIsoDate() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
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

function ServiceDetail() {
  const { alias } = useParams();
  const { onOpenAuth = () => {} } = useOutletContext() || {};
  const [service, setService] = useState(null);
  const [relatedServices, setRelatedServices] = useState([]);
  const [suggestedProducts, setSuggestedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [loadingWishlist, setLoadingWishlist] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  const getToken = () =>
    Cookies.get("userToken") ||
    localStorage.getItem("userToken") ||
    localStorage.getItem("HOOGI_user_token") ||
    "";
  const [activeImage, setActiveImage] = useState("");
  const [activeTab, setActiveTab] = useState("section-mota");
  const [isDetailExpanded, setIsDetailExpanded] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [user] = useState(() => {
    try {
      const stored =
        Cookies.get("HOOGI_user") || localStorage.getItem("HOOGI_user");
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error("Không thể đọc thông tin người dùng:", error);
      return null;
    }
  });
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    customer_name: user?.fullname || user?.username || "",
    customer_phone: user?.phone || "",
    customer_email: user?.email || "",
    appointment_date: "",
    appointment_time: "",
    note: "",
  });
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingMessage, setBookingMessage] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [unavailableTimeSlots, setUnavailableTimeSlots] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const bookingDateInputRef = useRef(null);

  const handleOpenBooking = () => {
    if (!user) {
      onOpenAuth();
      return;
    }

    setBookingForm({
      customer_name: user?.fullname || user?.username || "",
      customer_phone: user?.phone || user?.phone_number || "",
      customer_email: user?.email || "",
      appointment_date: "",
      appointment_time: "",
      note: "",
    });
    setBookingMessage("");
    setBookingSuccess(false);
    setUnavailableTimeSlots([]);
    setAvailabilityError("");
    setAvailabilityLoading(false);
    setShowBookingModal(true);
  };

  const handleUseDefaultBookingInfo = () => {
    if (!user) return;

    setBookingForm((currentForm) => ({
      ...currentForm,
      customer_name: user.fullname || user.username || "",
      customer_phone: user.phone || user.phone_number || "",
      customer_email: user.email || "",
    }));
  };

  const openBookingCalendar = () => {
    const dateInput = bookingDateInputRef.current;
    if (typeof dateInput?.showPicker === "function") {
      dateInput.showPicker();
    } else {
      dateInput?.focus();
      dateInput?.click();
    }
  };

  const handleBookingSubmit = async (e) => {
    e.preventDefault();
    setBookingSubmitting(true);
    setBookingMessage("");

    try {
      const token = getToken();
      const response = await axios.post(
        `${API_URL}/api/appointment`,
        {
          service_id: service.service_id,
          account_id: user?.account_id || null,
          customer_name: bookingForm.customer_name,
          customer_phone: bookingForm.customer_phone,
          customer_email: bookingForm.customer_email,
          appointment_date: bookingForm.appointment_date,
          appointment_time: bookingForm.appointment_time,
          note: bookingForm.note,
          total_price: service.pricesale || service.price || 0,
          status: "PENDING",
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (response.data?.success) {
        setBookingSuccess(true);
      } else {
        throw new Error(response.data?.message || "Không thể đặt lịch hẹn");
      }
    } catch (err) {
      console.error("Booking error:", err);
      if (err.response?.status === 409 && bookingForm.appointment_time) {
        setUnavailableTimeSlots((currentSlots) =>
          Array.from(new Set([...currentSlots, bookingForm.appointment_time])),
        );
        setBookingForm((currentForm) => ({
          ...currentForm,
          appointment_time: "",
        }));
      }
      setBookingMessage(
        err.response?.data?.message ||
          err.message ||
          "Có lỗi xảy ra khi đặt lịch hẹn",
      );
    } finally {
      setBookingSubmitting(false);
    }
  };

  useEffect(() => {
    const appointmentDate = bookingForm.appointment_date;
    if (!showBookingModal || !appointmentDate) return undefined;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const token = getToken();
      setAvailabilityLoading(true);
      setAvailabilityError("");

      axios
        .get(`${API_URL}/api/appointment/availability`, {
          params: { date: appointmentDate },
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (!data?.success || !Array.isArray(data.unavailableTimes)) {
            throw new Error(
              data?.message || "Không thể tải tình trạng khung giờ",
            );
          }
          setUnavailableTimeSlots(data.unavailableTimes);
        })
        .catch((err) => {
          if (axios.isCancel(err)) return;
          console.error("Availability lookup error:", err);
          setAvailabilityError(
            err.response?.data?.message ||
              err.message ||
              "Không thể kiểm tra khung giờ",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setAvailabilityLoading(false);
        });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [bookingForm.appointment_date, showBookingModal]);

  useEffect(() => {
    const loadService = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await axios.get(
          `${API_URL}/api/services/detail/${encodeURIComponent(alias)}`,
        );
        if (response.data?.success) {
          const nextService = response.data.data.service;
          setService(nextService);
          setActiveImage(
            nextService.galleryImages?.[0] || nextService.imagemain || "",
          );
          setRelatedServices(response.data.data.relatedServices || []);
          setSuggestedProducts(response.data.data.suggestedProducts || []);
        }
      } catch (error) {
        console.error("Không thể tải chi tiết dịch vụ:", error);
        setError("Không thể tải thông tin dịch vụ.");
      } finally {
        setLoading(false);
      }
    };
    loadService();
  }, [alias]);

  const galleryImages = service?.galleryImages?.length
    ? service.galleryImages
    : [service?.imagemain].filter(Boolean);

  const [isHovered, setIsHovered] = useState(false);
  const activeImageIndex = useMemo(() => {
    const idx = galleryImages.findIndex((img) => img === activeImage);
    return idx !== -1 ? idx : 0;
  }, [galleryImages, activeImage]);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      setIsWishlisted(false);
      const token = getToken();
      if (!token || !service?.service_id) return;
      try {
        const res = await axios.get(
          `${API_URL}/api/wishlist/check-service/${service.service_id}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (active && res.data?.success) {
          setIsWishlisted(Boolean(res.data.isWishlisted));
        }
      } catch (err) {
        console.error("Check service wishlist status error:", err);
      }
    };
    checkStatus();
    return () => {
      active = false;
    };
  }, [service?.service_id, user]);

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
        { service_id: service.service_id },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (res.data.success) {
        setIsWishlisted(res.data.isWishlisted);
        setToastMessage(res.data.message);
        setTimeout(() => setToastMessage(""), 3500);
      }
    } catch (err) {
      console.error("Toggle service wishlist error:", err);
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

  const setActiveImageIndex = (indexOrUpdater) => {
    const newIndex =
      typeof indexOrUpdater === "function"
        ? indexOrUpdater(activeImageIndex)
        : indexOrUpdater;
    if (galleryImages[newIndex]) {
      setActiveImage(galleryImages[newIndex]);
    }
  };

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
    if (!galleryImages || galleryImages.length <= 1 || isHovered) return;

    const timer = setInterval(() => {
      setActiveImageIndex((prevIndex) =>
        prevIndex === galleryImages.length - 1 ? 0 : prevIndex + 1,
      );
    }, 5000);

    return () => clearInterval(timer);
  }, [galleryImages, isHovered, activeImageIndex]);

  useEffect(() => {
    if (scrollRef.current && scrollRef.current.children[activeImageIndex]) {
      scrollRef.current.children[activeImageIndex].scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeImageIndex]);

  useEffect(() => {
    if (!service) return undefined;

    const sections = SERVICE_TABS.map(([sectionId]) =>
      document.getElementById(sectionId),
    ).filter(Boolean);
    if (!sections.length) return undefined;

    const stickyBar = document.querySelector(".service-sticky-bar");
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
  }, [service]);

  useEffect(() => {
    const handleScroll = () => {
      setShowStickyBar(window.scrollY > 650);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const formatPrice = (value) =>
    `${Number(value || 0).toLocaleString("vi-VN")} đ`;

  const scrollToSection = (sectionId) => {
    setActiveTab(sectionId);
    scrollToProductSection(sectionId);
  };

  if (loading)
    return (
      <div className="product-page">
        <div className="product-shell product-loading">Đang tải...</div>
      </div>
    );
  if (error || !service)
    return (
      <div className="product-page">
        <div className="product-shell product-error">
          {error || "Không tìm thấy dịch vụ."}
        </div>
      </div>
    );

  return (
    <main className="product-page service-detail-page">
      <div className="product-shell">
        <nav className="product-breadcrumb">
          <Link to="/user/home">Trang chủ</Link>
          <span>›</span>
          <Link to="/user/clinic-services">Dịch vụ</Link>
          <span>›</span>
          <strong>{service.servicename}</strong>
        </nav>

        <div
          className={`sticky-purchase-bar service-sticky-bar ${
            showStickyBar ? "is-visible" : ""
          }`}
          aria-hidden={!showStickyBar}
        >
          <div className="sticky-purchase-main">
            <div className="sticky-product-summary">
              <img src={imageUrl(service.imagemain)} alt="" />
              <div className="sticky-product-info">
                <strong>{service.servicename}</strong>
                <div className="sticky-product-price-inline">
                  <strong>
                    {formatPrice(service.pricesale || service.price)}
                  </strong>
                  {service.pricesale &&
                    Number(service.price) > Number(service.pricesale) && (
                      <del>{formatPrice(service.price)}</del>
                    )}
                </div>
              </div>
            </div>
            <button type="button" onClick={handleOpenBooking}>
              ĐẶT HẸN NGAY
            </button>
          </div>
          <nav className="sticky-purchase-tabs" aria-label="Điều hướng dịch vụ">
            {SERVICE_TABS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                className={activeTab === key ? "active" : ""}
                onClick={() => scrollToSection(key)}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="product-layout">
          <section className="product-main">
            <div className="product-card">
              <div className="gallery">
                <div
                  className="gallery-stage"
                  onMouseEnter={() => setIsHovered(true)}
                  onMouseLeave={() => setIsHovered(false)}
                >
                  {/* <div className="service-badge-top">AN TOÀN THẬT - HIỆU QUẢ THẬT</div> */}
                  <img
                    className="main-product-image"
                    src={imageUrl(activeImage || galleryImages[0])}
                    alt={service.servicename}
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
                      {galleryImages.map((image, index) => (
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
                  <div
                    className="gallery-actions"
                    style={{ justifyContent: "center", marginTop: "20px" }}
                  >
                    <button type="button">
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
                          ? "Xóa dịch vụ khỏi danh sách yêu thích"
                          : "Thêm dịch vụ vào danh sách yêu thích"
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
                {/* <div className="brand-label">HASAKI CLINIC</div> */}
                <h1 className="service-title">{service.servicename}</h1>
                <p className="product-subtitle">{service.subtitle || ""}</p>

                <div className="rating-row">
                  <b>
                    {service.star || 0} <span>★</span>
                  </b>
                  <a>{service.reviewCount || 0} đánh giá</a>
                  <i />
                  <a>{service.questionCount || 0} hỏi đáp</a>
                  <i />
                  <span style={{ fontSize: "12px", color: "#666" }}>
                    {Number(service.bookingcount || 2187).toLocaleString(
                      "vi-VN",
                    )}{" "}
                    người mua{" "}
                  </span>
                </div>

                <div className="price-row">
                  <strong
                    style={{
                      color: "#e85016",
                      fontSize: "24px",
                      fontWeight: "bold",
                    }}
                  >
                    {formatPrice(service.pricesale || service.price)}
                    <span style={{ fontSize: "14px", color: "#666" }}>
                      {" "}
                      (Đã bao gồm VAT)
                    </span>
                  </strong>
                </div>
                {service.pricesale && (
                  <div
                    style={{
                      fontSize: "14px",
                      color: "#333",
                      marginBottom: "15px",
                    }}
                  >
                    Giá gốc: <del>{formatPrice(service.price)}</del>
                  </div>
                )}
                <div>
                  ⏱ {service.sessions ? `${service.sessions}` : "1 Lần"}{" "}
                  {service.duration ? `| ${service.duration}` : ""}
                </div>
                {/*
                <div className="branch-selector">
                  <label style={{display: 'block', fontWeight: 'bold', marginBottom: '8px'}}>Chi nhánh áp dụng:</label>
                  <select className="service-booking-input" style={{paddingLeft: '10px'}}>
                    <option>Hệ thống toàn quốc</option>
                    <option>Hà Nội</option>
                    <option>TP. Hồ Chí Minh</option>
                  </select>
                </div> */}

                <div
                  className="buy-actions"
                  style={{ gridTemplateColumns: "1fr" }}
                >
                  <button className="book-cta-btn" onClick={handleOpenBooking}>
                    ĐẶT HẸN NGAY
                  </button>
                </div>
              </div>
            </div>

            <section
              className="description-card content-panel"
              id="section-mota"
            >
              <nav
                className="description-tabs"
                aria-label="Điều hướng nội dung dịch vụ"
              >
                {SERVICE_TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={activeTab === key ? "active" : ""}
                    onClick={() => scrollToSection(key)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              <div className="description-content">
                <div
                  className={`product-detail-collapsible ${
                    isDetailExpanded ? "is-expanded" : ""
                  }`}
                >
                  <div
                    className="product-rich-detail service-mota-content"
                    dangerouslySetInnerHTML={{
                      __html: (
                        service.description ||
                        service.subtitle ||
                        "Chưa có mô tả dịch vụ."
                      ).replace(/&nbsp;/g, " "),
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="product-detail-toggle"
                  onClick={() => setIsDetailExpanded((expanded) => !expanded)}
                  aria-expanded={isDetailExpanded}
                >
                  {isDetailExpanded ? "Thu gọn" : "Xem thêm"}
                  <span aria-hidden="true">
                    <img
                      width="18"
                      height="18"
                      src={
                        isDetailExpanded
                          ? "https://img.icons8.com/ios-glyphs/30/1677c8/circled-chevron-up.png"
                          : "https://img.icons8.com/ios-glyphs/30/1677c8/circled-chevron-down.png"
                      }
                      alt=""
                    />
                  </span>
                </button>
                <div className="notice-box">
                  <h3>
                    Liên hệ HOTLINE MIỄN PHÍ: 1800 6324 (Nhấn phím 2) để được tư
                    vấn và đặt hẹn nhanh nhất
                  </h3>
                  <h3>HOOGI CLINIC - AN TOÀN THẬT, HIỆU QUẢ THẬT</h3>
                  <ul>
                    <li>Khám da miễn phí với Bác sĩ da liễu</li>
                    <li>
                      Công nghệ chính hãng, được FDA Hoa Kỳ chứng nhận an toàn,
                      hiệu quả{" "}
                    </li>
                    <li>Quy trình điều trị chuẩn Y khoa </li>
                  </ul>
                  <h3 className="pt-3">
                    Làm sao để phân biệt hàng có trộn hay không?
                  </h3>
                  <ul>
                    <li>
                      Hàng trộn sẽ không thể{" "}
                      <strong>xuất hoá đơn GTGT (VAT) 100%</strong> được do có
                      hàng không nguồn gốc trong đó.
                    </li>
                    <li>
                      Tại HOOGI, 100% hàng bán ra sẽ được{" "}
                      <strong>xuất hoá đơn GTGT</strong> cho dù khách hàng có
                      lấy hay không. Nếu có nhu cầu lấy hoá đơn GTGT, quý khách
                      vui lòng cung cấp thông tin xuất hóa đơn trong vòng 30
                      phút sau khi nhận hàng và trước 22h30 cùng ngày. 30 phút
                      sau khi giao hàng thành công, hệ thống HOOGI sẽ tự động
                      xuất hết hoá đơn cho những hàng hoá mà khách hàng không
                      đăng kí lấy hoá đơn.
                    </li>
                    <li>
                      Do <strong>100%</strong> hàng hóa bán ra đều được xuất hết
                      hóa đơn GTGT trong ngày nên đảm bảo 100% hàng tại HOOGI là
                      hàng chính hãng có nguồn gốc rõ ràng.
                    </li>
                  </ul>
                </div>
                {/* <div className="notice-box" style={{ backgroundColor: "#eaf5ee", borderColor: "#287454" }}>
                  <h3 style={{ color: "#287454" }}>Cam kết từ HOOGI</h3>
                  <ul>
                    <li>Bảo hành hiệu quả lên đến 5 năm bằng văn bản.</li>
                    <li>100% bác sĩ/chuyên viên giàu kinh nghiệm thực hiện.</li>
                    <li>Công nghệ hiện đại đạt tiêu chuẩn FDA Hoa Kỳ.</li>
                  </ul>
                </div> */}
                {service.video_url && (
                  <div
                    className="video-container"
                    style={{ marginTop: "20px" }}
                  >
                    <iframe
                      width="100%"
                      height="400"
                      src={service.video_url}
                      title="Service Video"
                      frameBorder="0"
                      allowFullScreen
                    />
                  </div>
                )}
              </div>
            </section>

            <section
              className="description-card content-panel"
              id="section-thongso"
            >
              <h2 className="panel-title">Thông số dịch vụ</h2>
              <div className="description-content">
                <table className="specification-table">
                  <tbody>
                    <tr>
                      <th>Tên dịch vụ</th>
                      <td>{service.servicename}</td>
                    </tr>
                    <tr>
                      <th>Danh mục</th>
                      <td>{service.categoryname || "HOOGI Clinic & Spa"}</td>
                    </tr>
                    <tr>
                      <th>Số lần thực hiện</th>
                      <td>{service.sessions || "1 Lần"}</td>
                    </tr>
                    <tr>
                      <th>Thời lượng</th>
                      <td>{service.duration || "Theo tình trạng da"}</td>
                    </tr>
                    <tr>
                      <th>Giá dịch vụ</th>
                      <td>{formatPrice(service.pricesale || service.price)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <ReviewsSection
              reviews={service.reviews || []}
              serviceId={service.service_id}
              user={user}
              onOpenAuth={onOpenAuth}
            />

            <QuestionsSection
              questions={service.questions || []}
              serviceId={service.service_id}
              user={user}
              onOpenAuth={onOpenAuth}
            />
          </section>

          <aside className="product-sidebar">
            <div className="sidebar-card shipping-card">
              <h2>AN TOÀN THẬT - HIỆU QUẢ THẬT</h2>
              <div className="benefit">
                <span className="benefit-icon">
                  <img
                    class="shrink-0"
                    width="65"
                    height="65"
                    alt=""
                    src="https://media.hcdn.vn/hsk/icons/img_quality_12_100x100.png"
                    loading="eager"
                  ></img>
                </span>
                <p>
                  <b>Khám & tư vấn miễn phí với Bác sĩ</b>
                </p>
              </div>
              <div className="benefit">
                <span className="benefit-icon">
                  <img
                    class="shrink-0"
                    width="65"
                    height="65"
                    alt=""
                    src="https://media.hcdn.vn/hsk/icons/img_quality_11_100x100.png"
                    loading="eager"
                  ></img>
                </span>
                <p>
                  <b>Công nghệ hiện đại đạt chuẩn FDA Hoa Kỳ</b>
                </p>
              </div>
              <div className="benefit">
                <span className="benefit-icon">
                  <img
                    class="shrink-0"
                    width="65"
                    height="65"
                    alt=""
                    src="https://media.hcdn.vn/hsk/icons/img_quality_13_100x100.png"
                    loading="eager"
                  ></img>
                </span>
                <p>
                  <b>Hệ thống chi nhánh toàn quốc</b>
                </p>
              </div>
              {/* <button className="more-button">Xem thêm</button> */}
            </div>

            <div className="sidebar-card related-card">
              <h2>Dịch vụ xem cùng</h2>
              {relatedServices.map((item) => (
                <Link
                  to={`/user/clinic-services/${encodeURIComponent(item.alias || item.service_id)}`}
                  key={item.service_id}
                  className="related-item-vertical"
                >
                  <div className="related-image-container">
                    <img
                      src={imageUrl(item.imagemain)}
                      alt={item.servicename}
                    />
                    {/* <div className="related-badge-banner">
                      <b>BÁC SĨ DA LIỄU</b>
                      <span>
                        {item.badgetext || "Tư vấn chăm sóc da miễn phí"}
                      </span>
                    </div> */}
                  </div>
                  <div className="related-price">
                    {formatPrice(item.pricesale || item.price)}
                  </div>
                  <div className="related-name">{item.servicename}</div>
                  <div className="related-metrics-row">
                    <span className="related-star-badge">
                      ★ {item.star || "5.0"} ({item.reviewcount || 0})
                    </span>
                    <span className="related-sales">
                      🛒{" "}
                      {item.bookingcount
                        ? Number(item.bookingcount).toLocaleString("vi-VN")
                        : "234.5k"}{" "}
                      người mua
                    </span>
                  </div>
                  <div className="related-duration">
                    ⏱ {item.sessions || "1 Lần"} | {item.duration || "54 phút"}
                  </div>
                </Link>
              ))}
              <button className="more-button">Xem thêm</button>
            </div>
          </aside>
        </div>

        <SuggestedServiceProducts
          products={suggestedProducts}
          formatPrice={formatPrice}
        />
      </div>
      {showBookingModal && (
        <div
          className="booking-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowBookingModal(false);
            }
          }}
        >
          <section
            className="booking-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
          >
            <header className="booking-modal-header">
              <div>
                <span className="booking-modal-eyebrow">
                  HOOGI CLINIC &amp; SPA
                </span>
                <h2 id="booking-modal-title">
                  {bookingSuccess ? "Đặt lịch thành công" : "Đặt lịch hẹn"}
                </h2>
                <p>{service.servicename}</p>
              </div>
              <button
                type="button"
                className="booking-modal-close"
                onClick={() => setShowBookingModal(false)}
                aria-label="Đóng cửa sổ đặt lịch"
              >
                ×
              </button>
            </header>

            {bookingSuccess ? (
              <div className="booking-modal-success" role="status">
                <span className="booking-success-icon" aria-hidden="true">
                  ✓
                </span>
                <h3>Cảm ơn bạn đã tin tưởng HOOGI</h3>
                <p>
                  Thông tin đặt lịch đã được ghi nhận. Chúng tôi sẽ liên hệ với
                  bạn để xác nhận lịch hẹn.
                </p>
                <button
                  type="button"
                  className="booking-submit-button"
                  onClick={() => {
                    setShowBookingModal(false);
                    setBookingSuccess(false);
                  }}
                >
                  Hoàn tất
                </button>
              </div>
            ) : (
              <form
                className="booking-modal-form"
                onSubmit={handleBookingSubmit}
              >
                <div className="booking-modal-intro">
                  <p className="booking-modal-description">
                    Điền thông tin bên dưới, đội ngũ HOOGI sẽ liên hệ xác nhận
                    lịch hẹn với bạn.
                  </p>
                  {user && (
                    <button
                      type="button"
                      className="booking-use-default-button"
                      onClick={handleUseDefaultBookingInfo}
                    >
                      Sử dụng thông tin mặc định
                    </button>
                  )}
                </div>

                {bookingMessage && (
                  <div className="booking-form-error" role="alert">
                    {bookingMessage}
                  </div>
                )}

                <div className="booking-form-grid">
                  <label className="booking-form-field">
                    <span>
                      Họ và tên <b>*</b>
                    </span>
                    <input
                      type="text"
                      autoComplete="name"
                      value={bookingForm.customer_name}
                      onChange={(event) =>
                        setBookingForm({
                          ...bookingForm,
                          customer_name: event.target.value,
                        })
                      }
                      placeholder="Nhập họ và tên"
                      required
                    />
                  </label>

                  <label className="booking-form-field">
                    <span>
                      Số điện thoại <b>*</b>
                    </span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={bookingForm.customer_phone}
                      onChange={(event) =>
                        setBookingForm({
                          ...bookingForm,
                          customer_phone: event.target.value,
                        })
                      }
                      placeholder="Nhập số điện thoại"
                      required
                    />
                  </label>

                  <label className="booking-form-field booking-form-field-full">
                    <span>Email</span>
                    <input
                      type="email"
                      autoComplete="email"
                      value={bookingForm.customer_email}
                      onChange={(event) =>
                        setBookingForm({
                          ...bookingForm,
                          customer_email: event.target.value,
                        })
                      }
                      placeholder="example@email.com"
                    />
                  </label>

                  <label className="booking-form-field">
                    <span>
                      Ngày hẹn <b>*</b>
                    </span>
                    <div className="booking-date-input-wrap">
                      <input
                        ref={bookingDateInputRef}
                        className="booking-date-input"
                        type="date"
                        lang="en-GB"
                        min={getLocalIsoDate()}
                        value={bookingForm.appointment_date}
                        onChange={(event) => {
                          setBookingForm({
                            ...bookingForm,
                            appointment_date: event.target.value,
                            appointment_time: "",
                          });
                          setUnavailableTimeSlots([]);
                          setAvailabilityError("");
                          setAvailabilityLoading(Boolean(event.target.value));
                        }}
                        required
                      />
                      <button
                        type="button"
                        className="booking-date-picker-button"
                        onClick={openBookingCalendar}
                        aria-label="Mở lịch chọn ngày"
                        title="Chọn ngày trên lịch"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="19"
                          height="19"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect x="3" y="5" width="18" height="16" rx="2" />
                          <path d="M16 3v4M8 3v4M3 10h18" />
                        </svg>
                      </button>
                    </div>
                    <small className="booking-date-format" aria-live="polite">
                      {bookingForm.appointment_date
                        ? `Ngày đã chọn: ${formatBookingDate(bookingForm.appointment_date)}`
                        : "Chọn ngày trên lịch (dd/mm/yy)"}
                    </small>
                  </label>

                  <div className="booking-form-field">
                    <span>
                      Giờ hẹn <b>*</b>
                    </span>
                    {bookingForm.appointment_date && (
                      <div
                        className={`booking-availability-message ${
                          availabilityError ? "has-error" : ""
                        }`}
                        role={availabilityError ? "alert" : "status"}
                      >
                        {availabilityLoading
                          ? "Đang kiểm tra khung giờ..."
                          : availabilityError
                            ? `Không thể tải khung giờ: ${availabilityError}`
                            : BOOKING_TIME_SLOTS.every((time) =>
                                unavailableTimeSlots.includes(time),
                              )
                              ? "Tất cả khung giờ trong ngày đã kín."
                              : "Khung giờ đã kín được đánh dấu bên dưới."}
                      </div>
                    )}
                    <div className="booking-time-slots" role="radiogroup" aria-label="Chọn khung giờ hẹn">
                      {BOOKING_TIME_SLOTS.map((time) => {
                        const isUnavailable =
                          unavailableTimeSlots.includes(time);
                        const isDisabled =
                          !bookingForm.appointment_date ||
                          availabilityLoading ||
                          Boolean(availabilityError) ||
                          isUnavailable;

                        return (
                        <label
                          className={`booking-time-slot ${
                            isUnavailable ? "is-unavailable" : ""
                          } ${isDisabled ? "is-disabled" : ""}`}
                          key={time}
                          title={isUnavailable ? "Khung giờ đã kín" : time}
                        >
                          <input
                            type="radio"
                            name="appointment_time"
                            value={time}
                            checked={bookingForm.appointment_time === time}
                            disabled={isDisabled}
                            onChange={(event) =>
                              setBookingForm({
                                ...bookingForm,
                                appointment_time: event.target.value,
                              })
                            }
                            required
                          />
                          <span>
                            {time}
                            {isUnavailable && <small>Đã kín</small>}
                          </span>
                        </label>
                        );
                      })}
                    </div>
                  </div>

                  <label className="booking-form-field booking-form-field-full">
                    <span>
                      Ghi chú <small>(không bắt buộc)</small>
                    </span>
                    <textarea
                      value={bookingForm.note}
                      onChange={(event) =>
                        setBookingForm({
                          ...bookingForm,
                          note: event.target.value,
                        })
                      }
                      placeholder="Nhu cầu hoặc lưu ý của bạn"
                      rows={3}
                    />
                  </label>
                </div>

                <div className="booking-modal-actions">
                  <button
                    type="button"
                    className="booking-cancel-button"
                    onClick={() => setShowBookingModal(false)}
                    disabled={bookingSubmitting}
                  >
                    Để sau
                  </button>
                  <button
                    type="submit"
                    className="booking-submit-button"
                    disabled={
                      bookingSubmitting ||
                      availabilityLoading ||
                      Boolean(availabilityError) ||
                      !bookingForm.appointment_time ||
                      unavailableTimeSlots.includes(
                        bookingForm.appointment_time,
                      )
                    }
                  >
                    {bookingSubmitting ? "Đang gửi..." : "Xác nhận đặt lịch"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default ServiceDetail;

function SuggestedServiceProducts({ products, formatPrice }) {
  const [activePage, setActivePage] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const pauseAutoSlide = useRef(false);

  const itemsPerPage = viewportWidth <= 720 ? 2 : viewportWidth <= 1050 ? 3 : 6;
  const pages = Array.from(
    { length: Math.ceil(products.length / itemsPerPage) },
    (_, page) => products.slice(page * itemsPerPage, (page + 1) * itemsPerPage),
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

  if (!products.length) return null;

  return (
    <div
      className="suggested-section"
      style={{ marginTop: "40px" }}
      onMouseEnter={() => {
        pauseAutoSlide.current = true;
      }}
      onMouseLeave={() => {
        pauseAutoSlide.current = false;
      }}
    >
      <div className="section-heading">
        <h2>Có thể bạn thích</h2>
      </div>
      <div className="suggested-carousel">
        {pages.length > 1 && (
          <button
            type="button"
            className="suggested-carousel-btn suggested-carousel-btn--left"
            onClick={() =>
              setActivePage((page) => (page - 1 + pages.length) % pages.length)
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
                {pageItems.map((item) => (
                  <Link
                    to={`/products/${encodeURIComponent(item.alias)}`}
                    key={item.product_id}
                  >
                    <div key={item.product_id} className="suggested-item">
                      <div className="suggested-image">
                        <img src={imageUrl(item.imagemain)} alt={item.name} />
                        {item.discountPercent > 0 && (
                          <span>-{item.discountPercent}%</span>
                        )}
                      </div>
                      <div className="suggested-prices">
                        <strong>
                          {formatPrice(item.pricesale || item.price)}
                        </strong>
                      </div>
                      <p>{item.name}</p>
                      <button type="button" className="service-book-button">
                        THÊM VÀO GIỎ
                      </button>
                    </div>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
        {pages.length > 1 && (
          <button
            type="button"
            className="suggested-carousel-btn suggested-carousel-btn--right"
            onClick={() => setActivePage((page) => (page + 1) % pages.length)}
            aria-label="Sản phẩm tiếp theo"
          >
            ›
          </button>
        )}
      </div>
    </div>
  );
}

function ReviewsSection({
  reviews,
  serviceId,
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
  const REVIEWS_PER_PAGE = 5;
  const averageStar = useMemo(
    () =>
      !reviews || reviews.length === 0
        ? "0"
        : (
            reviews.reduce((sum, r) => sum + Number(r.star || 0), 0) /
            reviews.length
          ).toFixed(1),
    [reviews],
  );
  const filteredReviews = useMemo(() => {
    if (filter === "Tất cả") return reviews;
    const starMatch = filter.match(/(\d+)/);
    return starMatch
      ? reviews.filter((r) => Number(r.star) === parseInt(starMatch[1], 10))
      : reviews;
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
      formData.append("service_id", serviceId);
      formData.append("star", rating);
      formData.append("reviewcontent", comment);
      if (images[0]) formData.append("image", images[0].file);
      await axios.post(`${API_URL}/api/product-review`, formData, {
        headers: {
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
      alert(
        err?.response?.data?.message ||
          "Có lỗi xảy ra khi gửi đánh giá. Vui lòng thử lại.",
      );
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
            if (onWriteReview) onWriteReview();
            setShowReviewForm(!showReviewForm);
          }}
        >
          Viết đánh giá
        </button>
      </div>
      {showReviewForm && (
        <form className="review-form-container" onSubmit={handleSubmitReview}>
          <div className="review-form-group">
            <label className="review-form-label">Đánh giá dịch vụ này *</label>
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
                onClick={() => {
                  setCurrentPage(1);
                  setFilter(item);
                }}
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
            style={{
              padding: "20px",
              textAlign: "center",
              color: "rgb(102, 102, 102)",
            }}
          >
            Hiện chưa có đánh giá nào phù hợp.
          </p>
        ) : (
          paginatedReviews.map((review) => {
            const reviewerName =
              review.reviewername || review.account_fullname || "Khách hàng";
            return (
              <article
                className="review-item"
                key={review.productreview_id || review.id}
              >
                <div className="review-author">
                  <span className="avatar">{getInitials(reviewerName)}</span>
                  <div>
                    <b>{reviewerName}</b>
                    <small>
                      {review.createddate
                        ? new Date(review.createddate).toLocaleDateString(
                            "vi-VN",
                          )
                        : ""}{" "}
                      {review.isverifiedpurchase && (
                        <em>✓ Đã sử dụng dịch vụ</em>
                      )}
                    </small>
                  </div>
                </div>
                <div className="review-stars">
                  {"★".repeat(review.star || 0)}
                </div>
                <p>{review.reviewcontent}</p>
                {review.images && (
                  <img src={imageUrl(review.images)} alt="Review" />
                )}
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
            );
          })
        )}
      </div>
      {totalPages > 1 && (
        <div className="pagination">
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
        </div>
      )}
    </section>
  );
}

function QuestionsSection({ questions, serviceId, user, onOpenAuth }) {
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
          service_id: serviceId,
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
        err?.response?.data?.message || "Có lỗi xảy ra khi gửi câu hỏi.",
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
          placeholder="Nhập câu hỏi của bạn về dịch vụ..."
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
      {paginatedQuestions.map((item, index) => (
        <article className="question-item" key={item.qa_id || item.id || index}>
          <div className="qa-item-header">
            <div className="qa-avatar">
              {getInitials(
                item.account_fullname || item.account_username || "Khách hàng",
              )}
            </div>
            <div className="question-body">
              <div className="qa-user-name">
                {item.account_fullname || item.account_username || "Khách hàng"}
              </div>
              <div className="qa-question-content">{item.question}</div>
              <div className="qa-meta">
                <span>
                  {item.createdat
                    ? new Date(item.createdat).toLocaleString("vi-VN")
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
                <span>
                  {item.answeredat
                    ? new Date(item.answeredat).toLocaleString("vi-VN")
                    : ""}
                </span>
              </div>
            </div>
          )}
        </article>
      ))}
      {totalPages > 1 && (
        <div className="pagination">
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
