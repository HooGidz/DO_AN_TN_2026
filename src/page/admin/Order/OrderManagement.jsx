import { useEffect, useState } from "react";
import { authFetch } from "../apiFetch";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const formatMoney = (value) =>
  `${Number(value || 0).toLocaleString("vi-VN")} đ`;
const formatDate = (value) =>
  value ? new Date(value).toLocaleString("vi-VN") : "—";
const normalizeStatus = (status) =>
  String(status || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
const isCancelledStatus = (status) =>
  ["da huy", "canceled", "cancelled"].includes(normalizeStatus(status));
const isReturnedStatus = (status) =>
  ["hoan hang", "da hoan hang", "returned", "return"].includes(
    normalizeStatus(status),
  );
const canCreateShipment = (status) =>
  ["dang chuan bi hang", "dang xu ly", "dang dong goi", "processing"].includes(
    normalizeStatus(status),
  );
const canPrintInvoice = (status) =>
  [
    "dang chuan bi hang",
    "dang xu ly",
    "dang dong goi",
    "processing",
    "dang giao hang",
    "hoan thanh",
    "da giao hang",
    "completed",
  ].includes(normalizeStatus(status));
const isOrderPaid = (value) =>
  value === true ||
  value === 1 ||
  ["true", "1", "paid", "yes"].includes(
    String(value ?? "")
      .trim()
      .toLowerCase(),
  );
const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const statusClass = (status) => {
  const normalized = normalizeStatus(status);
  if (["hoan thanh", "completed"].includes(normalized))
    return "bg-label-success";
  if (["da huy", "canceled", "cancelled"].includes(normalized))
    return "bg-label-danger";
  if (
    ["dang giao hang", "hoan hang", "da hoan hang", "returned"].includes(
      normalized,
    )
  )
    return "bg-label-info";
  if (
    [
      "da xac nhan",
      "dang chuan bi hang",
      "dang xu ly",
      "dang dong goi",
      "processing",
    ].includes(normalized)
  )
    return "bg-label-primary";
  return "bg-label-warning";
};

async function readResponse(response, fallback) {
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || fallback);
  return result;
}

export default function OrderManagement() {
  const [orders, setOrders] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState("");
  const [description, setDescription] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [shipmentModalOpen, setShipmentModalOpen] = useState(false);
  const [creatingShipment, setCreatingShipment] = useState(false);
  const [shipmentError, setShipmentError] = useState("");
  const [editingOrder, setEditingOrder] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [editForm, setEditForm] = useState({
    customername: "",
    phone: "",
    address: "",
  });
  const [editDetails, setEditDetails] = useState([]);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
      search,
      status: statusFilter,
    });
    authFetch(`${API_URL}/api/order?${query}`)
      .then((response) =>
        readResponse(response, "Không thể tải danh sách đơn hàng"),
      )
      .then((result) => {
        if (!active) return;
        setOrders(result.orders || []);
        setStatuses(result.statuses || []);
        setTotal(Number(result.total || 0));
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, pageSize, search, statusFilter, refreshVersion]);

  const reloadOrders = () => {
    setLoading(true);
    setError("");
    setRefreshVersion((current) => current + 1);
  };

  const openOrder = async (orderId) => {
    setSelected(null);
    setDetailLoading(true);
    setError("");
    try {
      const response = await authFetch(`${API_URL}/api/order/${orderId}`);
      const result = await readResponse(
        response,
        "Không thể tải chi tiết đơn hàng",
      );
      setSelected(result);
      setNextStatus(result.available_statuses?.[0] || "");
      setDescription("");
      setEditForm({
        customername: result.order.customername || "",
        phone: result.order.phone || "",
        address: result.order.address || "",
      });
      setEditDetails(
        (result.details || []).map((detail) => ({
          product_id: String(detail.product_id),
          quantity: Number(detail.quantity),
          price: Number(detail.price),
        })),
      );
      setEditingOrder(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const saveOrder = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setSavingOrder(true);
    setError("");
    setNotice("");
    try {
      const body = { ...editForm };
      if (selected.edit_level === "full") body.details = editDetails;
      const response = await authFetch(
        `${API_URL}/api/order/${selected.order.order_id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await readResponse(
        response,
        "Không thể cập nhật đơn hàng",
      );
      setNotice(result.message || "Đã cập nhật đơn hàng");
      await openOrder(selected.order.order_id);
      setRefreshVersion((current) => current + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingOrder(false);
    }
  };

  const addProductRow = () => {
    const availableProduct = selected?.products?.find(
      (product) =>
        !editDetails.some(
          (detail) => detail.product_id === String(product.product_id),
        ),
    );
    if (availableProduct)
      setEditDetails((current) => [
        ...current,
        {
          product_id: String(availableProduct.product_id),
          quantity: 1,
          price: Number(
            availableProduct.pricesale ?? availableProduct.price ?? 0,
          ),
        },
      ]);
  };

  const printInvoice = () => {
    if (!selected || !canPrintInvoice(selected.order.status_name)) return;
    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      setError(
        "Trình duyệt đã chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.",
      );
      return;
    }

    const order = selected.order;
    const rows = selected.details
      .map(
        (detail, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(detail.product_name)}</td>
        <td class="number">${Number(detail.quantity).toLocaleString("vi-VN")}</td>
        <td class="number">${formatMoney(detail.price)}</td>
        <td class="number">${formatMoney(Number(detail.price) * Number(detail.quantity))}</td>
      </tr>`,
      )
      .join("");
    const invoiceHtml = `<!doctype html>
        <html lang="vi">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Hóa đơn #${escapeHtml(order.order_id)} - HOOGI Cosmetic</title>

          <style>
            @page {
              size: A4;
              margin: 12mm;
            }

            /* =====================================================
              RESET
            ===================================================== */

            * {
              box-sizing: border-box;
            }

            html,
            body {
              margin: 0;
              padding: 0;
              background: #fff;
              color: #252a27;
              font-family:
                Arial,
                "Helvetica Neue",
                Helvetica,
                sans-serif;
              font-size: 13px;
              line-height: 1.5;
            }

            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }

            /* =====================================================
              INVOICE CONTAINER
            ===================================================== */

            .invoice {
              width: 100%;
              max-width: 794px;
              margin: 0 auto;
              background: #fff;
            }

            /* =====================================================
              HEADER
            ===================================================== */

            .invoice-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 30px;

              padding-bottom: 22px;

              border-bottom: 2px solid #2f7654;
            }

            .brand {
              display: flex;
              align-items: center;
              gap: 12px;
            }

            .brand-logo {
              width: 52px;
              height: 52px;

              flex: 0 0 52px;

              border-radius: 14px;

              background: #2f7654;
              color: #fff;

              display: flex;
              align-items: center;
              justify-content: center;

              font-size: 22px;
              font-weight: 700;
              letter-spacing: -1px;
            }

            .brand-name {
              margin: 0;

              color: #2f7654;

              font-size: 25px;
              line-height: 1.1;
              font-weight: 700;

              letter-spacing: -0.5px;
            }

            .brand-subtitle {
              margin: 4px 0 0;

              color: #7a837e;

              font-size: 11px;
              letter-spacing: 1.2px;
              text-transform: uppercase;
            }

            .company-info {
              margin-top: 10px;

              color: #606963;

              font-size: 11px;
              line-height: 1.7;
            }

            .invoice-title {
              min-width: 220px;

              text-align: right;
            }

            .invoice-title h1 {
              margin: 0;

              color: #252a27;

              font-size: 23px;
              font-weight: 700;

              letter-spacing: 0.3px;
            }

            .invoice-title .invoice-number {
              margin-top: 5px;

              color: #2f7654;

              font-size: 14px;
              font-weight: 700;
            }

            .invoice-date {
              margin-top: 4px;

              color: #727b76;

              font-size: 11px;
            }

            /* =====================================================
              SECTION
            ===================================================== */

            .section {
              margin-top: 24px;
            }

            .section-title {
              margin: 0 0 10px;

              color: #2f7654;

              font-size: 12px;
              font-weight: 700;

              letter-spacing: 0.8px;

              text-transform: uppercase;
            }

            /* =====================================================
              CUSTOMER INFORMATION
              
              Layout:
              
              ┌───────────────────────┬───────────────────────┐
              │ Khách hàng            │ Điện thoại            │
              ├───────────────────────┼───────────────────────┤
              │ Phương thức TT        │ Tình trạng TT         │
              ├───────────────────────┴───────────────────────┤
              │ Địa chỉ giao hàng                              │
              └────────────────────────────────────────────────┘
            ===================================================== */

            .info-box {
              display: grid;

              grid-template-columns: 1fr 1fr;

              width: 100%;

              border: 1px solid #dfe6e2;

              border-radius: 8px;

              overflow: hidden;

              background: #fff;
            }

            .info-item {
              min-width: 0;

              min-height: 58px;

              padding: 11px 14px;

              background: #fff;

              /* Đường ngang */
              border-bottom: 1px solid #dfe6e2;

              /* Đường dọc */
              border-right: 1px solid #dfe6e2;
            }

            /*
              Ô bên phải:
              - Điện thoại
              - Tình trạng thanh toán

              Không có đường dọc bên phải.
            */

            .info-item:nth-child(even):not(.full) {
              border-right: none;
            }

            /*
              Ô địa chỉ:

              Chiếm toàn bộ 2 cột.
            */

            .info-item.full {
              grid-column: 1 / -1;

              border-right: none;
              border-bottom: none;
            }

            /* =====================================================
              INFORMATION LABEL
            ===================================================== */

            .info-label {
              display: block;

              margin: 0 0 4px;

              color: #8a938e;

              font-size: 10px;
              line-height: 1.3;

              font-weight: 500;

              text-transform: uppercase;

              letter-spacing: 0.4px;
            }

            /* =====================================================
              INFORMATION VALUE
            ===================================================== */

            .info-value {
              display: block;

              color: #303632;

              font-size: 13px;
              line-height: 1.45;

              font-weight: 600;

              word-break: break-word;
              overflow-wrap: anywhere;
            }

            /* =====================================================
              PRODUCTS
            ===================================================== */

            .products-section {
              margin-top: 26px;
            }

            .products-table {
              width: 100%;

              border-collapse: separate;
              border-spacing: 0;

              border: 1px solid #dfe6e1;

              border-radius: 8px;

              overflow: hidden;
            }

            .products-table th {
              padding: 11px 10px;

              background: #edf5f0;

              color: #315f49;

              border-bottom: 1px solid #d6e1da;

              font-size: 11px;
              font-weight: 700;

              text-transform: uppercase;

              letter-spacing: 0.3px;
            }

            .products-table td {
              padding: 12px 10px;

              border-bottom: 1px solid #edf0ee;

              color: #343a36;

              font-size: 12.5px;

              vertical-align: middle;
            }

            .products-table tbody tr:last-child td {
              border-bottom: none;
            }

            .products-table tbody tr:nth-child(even) td {
              background: #fbfcfb;
            }

            .product-name {
              color: #252a27;

              font-weight: 600;
            }

            /* =====================================================
              TABLE ALIGNMENT
            ===================================================== */

            .number {
              text-align: right !important;

              white-space: nowrap;
            }

            .center {
              text-align: center !important;
            }

            /* =====================================================
              SUMMARY / TOTAL
            ===================================================== */

            .summary {
              display: flex;

              justify-content: flex-end;

              margin-top: 16px;
            }

            .summary-box {
              width: 320px;

              max-width: 100%;
            }

            .summary-row {
              display: flex;

              justify-content: space-between;

              align-items: center;

              gap: 20px;

              padding: 7px 0;

              color: #69726d;

              font-size: 12px;
            }

            .summary-row.total {
              margin-top: 7px;

              padding: 13px 15px;

              border-radius: 8px;

              background: #2f7654;

              color: #fff;
            }

            .summary-row.total .label {
              font-size: 13px;

              font-weight: 600;
            }

            .summary-row.total .amount {
              font-size: 18px;

              font-weight: 700;

              white-space: nowrap;
            }

            /* =====================================================
              PAYMENT
            ===================================================== */

            .payment-box {
              display: flex;

              justify-content: space-between;

              align-items: center;

              gap: 20px;

              margin-top: 22px;

              padding: 13px 15px;

              border: 1px solid #dfe6e1;

              border-radius: 8px;

              background: #fafcfb;
            }

            .payment-label {
              color: #818983;

              font-size: 11px;

              text-transform: uppercase;

              letter-spacing: 0.4px;
            }

            .payment-value {
              color: #2f7654;

              font-size: 13px;

              font-weight: 700;

              text-align: right;
            }

            /* =====================================================
              FOOTER
            ===================================================== */

            .invoice-footer {
              margin-top: 35px;

              padding-top: 18px;

              border-top: 1px solid #e1e6e3;

              text-align: center;
            }

            .thank-you {
              margin: 0;

              color: #2f7654;

              font-size: 15px;

              font-weight: 700;
            }

            .footer-text {
              margin: 5px 0 0;

              color: #858d88;

              font-size: 11px;
            }

            .footer-policy {
              margin-top: 12px;

              color: #a0a6a2;

              font-size: 9.5px;
            }

            /* =====================================================
              PRINT
            ===================================================== */

            @media print {

              html,
              body {
                width: 210mm;
                min-height: 297mm;

                margin: 0;

                background: #fff !important;
              }

              .invoice {
                width: 100%;
                max-width: none;

                margin: 0;
              }

              /*
                Không để một block bị cắt giữa 2 trang.
              */

              .invoice-header,
              .section,
              .summary,
              .payment-box,
              .invoice-footer {
                page-break-inside: avoid;
                break-inside: avoid;
              }

              /*
                Cho phép bảng dài sang trang tiếp theo.
              */

              .products-table {
                page-break-inside: auto;

                break-inside: auto;
              }

              .products-table tr {
                page-break-inside: avoid;

                break-inside: avoid;

                page-break-after: auto;
              }

              .products-table thead {
                display: table-header-group;
              }

              .products-table tfoot {
                display: table-footer-group;
              }
            }

            /* =====================================================
              SCREEN - RESPONSIVE
            ===================================================== */

            @media screen and (max-width: 700px) {

              .invoice {
                max-width: 100%;

                padding: 16px;
              }

              /* Header */

              .invoice-header {
                flex-direction: column;

                gap: 18px;
              }

              .invoice-title {
                width: 100%;

                min-width: 0;

                text-align: left;
              }

              /* Customer info */

              .info-box {
                grid-template-columns: 1fr;
              }

              /*
                Khi chỉ còn 1 cột,
                không cần đường dọc.
              */

              .info-item {
                border-right: none !important;

                border-bottom: 1px solid #dfe6e2;
              }

              /*
                Ô cuối cùng - địa chỉ
              */

              .info-item.full {
                grid-column: 1;

                border-bottom: none;
              }

              /* Summary */

              .summary {
                justify-content: stretch;
              }

              .summary-box {
                width: 100%;
              }

              /* Payment */

              .payment-box {
                align-items: flex-start;

                flex-direction: column;

                gap: 5px;
              }

              .payment-value {
                text-align: left;
              }
            }

            /* =====================================================
              VERY SMALL SCREEN
            ===================================================== */

            @media screen and (max-width: 450px) {

              .invoice {
                padding: 10px;
              }

              .brand-name {
                font-size: 21px;
              }

              .invoice-title h1 {
                font-size: 20px;
              }

              .products-table th,
              .products-table td {
                padding: 8px 6px;

                font-size: 11px;
              }

              .info-item {
                padding: 10px 12px;
              }
            }
          </style>
        </head>

        <body>
          <main class="invoice">

            <!-- HEADER -->
            <header class="invoice-header">

              <div>
                <div class="brand">
                  <div class="brand-logo">HG</div>

                  <div>
                    <h2 class="brand-name">HOOGI Cosmetic</h2>
                    <p class="brand-subtitle">Beauty • Care • Confidence</p>
                  </div>
                </div>

                <div class="company-info">
                  Mỹ phẩm chính hãng & chăm sóc sắc đẹp<br>
                  Hotline: — &nbsp; | &nbsp; Email: —
                </div>
              </div>

              <div class="invoice-title">
                <h1>HÓA ĐƠN BÁN HÀNG</h1>

                <div class="invoice-number">
                  Mã Đơn Hàng: #${escapeHtml(order.order_id)}
                </div>

                <div class="invoice-date">
                  Ngày đặt: ${escapeHtml(formatDate(order.createddate))}
                </div>

                <div class="invoice-date">
                  Trạng thái: ${escapeHtml(order.status_name || "—")}
                </div>
              </div>

            </header>


            <!-- CUSTOMER -->
            <section class="section">

              <h3 class="section-title">
                Thông tin khách hàng
              </h3>

              <div class="info-box">

                <div class="info-item">
                  <span class="info-label">Khách hàng</span>
                  <span class="info-value">
                    ${escapeHtml(order.customername || "Khách lẻ")}
                  </span>
                </div>

                <div class="info-item">
                  <span class="info-label">Điện thoại</span>
                  <span class="info-value">
                    ${escapeHtml(order.phone || "—")}
                  </span>
                </div>

                <div class="info-item">
                  <span class="info-label">Phương thức thanh toán</span>
                  <span class="info-value">
                    ${escapeHtml(order.payment_method || "Chưa cập nhật")}
                  </span>
                </div>

                <div class="info-item">
                  <span class="info-label">Tình trạng thanh toán</span>
                  <span class="info-value">
                    ${isOrderPaid(order.ispaid) ? "Đã thanh toán" : "Chưa thanh toán"}
                  </span>
                </div>

                <div class="info-item full">
                  <span class="info-label">Địa chỉ giao hàng</span>
                  <span class="info-value">
                    ${escapeHtml(order.address || "—")}
                  </span>
                </div>

              </div>

            </section>


            <!-- PRODUCTS -->
            <section class="products-section">

              <h3 class="section-title">
                Chi tiết đơn hàng
              </h3>

              <table class="products-table">

                <thead>
                  <tr>
                    <th class="center" style="width: 45px;">STT</th>
                    <th>Sản phẩm</th>
                    <th class="number" style="width: 75px;">SL</th>
                    <th class="number" style="width: 120px;">Đơn giá</th>
                    <th class="number" style="width: 130px;">Thành tiền</th>
                  </tr>
                </thead>

                <tbody>

                  ${
                    rows ||
                    `
                    <tr>
                      <td colspan="5" class="center">
                        Đơn hàng chưa có sản phẩm chi tiết.
                      </td>
                    </tr>
                  `
                  }

                </tbody>

              </table>

            </section>


            <!-- TOTAL -->
            <section class="summary">

              <div class="summary-box">

                <div class="summary-row total">
                  <span class="label">TỔNG THANH TOÁN</span>

                  <span class="amount">
                    ${formatMoney(order.totalamount)}
                  </span>
                </div>

              </div>

            </section>


            <!-- PAYMENT -->
            <div class="payment-box">

              <span class="payment-label">
                Tình trạng thanh toán
              </span>

              <span class="payment-value">
                ${isOrderPaid(order.ispaid) ? "Đã thanh toán" : "Chưa thanh toán"}
              </span>

            </div>


            <!-- FOOTER -->
            <footer class="invoice-footer">

              <p class="thank-you">
                Cảm ơn quý khách đã tin tưởng HOOGI Cosmetic!
              </p>

              <p class="footer-text">
                Chúc quý khách luôn xinh đẹp và tự tin.
              </p>

              <p class="footer-policy">
                Vui lòng kiểm tra sản phẩm và thông tin đơn hàng trước khi rời khỏi cửa hàng.
                <br>
                Hóa đơn này được tạo tự động từ hệ thống HOOGI Cosmetic.
              </p>

            </footer>

          </main>
        </body>
        </html>`;

    printWindow.document.open();
    printWindow.document.write(invoiceHtml);
    printWindow.document.close();
    printWindow.addEventListener(
      "load",
      () => {
        printWindow.focus();
        printWindow.print();
      },
      { once: true },
    );
  };

  const updateStatus = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setSavingStatus(true);
    setError("");
    setNotice("");
    try {
      const response = await authFetch(
        `${API_URL}/api/order/${selected.order.order_id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus, description }),
        },
      );
      const result = await readResponse(
        response,
        "Không thể cập nhật trạng thái đơn hàng",
      );
      setNotice(result.message || "Đã cập nhật trạng thái đơn hàng");
      await openOrder(selected.order.order_id);
      setOrders((current) =>
        current.map((order) =>
          order.order_id === selected.order.order_id
            ? { ...order, status_name: nextStatus }
            : order,
        ),
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingStatus(false);
    }
  };

  const createShipment = async () => {
    if (!selected || creatingShipment) return;
    const orderId = selected.order.order_id;
    setCreatingShipment(true);
    setShipmentError("");
    setError("");
    setNotice("");
    try {
      const response = await authFetch(
        `${API_URL}/api/inventory/orders/${orderId}/ship`,
        { method: "POST" },
      );
      const result = await readResponse(
        response,
        "Không thể tạo phiếu xuất cho đơn hàng",
      );
      setShipmentModalOpen(false);
      setNotice(
        result.message || "Đã tạo phiếu xuất và chuyển đơn hàng sang giao hàng",
      );
      setOrders((current) =>
        current.map((order) =>
          order.order_id === orderId
            ? { ...order, status_name: "Đang giao hàng" }
            : order,
        ),
      );
      setRefreshVersion((current) => current + 1);
      await openOrder(orderId);
    } catch (requestError) {
      setShipmentError(requestError.message);
    } finally {
      setCreatingShipment(false);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h1 className="mb-1">Quản lý đơn hàng</h1>
          <div className="text-muted pt-2">
            <h4>Tổng: {total.toLocaleString("vi-VN")} đơn hàng</h4>
          </div>
        </div>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
              setLoading(true);
            }}
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={reloadOrders}
            disabled={loading}
            aria-label="Tải lại danh sách"
          >
            <i className="bx bx-refresh me-1"></i>Tải lại
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}

      <div className="card mb-3">
        <div className="card-body">
          <form
            className="row g-2 align-items-end"
            onSubmit={(event) => {
              event.preventDefault();
              setLoading(true);
              setError("");
              setPage(1);
              setSearch(searchInput.trim());
            }}
          >
            <div className="col-md-6">
              <label htmlFor="order-search" className="form-label">
                Tìm đơn hàng
              </label>
              <input
                id="order-search"
                className="form-control"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Mã đơn, tên khách hoặc số điện thoại"
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="order-status-filter" className="form-label">
                Trạng thái
              </label>
              <select
                id="order-status-filter"
                className="form-select"
                value={statusFilter}
                onChange={(event) => {
                  setLoading(true);
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-2 d-grid">
              <button type="submit" className="btn btn-primary">
                <i className="bx bx-search me-1"></i>Tìm kiếm
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card text-center">
        <div className="card table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="ps-4">Mã đơn</th>
                <th>Khách hàng</th>
                <th>Ngày đặt</th>
                <th className="text-center">Sản phẩm</th>
                <th className="text-center">Tổng tiền</th>
                <th>Thanh toán</th>
                <th>Trạng thái</th>
                <th className="text-end pe-4">Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-4">
                    Đang tải đơn hàng...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center text-muted py-4">
                    Không tìm thấy đơn hàng.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.order_id}>
                    <td className="ps-4 fw-semibold">#{order.order_id}</td>
                    <td>
                      <div className="fw-semibold">
                        {order.customername || "Khách hàng"}
                      </div>
                      <small className="text-muted">
                        {order.phone || "Chưa có số điện thoại"}
                      </small>
                    </td>
                    <td>{formatDate(order.createddate)}</td>
                    <td className="text-center">{order.quantity} cái</td>
                    <td className="fw-semibold">
                      {formatMoney(order.totalamount)}
                    </td>
                    <td>
                      <div>{order.payment_method || "Chưa cập nhật"}</div>
                      <span
                        className={`badge ${isOrderPaid(order.ispaid) ? "bg-label-success" : "bg-label-warning"}`}
                      >
                        {isOrderPaid(order.ispaid)
                          ? "Đã thanh toán"
                          : "Chưa thanh toán"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${statusClass(order.status_name)}`}
                      >
                        {order.status_name || "Chưa cập nhật"}
                      </span>
                    </td>
                    <td className="text-end pe-4">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => openOrder(order.order_id)}
                      >
                        <i className="bx bx-show me-1"></i>Xem
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="card-body border-top">
          <PaginationFooter
            currentPage={page}
            onPageChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
            pageSize={pageSize}
            total={total}
            itemLabel="đơn hàng"
          />
        </div>
      </div>

      {detailLoading && <div className="modal-backdrop fade show"></div>}
      {detailLoading && (
        <div
          className="modal fade show"
          role="dialog"
          aria-modal="true"
          style={{ display: "block" }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-body text-center py-5">
                Đang tải chi tiết đơn hàng...
              </div>
            </div>
          </div>
        </div>
      )}
      {selected && (
        <>
          <div
            className="modal fade show"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            style={{ display: "block" }}
          >
            <div className="modal-dialog modal-lg modal-dialog-scrollable">
              <div className="modal-content">
                <div className="modal-header">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h5 id="order-detail-title" className="modal-title">
                      Chi tiết đơn hàng #{selected.order.order_id}
                    </h5>
                    {canPrintInvoice(selected.order.status_name) && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={printInvoice}
                      >
                        <i className="bx bx-printer me-1"></i>In hóa đơn
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Đóng"
                    onClick={() => {
                      setShipmentModalOpen(false);
                      setSelected(null);
                    }}
                  ></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3 mb-4">
                    <div className="col-sm-6">
                      <small className="text-muted d-block">Khách hàng</small>
                      {editingOrder ? (
                        <input
                          className="form-control"
                          maxLength="200"
                          value={editForm.customername}
                          onChange={(event) =>
                            setEditForm((current) => ({
                              ...current,
                              customername: event.target.value,
                            }))
                          }
                          required
                        />
                      ) : (
                        <strong>{selected.order.customername || "—"}</strong>
                      )}
                    </div>
                    <div className="col-sm-6">
                      <small className="text-muted d-block">
                        Số điện thoại
                      </small>
                      {editingOrder ? (
                        <input
                          className="form-control"
                          maxLength="30"
                          value={editForm.phone}
                          onChange={(event) =>
                            setEditForm((current) => ({
                              ...current,
                              phone: event.target.value,
                            }))
                          }
                          required
                        />
                      ) : (
                        <strong>{selected.order.phone || "—"}</strong>
                      )}
                    </div>
                    <div className="col-sm-6">
                      <small className="text-muted d-block">
                        Địa chỉ giao hàng
                      </small>
                      {editingOrder ? (
                        <textarea
                          className="form-control"
                          maxLength="500"
                          rows="2"
                          value={editForm.address}
                          onChange={(event) =>
                            setEditForm((current) => ({
                              ...current,
                              address: event.target.value,
                            }))
                          }
                          required
                        />
                      ) : (
                        <span>{selected.order.address || "—"}</span>
                      )}
                    </div>
                    <div className="col-sm-6">
                      <small className="text-muted d-block">Ngày đặt</small>
                      <span>{formatDate(selected.order.createddate)}</span>
                    </div>
                    <div className="col-sm-6">
                      <small className="text-muted d-block">
                        Phương thức thanh toán
                      </small>
                      <span>
                        {selected.order.payment_method || "Chưa cập nhật"}
                      </span>
                    </div>
                    <div className="col-sm-6">
                      <small className="text-muted d-block">
                        Tình trạng thanh toán
                      </small>
                      <span
                        className={`badge ${isOrderPaid(selected.order.ispaid) ? "bg-label-success" : "bg-label-warning"}`}
                      >
                        {isOrderPaid(selected.order.ispaid)
                          ? "Đã thanh toán"
                          : "Chưa thanh toán"}
                      </span>
                    </div>
                  </div>

                  <h6 className="fw-semibold">Sản phẩm</h6>
                  {editingOrder && selected.edit_level === "full" && (
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <small className="text-muted">
                        Sản phẩm mới dùng giá hiện tại; sản phẩm giữ nguyên giá
                        đã chốt
                      </small>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={addProductRow}
                        disabled={
                          editDetails.length >= selected.products.length
                        }
                      >
                        <i className="bx bx-plus me-1"></i>Thêm sản phẩm
                      </button>
                    </div>
                  )}
                  <div className="card table-responsive mb-4">
                    <table className="table table-sm align-middle">
                      <thead>
                        <tr>
                          <th>Sản phẩm</th>
                          <th className="text-center">Số lượng</th>
                          <th className="text-end">Đơn giá</th>
                          <th className="text-end">Thành tiền</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {editingOrder && selected.edit_level === "full" ? (
                          editDetails.map((detail, index) => {
                            const product = selected.products.find(
                              (item) =>
                                String(item.product_id) === detail.product_id,
                            );
                            const unitPrice = Number(
                              detail.price ??
                                product?.pricesale ??
                                product?.price ??
                                0,
                            );
                            return (
                              <tr key={`${detail.product_id}-${index}`}>
                                <td>
                                  <select
                                    className="form-select form-select-sm"
                                    value={detail.product_id}
                                    onChange={(event) =>
                                      setEditDetails((current) =>
                                        current.map((item, itemIndex) => {
                                          if (itemIndex !== index) return item;
                                          const nextProduct =
                                            selected.products.find(
                                              (option) =>
                                                String(option.product_id) ===
                                                event.target.value,
                                            );
                                          return {
                                            ...item,
                                            product_id: event.target.value,
                                            price: Number(
                                              nextProduct?.pricesale ??
                                                nextProduct?.price ??
                                                0,
                                            ),
                                          };
                                        }),
                                      )
                                    }
                                  >
                                    {selected.products.map((item) => (
                                      <option
                                        key={item.product_id}
                                        value={String(item.product_id)}
                                        disabled={editDetails.some(
                                          (other, otherIndex) =>
                                            otherIndex !== index &&
                                            other.product_id ===
                                              String(item.product_id),
                                        )}
                                      >
                                        {item.name}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="text-center">
                                  <input
                                    className="form-control form-control-sm text-center"
                                    type="number"
                                    min="1"
                                    max="10000"
                                    value={detail.quantity}
                                    onChange={(event) =>
                                      setEditDetails((current) =>
                                        current.map((item, itemIndex) =>
                                          itemIndex === index
                                            ? {
                                                ...item,
                                                quantity: Number(
                                                  event.target.value,
                                                ),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                    required
                                  />
                                </td>
                                <td className="text-end">
                                  {formatMoney(unitPrice)}
                                </td>
                                <td className="text-end">
                                  {formatMoney(
                                    unitPrice * Number(detail.quantity),
                                  )}
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger"
                                    aria-label="Xóa sản phẩm"
                                    onClick={() =>
                                      setEditDetails((current) =>
                                        current.filter(
                                          (_, itemIndex) => itemIndex !== index,
                                        ),
                                      )
                                    }
                                    disabled={editDetails.length <= 1}
                                  >
                                    <i className="bx bx-trash"></i>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        ) : selected.details.length ? (
                          selected.details.map((detail) => (
                            <tr key={detail.orderdetail_id}>
                              <td>{detail.product_name}</td>
                              <td className="text-center">{detail.quantity}</td>
                              <td className="text-end">
                                {formatMoney(detail.price)}
                              </td>
                              <td className="text-end">
                                {formatMoney(
                                  Number(detail.price) *
                                    Number(detail.quantity),
                                )}
                              </td>
                              <td></td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="5" className="text-center text-muted">
                              Đơn hàng chưa có sản phẩm chi tiết.
                            </td>
                          </tr>
                        )}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th colSpan="3" className="text-end">
                            Tổng cộng
                          </th>
                          <th className="text-end">
                            {formatMoney(
                              editingOrder && selected.edit_level === "full"
                                ? editDetails.reduce(
                                    (sum, detail) =>
                                      sum +
                                      Number(detail.price || 0) *
                                        Number(detail.quantity),
                                    0,
                                  )
                                : selected.order.totalamount,
                            )}
                          </th>
                          <th></th>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  <h6 className="fw-semibold">Lịch sử trạng thái</h6>
                  {selected.status_history.length ? (
                    <ul className="list-group mb-4">
                      {selected.status_history.map((item, index) => (
                        <li
                          className="list-group-item d-flex justify-content-between gap-3"
                          key={`${item.statusdate}-${index}`}
                        >
                          <div>
                            <span
                              className={`badge ${statusClass(item.name)} me-2`}
                            >
                              {item.name}
                            </span>
                            {item.description && (
                              <small className="text-muted">
                                {item.description}
                              </small>
                            )}
                          </div>
                          <small className="text-muted text-nowrap">
                            {formatDate(item.statusdate)}
                          </small>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted mb-4">
                      Chưa có lịch sử trạng thái.
                    </p>
                  )}

                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <h6 className="fw-semibold mb-1">Chỉnh sửa đơn hàng</h6>
                      <small className="text-muted">
                        {selected.edit_level === "full"
                          ? "Toàn phần: thông tin nhận hàng và sản phẩm"
                          : selected.edit_level === "limited"
                            ? "Giới hạn: chỉ thông tin nhận hàng"
                            : "Đơn hàng đã khóa chỉnh sửa"}
                      </small>
                    </div>
                    {selected.edit_level !== "locked" &&
                      (editingOrder ? (
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => {
                              setEditingOrder(false);
                              setEditForm({
                                customername: selected.order.customername || "",
                                phone: selected.order.phone || "",
                                address: selected.order.address || "",
                              });
                              setEditDetails(
                                selected.details.map((detail) => ({
                                  product_id: String(detail.product_id),
                                  quantity: Number(detail.quantity),
                                  price: Number(detail.price),
                                })),
                              );
                            }}
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={saveOrder}
                            disabled={savingOrder}
                          >
                            {savingOrder ? "Đang lưu..." : "Lưu chỉnh sửa"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => setEditingOrder(true)}
                        >
                          <i className="bx bx-edit me-1"></i>Chỉnh sửa
                        </button>
                      ))}
                  </div>

                  {selected.available_statuses?.length ? (
                    <form onSubmit={updateStatus}>
                      <h6 className="fw-semibold">Cập nhật trạng thái</h6>
                      <div className="row g-2">
                        <div className="col-md-5">
                          <label
                            className="form-label"
                            htmlFor="next-order-status"
                          >
                            Bước tiếp theo
                          </label>
                          <select
                            id="next-order-status"
                            className="form-select"
                            value={nextStatus}
                            onChange={(event) =>
                              setNextStatus(event.target.value)
                            }
                          >
                            {selected.available_statuses.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-md-7">
                          <label
                            className="form-label"
                            htmlFor="order-status-note"
                          >
                            Ghi chú
                          </label>
                          <input
                            id="order-status-note"
                            className="form-control"
                            maxLength="500"
                            value={description}
                            onChange={(event) =>
                              setDescription(event.target.value)
                            }
                            placeholder="Ghi chú cho lần cập nhật này"
                          />
                        </div>
                      </div>
                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3">
                        {canCreateShipment(selected.order.status_name) && (
                          <button
                            type="button"
                            className="btn btn-success"
                            onClick={() => {
                              setShipmentError("");
                              setShipmentModalOpen(true);
                            }}
                          >
                            <i className="bx bx-package me-1"></i>
                            Tạo phiếu xuất &amp; giao hàng
                          </button>
                        )}
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={savingStatus || !nextStatus}
                        >
                          {savingStatus ? "Đang cập nhật..." : "Lưu trạng thái"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      className={`alert ${isCancelledStatus(selected.order.status_name) ? "alert-danger" : "alert-secondary"} mb-0`}
                      role="status"
                    >
                      {isCancelledStatus(selected.order.status_name)
                        ? "Đơn hàng đã hủy và không thể thay đổi trạng thái."
                        : isReturnedStatus(selected.order.status_name)
                          ? "Đơn hàng đã hoàn hàng."
                          : "Không có bước trạng thái tiếp theo."}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div
            className="modal-backdrop fade show"
            onClick={() => {
              setShipmentModalOpen(false);
              setSelected(null);
            }}
          ></div>
        </>
      )}
      {shipmentModalOpen && selected && (
        <div
          className="shipment-confirm-overlay"
          onClick={() => {
            if (!creatingShipment) setShipmentModalOpen(false);
          }}
        >
          <section
            className="shipment-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shipment-confirm-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="shipment-confirm-header">
              <h5 id="shipment-confirm-title" className="mb-0">
                Xác nhận xuất kho đơn hàng #{selected.order.order_id}
              </h5>
              <button
                type="button"
                className="btn-close"
                aria-label="Đóng"
                disabled={creatingShipment}
                onClick={() => setShipmentModalOpen(false)}
              ></button>
            </header>
            <div className="shipment-confirm-body">
              <div className="shipment-confirm-info">
                <div>
                  <strong>Người nhận</strong>
                  <span>{selected.order.customername || "—"}</span>
                </div>
                <div>
                  <strong>Số điện thoại</strong>
                  <span>{selected.order.phone || "—"}</span>
                </div>
                <div className="shipment-confirm-address">
                  <strong>Địa chỉ giao hàng</strong>
                  <span>{selected.order.address || "—"}</span>
                </div>
                <div className="shipment-confirm-address">
                  <strong>Kho xuất</strong>
                  <span>Kho tồn sản phẩm hiện tại (tồn kho tập trung)</span>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th className="text-end">Số lượng xuất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.details.map((detail) => (
                      <tr key={detail.orderdetail_id}>
                        <td>{detail.product_name}</td>
                        <td className="text-end">{detail.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="shipment-confirm-note mb-0">
                Khi xác nhận, hệ thống sẽ kiểm tra tồn kho, tạo phiếu xuất hoàn
                tất, trừ tồn kho và chuyển đơn hàng sang trạng thái Đang giao
                hàng.
              </p>
              {shipmentError && (
                <div className="alert alert-danger mb-0" role="alert">
                  {shipmentError}
                </div>
              )}
            </div>
            <footer className="shipment-confirm-footer">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={creatingShipment}
                onClick={() => setShipmentModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-success"
                disabled={creatingShipment || !selected.details.length}
                onClick={createShipment}
              >
                {creatingShipment ? "Đang xuất kho..." : "Xác nhận xuất kho"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
