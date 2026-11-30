import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");
const PAGE_SIZE = 9;

const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  return image.startsWith("/")
    ? `${API_URL}${image}`
    : `${API_URL}/media/blog/${image}`;
};

const normalizeText = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

function BlogImage({ image, title, featured = false }) {
  return (
    <div
      className={`user-blog-image${featured ? " user-blog-image--featured" : ""}`}
    >
      <span aria-hidden="true">Góc chia sẻ</span>
      {image && (
        <img
          src={getImageUrl(image)}
          alt={title}
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}

function BlogCard({ blog }) {
  const blogId = blog.blog_id ?? blog.Blog_ID;
  const title = blog.title ?? blog.Title ?? "Bài viết";
  const image = blog.image ?? blog.Image;
  const description = blog.description ?? blog.Description;
  const slug = blog.alias ?? blog.Alias ?? blogId;

  return (
    <article className="user-blog-card">
      <Link
        className="user-blog-card__link"
        to={`/user/blog/${encodeURIComponent(slug)}`}
      >
        <BlogImage image={image} title={title} />
        <div className="user-blog-card__body">
          <span className="user-blog-card__category">Kiến thức làm đẹp</span>
          <h3>{title}</h3>
          <p>
            {description || "Khám phá thêm những chia sẻ hữu ích từ chúng tôi."}
          </p>
          <span className="user-blog-card__read-more">
            Đọc bài viết <span aria-hidden="true">→</span>
          </span>
        </div>
      </Link>
    </article>
  );
}

export default function BlogPage() {
  const [blogs, setBlogs] = useState([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadBlogs = async () => {
      try {
        const response = await fetch(`${API_URL}/api/blogs`);
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            result?.message || "Không thể tải danh sách bài viết.",
          );
        }
        if (result?.success !== true || !Array.isArray(result.data)) {
          throw new Error("Dữ liệu danh sách bài viết không hợp lệ.");
        }
        if (active) {
          setBlogs(result.data);
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadBlogs();
    return () => {
      active = false;
    };
  }, []);

  const filteredBlogs = useMemo(() => {
    const query = normalizeText(search.trim());
    if (!query) return blogs;
    return blogs.filter((blog) =>
      normalizeText(
        `${blog.title ?? blog.Title ?? ""} ${blog.description ?? blog.Description ?? ""}`,
      ).includes(query),
    );
  }, [blogs, search]);

  const totalPages = Math.ceil(filteredBlogs.length / PAGE_SIZE);
  const pageBlogs = filteredBlogs.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const featuredBlog = currentPage === 1 ? pageBlogs[0] : null;
  const gridBlogs = featuredBlog ? pageBlogs.slice(1) : pageBlogs;

  return (
    <main className="user-blog-page">
      <div className="user-blog-shell">
        <nav className="user-blog-breadcrumb" aria-label="Điều hướng">
          <Link to="/">Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <span>Bài viết</span>
        </nav>

        <header className="user-blog-hero">
          <div className="user-blog-hero__copy">
            <span className="user-blog-eyebrow">GÓC CHIA SẺ</span>
            <h1>Kiến thức làm đẹp, chia sẻ cùng bạn</h1>
            <p>
              Những câu chuyện, bí quyết chăm sóc da và thông tin hữu ích được
              chọn lọc dành riêng cho bạn.
            </p>
          </div>
          <div className="user-blog-hero__mark" aria-hidden="true">
            <span>BEAUTY</span>
            <strong>journal</strong>
          </div>
        </header>

        <section
          className="user-blog-content"
          aria-labelledby="user-blog-heading"
        >
          <div className="user-blog-toolbar">
            <div>
              <span className="user-blog-eyebrow">KHÁM PHÁ</span>
              <h2 id="user-blog-heading">Bài viết mới nhất</h2>
              <p>
                {loading
                  ? "Đang cập nhật bài viết..."
                  : `${filteredBlogs.length} bài viết dành cho bạn`}
              </p>
            </div>
            <label className="user-blog-search">
              <span className="user-blog-search__icon" aria-hidden="true">
                ⌕
              </span>
              <span className="user-blog-visually-hidden">Tìm bài viết</span>
              <input
                type="search"
                value={search}
                placeholder="Tìm theo tiêu đề hoặc nội dung..."
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
              />
            </label>
          </div>

          {error && (
            <div
              className="user-blog-message user-blog-message--error"
              role="alert"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="user-blog-message" role="status">
              Đang tải danh sách bài viết...
            </div>
          ) : filteredBlogs.length === 0 ? (
            <div className="user-blog-empty">
              <span aria-hidden="true">✦</span>
              <h3>{search ? "Không tìm thấy bài viết" : "Chưa có bài viết"}</h3>
              <p>
                {search
                  ? "Thử một từ khóa khác để tìm nội dung bạn quan tâm."
                  : "Các bài viết mới sẽ được cập nhật tại đây."}
              </p>
            </div>
          ) : (
            <>
              {featuredBlog && (
                <article className="user-blog-feature">
                  <Link
                    className="user-blog-feature__link"
                    to={`/user/blog/${encodeURIComponent(
                      featuredBlog.alias ??
                        featuredBlog.Alias ??
                        featuredBlog.blog_id ??
                        featuredBlog.Blog_ID,
                    )}`}
                  >
                    <BlogImage
                      image={featuredBlog.image ?? featuredBlog.Image}
                      title={
                        featuredBlog.title ?? featuredBlog.Title ?? "Bài viết"
                      }
                      featured
                    />
                    <div className="user-blog-feature__body">
                      <span className="user-blog-card__category">
                        BÀI VIẾT NỔI BẬT
                      </span>
                      <h2>{featuredBlog.title ?? featuredBlog.Title}</h2>
                      <p>
                        {featuredBlog.description ??
                          featuredBlog.Description ??
                          "Khám phá những chia sẻ mới nhất từ chúng tôi."}
                      </p>
                      <span className="user-blog-card__read-more">
                        Đọc bài viết <span aria-hidden="true">→</span>
                      </span>
                    </div>
                  </Link>
                </article>
              )}

              {gridBlogs.length > 0 && (
                <div className="user-blog-grid">
                  {gridBlogs.map((blog, index) => (
                    <BlogCard
                      key={blog.blog_id ?? blog.Blog_ID ?? index}
                      blog={blog}
                    />
                  ))}
                </div>
              )}

              {totalPages > 1 && (
                <nav
                  className="user-blog-pagination"
                  aria-label="Phân trang bài viết"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((page) => Math.max(page - 1, 1))
                    }
                    disabled={currentPage === 1}
                  >
                    Trước
                  </button>
                  {Array.from(
                    { length: totalPages },
                    (_, index) => index + 1,
                  ).map((page) => (
                    <button
                      type="button"
                      key={page}
                      className={currentPage === page ? "is-active" : ""}
                      aria-current={currentPage === page ? "page" : undefined}
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((page) => Math.min(page + 1, totalPages))
                    }
                    disabled={currentPage === totalPages}
                  >
                    Tiếp
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
