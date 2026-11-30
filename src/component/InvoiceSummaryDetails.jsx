export default function InvoiceSummaryDetails({ invoice }) {
  if (!invoice) return null;

  const fields = invoice.type === "company"
    ? [
        ["Loại hóa đơn", "Công ty"],
        ["Tên công ty", invoice.company_name],
        ["Mã số thuế", invoice.tax_code],
        ["Địa chỉ", invoice.company_address],
        ["Email", invoice.email],
      ]
    : [
        ["Loại hóa đơn", "Cá nhân"],
        ["Họ và tên", invoice.personal_name],
        ["Số CCCD", invoice.cccd],
        ["Số điện thoại", invoice.phone],
        ["Mã số thuế", invoice.tax_code],
        ["Địa chỉ", invoice.personal_address],
        ["Email", invoice.email],
      ];

  return (
    <div className="invoice-bar-details">
      {fields
        .filter(([, value]) => value != null && String(value).trim() !== "")
        .map(([label, value]) => (
          <div className="invoice-bar-detail" key={label}>
            <span className="invoice-bar-detail-label">{label}</span>
            <span className="invoice-bar-detail-value">{value}</span>
          </div>
        ))}
    </div>
  );
}
