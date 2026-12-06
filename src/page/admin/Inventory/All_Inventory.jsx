import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const tabs = [
  { value: "ALL", label: "Tất cả" },
  { value: "IMPORT", label: "Phiếu nhập" },
  { value: "EXPORT", label: "Phiếu xuất" },
];
const statusLabels = {
  COMPLETED: { label: "Hoàn tất", className: "bg-label-success" },
  PENDING: { label: "Chờ xử lý", className: "bg-label-warning" },
  CANCELLED: { label: "Đã hủy", className: "bg-label-secondary" },
};
const reasonLabels = {
  DAMAGED: "Hàng hư hỏng",
  PURCHASE: "Nhập mua hàng",
  SALE: "Xuất bán hàng",
};

const getReasonLabel = (reason) => {
  if (!reason) return "—";
  return reasonLabels[String(reason).trim().toUpperCase()] || reason;
};
const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
const formatMoney = (value) => Number(value || 0).toLocaleString("vi-VN");
const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString("vi-VN") : "—";

export default function AllInventory() {
  const [filter, setFilter] = useState("ALL");
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("danger");
  const { filteredItems, setSearchTerm } = useAdminSearch(transactions);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  useEffect(() => {
    let active = true;
    const query = filter === "ALL" ? "" : `?type=${filter}`;
    fetch(`${API_URL}/api/inventory${query}`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách phiếu kho");
        return data;
      })
      .then((data) => {
        if (active) setTransactions(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  const handleFilterChange = (nextFilter) => {
    setLoading(true);
    setMessage("");
    setFilter(nextFilter);
    setCurrentPage(1);
  };

  const handleDelete = async (transaction) => {
    if (
      !window.confirm(
        `Xóa phiếu ${transaction.transactioncode}? Tồn kho sẽ được hoàn lại nếu phiếu đã hoàn tất.`,
      )
    )
      return;
    try {
      const response = await fetch(
        `${API_URL}/api/inventory/${transaction.transaction_id}`,
        { method: "DELETE" },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Xóa phiếu thất bại");
      setTransactions((current) =>
        current.filter(
          (item) => item.transaction_id !== transaction.transaction_id,
        ),
      );
      setMessageType("success");
      setMessage(result?.message || "Đã xóa phiếu kho");
    } catch (error) {
      setMessageType("danger");
      setMessage(error.message);
    }
  };

  const handlePrint = async (transaction) => {
    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      setMessageType("danger");
      setMessage(
        "Trình duyệt đã chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.",
      );
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/inventory/${transaction.transaction_id}`,
      );
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể tải chi tiết phiếu kho");

      const isImport = data.transactiontype === "IMPORT";
      const rows = (data.details || [])
        .map(
          (detail, index) => `
        <tr>
          <td class="center">${index + 1}</td>
          <td>${escapeHtml(detail.product_name || `Sản phẩm #${detail.product_id}`)}</td>
          <td class="center">${escapeHtml(detail.batchnumber || "—")}</td>
          <td class="center">${escapeHtml(detail.expirydate ? new Date(detail.expirydate).toLocaleDateString("vi-VN") : "—")}</td>
          <td class="number">${formatMoney(detail.quantity)}</td>
          <td class="number">${formatMoney(detail.unitprice)} đ</td>
          <td class="number">${formatMoney(detail.totalprice)} đ</td>
        </tr>`,
        )
        .join("");
      const documentTitle = isImport ? "PHIẾU NHẬP KHO" : "PHIẾU XUẤT KHO";
      const statusLabels = {
        COMPLETED: "Hoàn tất",
        PENDING: "Chờ xử lý",
        CANCELLED: "Đã hủy",
      };
      const slipHtml = `<!doctype html>
        <html lang="vi">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>${documentTitle} - ${escapeHtml(data.transactioncode)}</title>
            <style>
              @page { size: A4; margin: 14mm; }
              * { box-sizing: border-box; }
              body { margin: 0; color: #222; font: 13px Arial, sans-serif; line-height: 1.5; }
              .slip { max-width: 780px; margin: 0 auto; }
              .header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #27734c; padding-bottom: 16px; }
              .company { font-size: 16px; font-weight: 700; color: #27734c; }
              .company-sub { color: #555; font-size: 12px; }
              .document { text-align: right; }
              h1 { margin: 16px 0 2px; text-align: center; font-size: 22px; }
              .subtitle { text-align: center; color: #555; margin-bottom: 18px; }
              .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 24px; margin-bottom: 18px; }
              .meta strong { display: inline-block; min-width: 112px; }
              table { width: 100%; border-collapse: collapse; }
              th, td { border: 1px solid #999; padding: 7px 6px; }
              th { background: #f1f5f2; text-align: center; }
              .center { text-align: center; }
              .number { text-align: right; white-space: nowrap; }
              .total { margin: 12px 0; text-align: right; font-size: 15px; font-weight: 700; }
              .note { min-height: 42px; margin-top: 12px; }
              .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 34px; text-align: center; }
              .signatures strong { display: block; }
              .signatures span { color: #555; font-size: 11px; }
              @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
            </style>
          </head>
          <body>
            <main class="slip">
              <header class="header">
                <div><div class="company">HOOGI Cosmetic</div><div class="company-sub">Phiếu theo dõi hàng hóa</div></div>
                <div class="document">Mã phiếu: <strong>${escapeHtml(data.transactioncode)}</strong><br>Trạng thái: ${escapeHtml(statusLabels[data.status] || data.status || "—")}</div>
              </header>
              <h1>${documentTitle}</h1>
              <div class="subtitle">Ngày lập: ${escapeHtml(formatDateTime(data.createdat))}</div>
              <section class="meta">
                <div><strong>${isImport ? "Nhà cung cấp:" : "Đơn hàng:"}</strong> ${escapeHtml(isImport ? transaction.providername || "—" : transaction.order_customername || (data.order_id ? `#${data.order_id}` : "—"))}</div>
                <div><strong>Người lập:</strong> ${escapeHtml(transaction.account_fullname || transaction.account_username || "—")}</div>
                <div><strong>Lý do:</strong> ${escapeHtml(getReasonLabel(data.reason))}</div>
                <div><strong>Loại phiếu:</strong> ${isImport ? "Nhập hàng" : "Xuất hàng"}</div>
              </section>
              <table>
                <thead><tr><th>STT</th><th>Sản phẩm</th><th>Lô</th><th>Hạn sử dụng</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
                <tbody>${rows || '<tr><td colspan="7" class="center">Không có sản phẩm</td></tr>'}</tbody>
              </table>
              <div class="total">Tổng tiền: ${formatMoney(data.totalamount)} đ</div>
              <div class="note"><strong>Ghi chú:</strong> ${escapeHtml(data.note || "—")}</div>
              <section class="signatures">
                <div><strong>Người lập phiếu</strong><span>(Ký, ghi rõ họ tên)</span></div>
                <div><strong>${isImport ? "Người giao hàng" : "Người nhận hàng"}</strong><span>(Ký, ghi rõ họ tên)</span></div>
                <div><strong>Thủ kho</strong><span>(Ký, ghi rõ họ tên)</span></div>
              </section>
            </main>
          </body>
        </html>`;

      printWindow.document.open();
      printWindow.document.write(slipHtml);
      printWindow.document.close();
      printWindow.addEventListener(
        "load",
        () => {
          printWindow.focus();
          printWindow.print();
        },
        { once: true },
      );
    } catch (error) {
      printWindow.close();
      setMessageType("danger");
      setMessage(error.message || "In phiếu kho thất bại");
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="mb-0">Quản lý tồn kho</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link
            to={`/admin/inventory/new${filter === "ALL" ? "" : `?type=${filter}`}`}
            className="btn btn-primary"
          >
            Tạo phiếu
          </Link>
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm mã phiếu, loại, lý do hoặc nhà cung cấp..."
      />
      <div
        className="btn-group mb-3"
        role="group"
        aria-label="Lọc loại phiếu kho"
      >
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            className={`btn ${filter === tab.value ? "btn-primary" : "btn-outline-primary"}`}
            aria-pressed={filter === tab.value}
            onClick={() => handleFilterChange(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {message && (
        <div className={`alert alert-${messageType}`} role="alert">
          {message}
        </div>
      )}
      <div className="card table-responsive">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>Mã phiếu</th>
              <th>Loại</th>
              <th>Lý do</th>
              <th>Số lượng</th>
              <th>Nhà cung cấp</th>
              <th>Người tạo</th>
              <th>Ngày tạo</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="12" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan="12" className="text-center">
                  Chưa có phiếu kho.
                </td>
              </tr>
            ) : (
              pageItems.map((transaction, index) => (
                <tr key={transaction.transaction_id}>
                  <td>{startIndex + index + 1}</td>
                  <td>
                    <strong>{transaction.transactioncode}</strong>
                  </td>
                  <td>
                    {transaction.transactiontype === "IMPORT" ? (
                      <span className="badge bg-label-success">Nhập</span>
                    ) : (
                      <span className="badge bg-label-warning">Xuất</span>
                    )}
                  </td>
                  <td>{getReasonLabel(transaction.reason)}</td>
                  <td>{transaction.line_count}</td>
                  <td>{transaction.providername || "—"}</td>
                  <td>
                    {transaction.account_fullname ||
                      transaction.account_username ||
                      "—"}
                  </td>
                  <td>
                    {transaction.createdat
                      ? new Date(transaction.createdat).toLocaleString("vi-VN")
                      : "—"}
                  </td>
                  <td>
                    {Number(transaction.totalamount || 0).toLocaleString(
                      "vi-VN",
                    )}{" "}
                    đ
                  </td>
                  <td>
                    <span
                      className={`badge ${statusLabels[transaction.status]?.className || "bg-label-secondary"}`}
                    >
                      {statusLabels[transaction.status]?.label ||
                        "Không xác định"}
                    </span>
                  </td>
                  <td>
                    <div className="d-flex gap-2">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => handlePrint(transaction)}
                        aria-label={`In phiếu ${transaction.transactioncode}`}
                      >
                        <i className="bx bx-printer me-1"></i>In
                      </button>
                      <Link
                        to={`/admin/inventory/${transaction.transaction_id}`}
                        className="btn btn-sm btn-outline-primary"
                      >
                        Chi tiết
                      </Link>
                      {/* <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(transaction)}
                      >
                        Xóa
                      </button> */}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <PaginationFooter
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        pageSize={pageSize}
        total={filteredItems.length}
        itemLabel="phiếu kho"
      />
    </div>
  );
}
