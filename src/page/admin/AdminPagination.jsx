import { PAGE_SIZE_OPTIONS } from "./useAdminPagination";

export function PageSizeSelector({ pageSize, onChange }) {
  return (
    <label className="admin-page-size">
      <span>Hiển thị:</span>
      <select
        className="form-select form-select-sm"
        value={pageSize}
        onChange={onChange}
        aria-label="Số dòng hiển thị trên mỗi trang"
      >
        {PAGE_SIZE_OPTIONS.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
      {/* <span>dòng/trang</span> */}
    </label>
  );
}

export function PaginationFooter({
  currentPage,
  onPageChange,
  pageSize,
  total,
  itemLabel = "mục",
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, total);
  const pages =
    totalPages <= 7
      ? Array.from({ length: totalPages }, (_, index) => index + 1)
      : [
          1,
          ...(currentPage > 3 ? ["start-ellipsis"] : []),
          ...Array.from(
            {
              length:
                Math.min(totalPages - 1, currentPage + 1) -
                Math.max(2, currentPage - 1) +
                1,
            },
            (_, index) => Math.max(2, currentPage - 1) + index,
          ),
          ...(currentPage < totalPages - 2 ? ["end-ellipsis"] : []),
          totalPages,
        ];

  return (
    <div className="admin-pagination">
      <span className="admin-pagination-summary">
        Hiển thị {start} - {end} trong tổng số {total.toLocaleString("vi-VN")}{" "}
        {itemLabel}
      </span>
      <nav aria-label="Phân trang danh sách">
        <ul className="admin-pagination-pages">
          <li>
            <button
              type="button"
              className="admin-pagination-button"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Trang trước"
            >
              ‹ <span>Trước</span>
            </button>
          </li>
          {pages.map((page) =>
            typeof page === "string" ? (
              <li
                key={page}
                className="admin-pagination-ellipsis"
                aria-hidden="true"
              >
                …
              </li>
            ) : (
              <li key={page}>
                <button
                  type="button"
                  className={`admin-pagination-button${currentPage === page ? " is-active" : ""}`}
                  onClick={() => onPageChange(page)}
                  aria-label={`Trang ${page}`}
                  aria-current={currentPage === page ? "page" : undefined}
                >
                  {page}
                </button>
              </li>
            ),
          )}
          <li>
            <button
              type="button"
              className="admin-pagination-button"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage >= totalPages}
              aria-label="Trang tiếp theo"
            >
              <span>Tiếp</span> ›
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
