import { useEffect, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { Link, useParams } from "react-router-dom";
import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";
import { useCart } from "../../context/CartContext";
import { getUserAuthHeaders } from "../../utils/auth";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const getImageUrl = (image, folder = "blog") => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  if (image.startsWith("/")) return `${API_URL}${image}`;
  const normalizedPath = image.replace(/^\/+/, "");
  return normalizedPath.startsWith("media/")
    ? `${API_URL}/${normalizedPath}`
    : `${API_URL}/media/${folder}/${normalizedPath}`;
};

function useRecommendationList(endpoint, limit) {
  const [state, setState] = useState({
    items: [],
    loading: true,
    error: "",
  });

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await fetch(`${API_URL}${endpoint}`);
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(payload?.message || "Không thể tải gợi ý.");
        }
        if (payload?.success !== true || !Array.isArray(payload.data)) {
          throw new Error("Dữ liệu gợi ý không hợp lệ.");
        }
        if (active) {
          setState({
            items: payload.data.slice(0, limit),
            loading: false,
            error: "",
          });
        }
      } catch (loadError) {
        if (active) {
          setState({ items: [], loading: false, error: loadError.message });
        }
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [endpoint, limit]);

  return state;
}

function RecommendationStatus({ state, emptyMessage }) {
  if (state.loading) {
    return <p className="user-blog-sidebar-empty">Đang tải gợi ý...</p>;
  }
  if (state.error) {
    return (
      <p className="user-blog-sidebar-error" role="status">
        {state.error}
      </p>
    );
  }
  if (!state.items.length) {
    return <p className="user-blog-sidebar-empty">{emptyMessage}</p>;
  }
  return null;
}

function BlogRecommendationSidebar() {
  const products = useRecommendationList(
    "/api/products/bestsellers?limit=4",
    4,
  );
  const services = useRecommendationList("/api/services/suggested", 3);

  return (
    <aside className="user-blog-sidebar" aria-label="Gợi ý dành cho bạn">
      <section className="user-blog-sidebar-section">
        <div className="user-blog-sidebar-heading">
          <span className="user-blog-eyebrow">CHỌN LỌC CHO BẠN</span>
          <h2>Sản phẩm gợi ý</h2>
        </div>
        <RecommendationStatus
          state={products}
          emptyMessage="Hiện chưa có sản phẩm gợi ý."
        />
        {products.items.length > 0 && (
          <div className="user-blog-suggestion-list">
            {products.items.map((product) => {
              const productId =
                product.alias ??
                product.Alias ??
                product.product_id ??
                product.Product_ID;
              const name = product.name ?? product.Name ?? "Sản phẩm";
              const price = Number(
                product.pricesale ??
                  product.PriceSale ??
                  product.price ??
                  product.Price ??
                  0,
              );
              const originalPrice = Number(
                product.price ?? product.Price ?? price,
              );

              return (
                <Link
                  className="user-blog-suggestion-item"
                  key={product.product_id ?? product.Product_ID ?? productId}
                  to={`/products/${encodeURIComponent(productId)}`}
                >
                  <img
                    src={getImageUrl(
                      product.imagemain ??
                        product.ImageMain ??
                        product.image ??
                        "",
                      "products",
                    )}
                    alt=""
                    loading="lazy"
                  />
                  <span className="user-blog-suggestion-item__body">
                    <span className="user-blog-suggestion-item__name">
                      {name}
                    </span>
                    <span className="user-blog-suggestion-item__prices">
                      <strong>{price.toLocaleString("vi-VN")} đ</strong>
                      {originalPrice > price && (
                        <del>{originalPrice.toLocaleString("vi-VN")} đ</del>
                      )}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="user-blog-sidebar-section">
        <div className="user-blog-sidebar-heading">
          <span className="user-blog-eyebrow">CHĂM SÓC CHUYÊN SÂU</span>
          <h2>Dịch vụ gợi ý</h2>
        </div>
        <RecommendationStatus
          state={services}
          emptyMessage="Hiện chưa có dịch vụ gợi ý."
        />
        {services.items.length > 0 && (
          <div className="user-blog-suggestion-list">
            {services.items.map((service) => (
              <Link
                className="user-blog-suggestion-item"
                key={service.id}
                to={`/user/clinic-services/${encodeURIComponent(service.id)}`}
              >
                <img
                  src={getImageUrl(service.img, "services")}
                  alt=""
                  loading="lazy"
                />
                <span className="user-blog-suggestion-item__body">
                  <span className="user-blog-suggestion-item__name">
                    {service.title || "Dịch vụ chăm sóc"}
                  </span>
                  <span className="user-blog-suggestion-item__prices">
                    <strong>{service.price || "Liên hệ"}</strong>
                  </span>
                  <small className="user-blog-suggestion-item__note">
                    {service.time || `★ ${service.rating || "5.0"}`}
                  </small>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <RecentlyViewedProducts variant="sidebar" />
    </aside>
  );
}

function BlogComments({ slug }) {
  const { user } = useCart();
  const isLoggedIn = Boolean(user?.account_id);
  const [comments, setComments] = useState({
    items: [],
    loading: true,
    error: "",
  });
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    detail: "",
  });
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    let active = true;

    const loadComments = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/blogs/${encodeURIComponent(slug)}/comments`,
        );
        const payload = await response.json().catch(() => null);
        if (
          !response.ok ||
          payload?.success !== true ||
          !Array.isArray(payload.data)
        ) {
          throw new Error(payload?.message || "Không thể tải bình luận.");
        }
        if (active) {
          setComments({ items: payload.data, loading: false, error: "" });
        }
      } catch (loadError) {
        if (active) {
          setComments({
            items: [],
            loading: false,
            error: loadError.message || "Không thể tải bình luận.",
          });
        }
      }
    };

    loadComments();
    return () => {
      active = false;
    };
  }, [slug]);

  const updateField = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setFeedback("");
    setSubmitError("");

    try {
      const response = await fetch(
        `${API_URL}/api/blogs/${encodeURIComponent(slug)}/comments`,
        {
          method: "POST",
          headers: getUserAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            ...form,
            ...(isLoggedIn
              ? {
                  name: user.fullname || user.username || "",
                  email: user.email || "",
                  phone: user.phone || "",
                }
              : {}),
          }),
        },
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success !== true) {
        throw new Error(payload?.message || "Không thể gửi bình luận.");
      }
      setForm({ name: "", email: "", phone: "", detail: "" });
      setFeedback(
        payload.message || "Bình luận đã được gửi và đang chờ duyệt.",
      );
      setShowForm(false);
    } catch (submitFailure) {
      setSubmitError(submitFailure.message || "Không thể gửi bình luận.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      className="user-blog-comments"
      aria-labelledby="user-blog-comments-title"
    >
      <div className="user-blog-comments__heading">
        <div>
          <span className="user-blog-eyebrow">CHIA SẺ CÙNG CHÚNG TÔI</span>
          <h2 id="user-blog-comments-title">
            Bình luận bài viết <small>({comments.items.length})</small>
          </h2>
        </div>
        <button
          className="user-blog-comments__toggle"
          type="button"
          onClick={() => {
            setShowForm((visible) => !visible);
            setFeedback("");
            setSubmitError("");
          }}
        >
          {showForm ? "Đóng biểu mẫu" : "Viết bình luận"}
        </button>
      </div>

      {feedback && (
        <p className="user-blog-comments__feedback" role="status">
          {feedback}
        </p>
      )}
      {submitError && (
        <p className="user-blog-comments__error" role="alert">
          {submitError}
        </p>
      )}

      {showForm && (
        <form className="user-blog-comments__form" onSubmit={handleSubmit}>
          {isLoggedIn ? (
            <p className="user-blog-comments__identity">
              Bình luận với tư cách{" "}
              <strong>{user.fullname || user.username || "thành viên"}</strong>
            </p>
          ) : (
            <div className="user-blog-comments__fields">
              <label>
                Họ và tên <span>*</span>
                <input
                  autoComplete="name"
                  name="name"
                  onChange={updateField}
                  required
                  value={form.name}
                />
              </label>
              <label>
                Email
                <input
                  autoComplete="email"
                  name="email"
                  onChange={updateField}
                  type="email"
                  value={form.email}
                />
              </label>
              <label>
                Số điện thoại
                <input
                  autoComplete="tel"
                  name="phone"
                  onChange={updateField}
                  type="tel"
                  value={form.phone}
                />
              </label>
            </div>
          )}
          <label className="user-blog-comments__message">
            Nội dung bình luận <span>*</span>
            <textarea
              maxLength={2500}
              name="detail"
              onChange={updateField}
              required
              rows={5}
              value={form.detail}
            />
            <small>{form.detail.length}/2500 ký tự</small>
          </label>
          <div className="user-blog-comments__actions">
            <button type="button" onClick={() => setShowForm(false)}>
              Bỏ qua
            </button>
            <button disabled={submitting} type="submit">
              {submitting ? "Đang gửi..." : "Gửi bình luận"}
            </button>
          </div>
        </form>
      )}

      <div className="user-blog-comments__list" aria-live="polite">
        {comments.loading ? (
          <p className="user-blog-comments__empty" role="status">
            Đang tải bình luận...
          </p>
        ) : comments.error ? (
          <p className="user-blog-comments__error" role="alert">
            {comments.error}
          </p>
        ) : comments.items.length === 0 ? (
          <p className="user-blog-comments__empty">
            Chưa có bình luận nào. Hãy chia sẻ cảm nhận đầu tiên của bạn.
          </p>
        ) : (
          comments.items.map((comment) => (
            <article className="user-blog-comment" key={comment.comment_id}>
              <span className="user-blog-comment__avatar" aria-hidden="true">
                {(comment.name || "?").trim().slice(0, 1).toUpperCase()}
              </span>
              <div className="user-blog-comment__body">
                <div className="user-blog-comment__meta">
                  <strong>{comment.name || "Khách"}</strong>
                  <time dateTime={comment.createddate}>
                    {comment.createddate
                      ? new Date(comment.createddate).toLocaleString("vi-VN")
                      : ""}
                  </time>
                </div>
                <p>{comment.detail}</p>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

export default function BlogDetailPage() {
  const { slug } = useParams();
  const [result, setResult] = useState({
    slug: null,
    blog: null,
    error: "",
  });

  useEffect(() => {
    let active = true;

    const loadBlog = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/blogs/${encodeURIComponent(slug)}`,
        );
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(payload?.message || "Không thể tải bài viết.");
        }
        if (payload?.success !== true || !payload.data) {
          throw new Error("Dữ liệu bài viết không hợp lệ.");
        }
        if (active) setResult({ slug, blog: payload.data, error: "" });
      } catch (loadError) {
        if (active) setResult({ slug, blog: null, error: loadError.message });
      }
    };

    loadBlog();
    return () => {
      active = false;
    };
  }, [slug]);

  const blog = result.slug === slug ? result.blog : null;
  const error = result.slug === slug ? result.error : "";
  const loading = result.slug !== slug;
  const detail = blog?.detail ?? blog?.Detail ?? "";
  const safeDetail = useMemo(() => DOMPurify.sanitize(detail), [detail]);
  const title = blog?.title ?? blog?.Title ?? "";
  const image = blog?.image ?? blog?.Image;
  const description = blog?.description ?? blog?.Description;

  return (
    <main className="user-blog-detail-page">
      <div className="user-blog-detail-shell">
        <nav className="user-blog-breadcrumb" aria-label="Điều hướng">
          <Link to="/">Trang chủ</Link>
          <span aria-hidden="true">{">"}</span>
          <Link to="/user/blog">Bài viết</Link>
          {title && (
            <>
              <span aria-hidden="true">{">"}</span>
              <span aria-current="page">{title}</span>
            </>
          )}
        </nav>

        {loading ? (
          <div className="user-blog-message" role="status">
            Đang tải nội dung bài viết...
          </div>
        ) : error ? (
          <section className="user-blog-empty" role="alert">
            <span aria-hidden="true">✦</span>
            <h1>Không thể mở bài viết</h1>
            <p>{error}</p>
            <Link className="user-blog-detail-back" to="/user/blog">
              Quay lại danh sách bài viết
            </Link>
          </section>
        ) : (
          <div className="user-blog-detail-layout">
            <article className="user-blog-detail">
              {/* <Link className="user-blog-detail-back" to="/user/blog">
                  <span aria-hidden="true">←</span> Tất cả bài viết
                </Link> */}

              <header className="user-blog-detail-header">
                <span className="user-blog-eyebrow">HOOGI BEAUTY JOURNAL</span>
                <h1>{title}</h1>
                {description && <p>{description}</p>}
              </header>

              {image && (
                <div className="user-blog-detail-cover">
                  <img
                    src={getImageUrl(image)}
                    alt={title}
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                </div>
              )}

              {safeDetail ? (
                <div
                  className="user-blog-article-content"
                  dangerouslySetInnerHTML={{ __html: safeDetail }}
                />
              ) : (
                <p className="user-blog-detail-empty">
                  Bài viết chưa có nội dung chi tiết.
                </p>
              )}

              <footer className="user-blog-detail-footer">
                <span>Chúc bạn có trải nghiệm chăm sóc da thật vui.</span>
                <Link to="/user/blog">
                  Khám phá thêm bài viết <span aria-hidden="true">→</span>
                </Link>
              </footer>

              <BlogComments key={blog.blog_id ?? slug} slug={slug} />
            </article>

            <BlogRecommendationSidebar />
          </div>
        )}
      </div>
    </main>
  );
}
