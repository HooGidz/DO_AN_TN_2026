import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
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
const newDetail = () => ({
  product_id: "",
  quantity: "1",
  unitprice: "0",
  batchnumber: "",
  expirydate: "",
});
const toDateTimeLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

export default function EditInventory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [options, setOptions] = useState({
    products: [],
    providers: [],
    accounts: [],
    orders: [],
  });
  const [formData, setFormData] = useState({
    transactioncode: "",
    transactiontype: "IMPORT",
    reason: "",
    provider_id: "",
    account_id: "",
    order_id: "",
    note: "",
    status: "COMPLETED",
    createdat: "",
    details: [newDetail()],
  });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_URL}/api/inventory/options`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải dữ liệu lựa chọn");
        return data;
      }),
      fetch(`${API_URL}/api/inventory/${id}`).then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải phiếu kho");
        return data;
      }),
    ])
      .then(([availableOptions, transaction]) => {
        if (!active) return;
        setOptions({
          products: availableOptions.products || [],
          providers: availableOptions.providers || [],
          accounts: availableOptions.accounts || [],
          orders: availableOptions.orders || [],
        });
        setFormData({
          transactioncode: transaction.transactioncode || "",
          transactiontype: transaction.transactiontype || "IMPORT",
          reason: transaction.reason || "",
          provider_id: String(transaction.provider_id ?? ""),
          account_id: String(transaction.account_id ?? ""),
          order_id: String(transaction.order_id ?? ""),
          note: transaction.note || "",
          status: transaction.status || "COMPLETED",
          createdat: toDateTimeLocal(transaction.createdat),
          details: transaction.details?.length
            ? transaction.details.map((detail) => ({
                product_id: String(detail.product_id),
                quantity: String(detail.quantity),
                unitprice: String(detail.unitprice ?? "0"),
                batchnumber: detail.batchnumber || "",
                expirydate: detail.expirydate
                  ? String(detail.expirydate).slice(0, 10)
                  : "",
              }))
            : [newDetail()],
        });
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
  }, [id]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };
  const updateDetail = (index, name, value) =>
    setFormData((current) => ({
      ...current,
      details: current.details.map((detail, detailIndex) =>
        detailIndex === index ? { ...detail, [name]: value } : detail,
      ),
    }));
  const addDetail = () =>
    setFormData((current) => ({
      ...current,
      details: [...current.details, newDetail()],
    }));
  const removeDetail = (index) =>
    setFormData((current) => ({
      ...current,
      details: current.details.filter(
        (_, detailIndex) => detailIndex !== index,
      ),
    }));
  const totalAmount = formData.details.reduce(
    (total, detail) =>
      total + (Number(detail.quantity) || 0) * (Number(detail.unitprice) || 0),
    0,
  );

  const handlePrint = () => {
    const printWindow = window.open("", "_blank", "width=900,height=700");
    if (!printWindow) {
      setMessage(
        "Trình duyệt đã chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.",
      );
      return;
    }

    const isImport = formData.transactiontype === "IMPORT";
    const rows = formData.details
      .map((detail, index) => {
        const product = options.products.find(
          (item) => String(item.product_id) === String(detail.product_id),
        );
        const quantity = Number(detail.quantity) || 0;
        const unitPrice = Number(detail.unitprice) || 0;
        return `
          <tr>
            <td class="center">${index + 1}</td>
            <td>${escapeHtml(product?.name || `Sản phẩm #${detail.product_id || "—"}`)}</td>
            <td class="center">${escapeHtml(detail.batchnumber || "—")}</td>
            <td class="center">${escapeHtml(detail.expirydate || "—")}</td>
            <td class="number">${formatMoney(quantity)}</td>
            <td class="number">${formatMoney(unitPrice)} đ</td>
            <td class="number">${formatMoney(quantity * unitPrice)} đ</td>
          </tr>`;
      })
      .join("");
    const provider = options.providers.find(
      (item) => String(item.provider_id) === String(formData.provider_id),
    );
    const account = options.accounts.find(
      (item) => String(item.account_id) === String(formData.account_id),
    );
    const order = options.orders.find(
      (item) => String(item.order_id) === String(formData.order_id),
    );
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
          <title>${documentTitle} - ${escapeHtml(formData.transactioncode)}</title>
          <style>
            @page { size: A4; margin: 14mm; }
            * { box-sizing: border-box; }
            body { margin: 0; color: #222; font: 13px Arial, sans-serif; line-height: 1.5; }
            .slip { max-width: 780px; margin: 0 auto; }
            .header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #27734c; padding-bottom: 16px; }
            .company { font-size: 16px; font-weight: 700; color: #27734c; }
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
              <div><div class="company">HoGi Cosmetic</div><div>Phiếu theo dõi hàng hóa</div></div>
              <div class="document">Mã phiếu: <strong>${escapeHtml(formData.transactioncode)}</strong><br>Trạng thái: ${escapeHtml(statusLabels[formData.status] || formData.status)}</div>
            </header>
            <h1>${documentTitle}</h1>
            <div class="subtitle">Ngày lập: ${escapeHtml(formData.createdat ? new Date(formData.createdat).toLocaleString("vi-VN") : "—")}</div>
            <section class="meta">
              <div><strong>${isImport ? "Nhà cung cấp:" : "Đơn hàng:"}</strong> ${escapeHtml(isImport ? provider?.providername || "—" : order ? `#${order.order_id} - ${order.customername}` : formData.order_id ? `#${formData.order_id}` : "—")}</div>
              <div><strong>Người lập:</strong> ${escapeHtml(account?.fullname || account?.username || "—")}</div>
              <div><strong>Lý do:</strong> ${escapeHtml(formData.reason || "—")}</div>
              <div><strong>Loại phiếu:</strong> ${isImport ? "Nhập hàng" : "Xuất hàng"}</div>
            </section>
            <table>
              <thead><tr><th>STT</th><th>Sản phẩm</th><th>Lô</th><th>Hạn sử dụng</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="7" class="center">Không có sản phẩm</td></tr>'}</tbody>
            </table>
            <div class="total">Tổng tiền: ${formatMoney(totalAmount)} đ</div>
            <div class="note"><strong>Ghi chú:</strong> ${escapeHtml(formData.note || "—")}</div>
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
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const payload = {
        ...formData,
        totalamount: totalAmount,
        details: formData.details.map((detail) => ({
          ...detail,
          unitprice: detail.unitprice === "" ? 0 : Number(detail.unitprice),
        })),
      };
      const response = await fetch(`${API_URL}/api/inventory/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Cập nhật phiếu thất bại");
      navigate("/admin/inventory");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu phiếu kho...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="mb-0">Sửa phiếu kho</h1>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={handlePrint}
            aria-label={`In phiếu ${formData.transactioncode}`}
          >
            <i className="bx bx-printer me-1"></i>In
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/admin/inventory")}
          >
            Quay lại
          </button>
        </div>
      </div>
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="row">
          <div className="col-md-4 pb-3">
            <label htmlFor="transactiontype" className="form-label">
              Loại phiếu
            </label>
            <select
              id="transactiontype"
              name="transactiontype"
              className="form-select"
              value={formData.transactiontype}
              onChange={handleChange}
            >
              <option value="IMPORT">Phiếu nhập</option>
              <option value="EXPORT">Phiếu xuất</option>
            </select>
          </div>
          <div className="col-md-4 pb-3">
            <label htmlFor="transactioncode" className="form-label">
              Mã phiếu
            </label>
            <input
              id="transactioncode"
              name="transactioncode"
              className="form-control"
              value={formData.transactioncode}
              onChange={handleChange}
              required
              maxLength="255"
            />
          </div>
          <div className="col-md-4 pb-3">
            <label htmlFor="status" className="form-label">
              Trạng thái
            </label>
            <select
              id="status"
              name="status"
              className="form-select"
              value={formData.status}
              onChange={handleChange}
            >
              <option value="COMPLETED">Hoàn tất</option>
              <option value="PENDING">Chờ xử lý</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>
          </div>
        </div>
        <div className="row">
          <div className="col-md-4 pb-3">
            <label htmlFor="provider_id" className="form-label">
              Nhà cung cấp
            </label>
            <select
              id="provider_id"
              name="provider_id"
              className="form-select"
              value={formData.provider_id}
              onChange={handleChange}
            >
              <option value="">Không chọn</option>
              {options.providers.map((provider) => (
                <option key={provider.provider_id} value={provider.provider_id}>
                  {provider.providername}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-4 pb-3">
            <label htmlFor="account_id" className="form-label">
              Người tạo
            </label>
            <select
              id="account_id"
              name="account_id"
              className="form-select"
              value={formData.account_id}
              onChange={handleChange}
            >
              <option value="">Không chọn</option>
              {options.accounts.map((account) => (
                <option key={account.account_id} value={account.account_id}>
                  {account.fullname || account.username}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-4 pb-3">
            <label htmlFor="order_id" className="form-label">
              Đơn hàng liên quan
            </label>
            <select
              id="order_id"
              name="order_id"
              className="form-select"
              value={formData.order_id}
              onChange={handleChange}
            >
              <option value="">Không chọn</option>
              {options.orders.map((order) => (
                <option key={order.order_id} value={order.order_id}>
                  #{order.order_id} - {order.customername}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="row">
          <div className="col-md-6 pb-3">
            <label htmlFor="reason" className="form-label">
              Lý do
            </label>
            <input
              id="reason"
              name="reason"
              className="form-control"
              value={formData.reason}
              onChange={handleChange}
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="createdat" className="form-label">
              Ngày tạo
            </label>
            <input
              id="createdat"
              name="createdat"
              type="datetime-local"
              className="form-control"
              value={formData.createdat}
              onChange={handleChange}
            />
          </div>
        </div>
        <div className="pb-3">
          <label htmlFor="note" className="form-label">
            Ghi chú
          </label>
          <textarea
            id="note"
            name="note"
            className="form-control"
            rows="3"
            value={formData.note}
            onChange={handleChange}
          />
        </div>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h2 className="h5 mb-0">Sản phẩm trong phiếu</h2>
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={addDetail}
          >
            Thêm sản phẩm
          </button>
        </div>
        {formData.details.map((detail, index) => (
          <div className="border rounded p-3 mb-3" key={`detail-${index}`}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <strong>Dòng {index + 1}</strong>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={() => removeDetail(index)}
                disabled={formData.details.length === 1}
              >
                Xóa dòng
              </button>
            </div>
            <div className="row">
              <div className="col-lg-12 pb-3">
                <label htmlFor={`product-${index}`} className="form-label">
                  Sản phẩm
                </label>
                <select
                  id={`product-${index}`}
                  className="form-select"
                  value={detail.product_id}
                  onChange={(event) =>
                    updateDetail(index, "product_id", event.target.value)
                  }
                  required
                >
                  <option value="">-- Chọn sản phẩm --</option>
                  {options.products.map((product) => (
                    <option key={product.product_id} value={product.product_id}>
                      {product.name} (tồn: {product.quantity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-sm-4 col-lg-2 pb-3">
                <label htmlFor={`quantity-${index}`} className="form-label">
                  Số lượng
                </label>
                <input
                  id={`quantity-${index}`}
                  type="number"
                  min="1"
                  step="1"
                  className="form-control"
                  value={detail.quantity}
                  onChange={(event) =>
                    updateDetail(index, "quantity", event.target.value)
                  }
                  required
                />
              </div>
              <div className="col-sm-4 col-lg-2 pb-3">
                <label htmlFor={`unitprice-${index}`} className="form-label">
                  Đơn giá
                </label>
                <input
                  id={`unitprice-${index}`}
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-control"
                  value={detail.unitprice}
                  onChange={(event) =>
                    updateDetail(index, "unitprice", event.target.value)
                  }
                  required
                />
              </div>
              <div className="col-sm-4 col-lg-2 pb-3">
                <label className="form-label">Thành tiền</label>
                <div className="form-control bg-light">
                  {(
                    (Number(detail.quantity) || 0) *
                    (Number(detail.unitprice) || 0)
                  ).toLocaleString("vi-VN")}{" "}
                  đ
                </div>
              </div>
              <div className="col-md-6 col-lg-2 pb-3">
                <label htmlFor={`batch-${index}`} className="form-label">
                  Lô
                </label>
                <input
                  id={`batch-${index}`}
                  className="form-control"
                  value={detail.batchnumber}
                  onChange={(event) =>
                    updateDetail(index, "batchnumber", event.target.value)
                  }
                />
              </div>
              <div className="col-md-6 col-lg-2 pb-3">
                <label htmlFor={`expiry-${index}`} className="form-label">
                  HSD
                </label>
                <input
                  id={`expiry-${index}`}
                  type="date"
                  className="form-control"
                  value={detail.expirydate}
                  onChange={(event) =>
                    updateDetail(index, "expirydate", event.target.value)
                  }
                />
              </div>
            </div>
          </div>
        ))}
        <div className="d-flex justify-content-end align-items-center gap-3 mb-3">
          <strong>Tổng phiếu: {totalAmount.toLocaleString("vi-VN")} đ</strong>
        </div>
        <div className="d-flex gap-2">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting || loading}
          >
            {isSubmitting ? "Đang lưu..." : "Cập nhật phiếu"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/admin/inventory")}
          >
            Hủy
          </button>
        </div>
      </form>
    </div>
  );
}
