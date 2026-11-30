const normalizeInvoiceData = (value) => {
  if (value === undefined || value === null) {
    return { invoice: null, error: null };
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { invoice: null, error: 'Thông tin hóa đơn không hợp lệ' };
  }

  const type = typeof value.type === 'string' ? value.type.trim().toLowerCase() : '';
  if (!['company', 'personal'].includes(type)) {
    return { invoice: null, error: 'Loại hóa đơn không hợp lệ' };
  }

  const email = typeof value.email === 'string' ? value.email.trim() : '';
  const addressValue = type === 'company' ? value.company_address : value.personal_address;
  const address = typeof addressValue === 'string' ? addressValue.trim() : '';
  const invoice = {
    type,
    taxCode: typeof value.tax_code === 'string' ? value.tax_code.trim() || null : null,
    companyName: type === 'company' && typeof value.company_name === 'string'
      ? value.company_name.trim()
      : null,
    fullName: type === 'personal' && typeof value.personal_name === 'string'
      ? value.personal_name.trim()
      : null,
    idCardNumber: type === 'personal' && typeof value.cccd === 'string'
      ? value.cccd.trim() || null
      : null,
    phoneNumber: type === 'personal' && typeof value.phone === 'string'
      ? value.phone.trim()
      : null,
    email,
    address,
  };

  if (!invoice.email || !invoice.address) {
    return { invoice: null, error: 'Vui lòng nhập email và địa chỉ nhận hóa đơn' };
  }
  if (type === 'company' && (!invoice.taxCode || !invoice.companyName)) {
    return { invoice: null, error: 'Vui lòng nhập mã số thuế và tên công ty' };
  }
  if (type === 'personal' && (!invoice.fullName || !invoice.phoneNumber)) {
    return { invoice: null, error: 'Vui lòng nhập họ tên và số điện thoại trên hóa đơn' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoice.email)) {
    return { invoice: null, error: 'Email nhận hóa đơn không hợp lệ' };
  }

  const limitedFields = [
    ['Mã số thuế', invoice.taxCode, 50],
    ['Tên công ty', invoice.companyName, 255],
    ['Họ tên', invoice.fullName, 150],
    ['Số CCCD', invoice.idCardNumber, 20],
    ['Số điện thoại', invoice.phoneNumber, 15],
    ['Email', invoice.email, 150],
  ];
  const oversizedField = limitedFields.find(([, field, maximum]) => field && field.length > maximum);
  if (oversizedField) {
    return {
      invoice: null,
      error: `${oversizedField[0]} không được vượt quá ${oversizedField[2]} ký tự`,
    };
  }

  return { invoice, error: null };
};

const formatInvoiceForModal = (row) => ({
  type: row.invoice_type,
  tax_code: row.tax_code || '',
  company_name: row.company_name || '',
  company_address: row.invoice_type === 'company' ? row.address : '',
  personal_name: row.full_name || '',
  cccd: row.id_card_number || '',
  phone: row.phone_number || '',
  personal_address: row.invoice_type === 'personal' ? row.address : '',
  email: row.email,
});

const saveOrderInvoice = async (client, orderId, accountId, invoice) => {
  const result = await client.query(
    `INSERT INTO tbl_orderinvoice (
      order_id, account_id, invoice_type, tax_code, company_name,
      full_name, id_card_number, phone_number, email, address
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (order_id) DO UPDATE SET
      account_id = EXCLUDED.account_id,
      invoice_type = EXCLUDED.invoice_type,
      tax_code = EXCLUDED.tax_code,
      company_name = EXCLUDED.company_name,
      full_name = EXCLUDED.full_name,
      id_card_number = EXCLUDED.id_card_number,
      phone_number = EXCLUDED.phone_number,
      email = EXCLUDED.email,
      address = EXCLUDED.address,
      updated_at = CURRENT_TIMESTAMP
    RETURNING invoice_type, tax_code, company_name, full_name,
      id_card_number, phone_number, email, address`,
    [
      orderId,
      accountId,
      invoice.type,
      invoice.taxCode,
      invoice.companyName,
      invoice.fullName,
      invoice.idCardNumber,
      invoice.phoneNumber,
      invoice.email,
      invoice.address,
    ],
  );
  return formatInvoiceForModal(result.rows[0]);
};

module.exports = { normalizeInvoiceData, saveOrderInvoice };
