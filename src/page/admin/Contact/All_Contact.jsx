import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function AllContact() {
  const [contacts, setContacts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/contact`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách liên hệ');
        if (active) setContacts(Array.isArray(data) ? data : []);
      })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  const handleDelete = async (contactId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa liên hệ này không?')) return;
    try {
      const response = await fetch(`${API_URL}/api/contact/${contactId}`, { method: 'DELETE' });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Xóa liên hệ thất bại');
      setContacts((current) => current.filter((contact) => String(contact.contact_id ?? contact.Contact_ID) !== String(contactId)));
      setMessage(result?.message || 'Xóa liên hệ thành công');
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý liên hệ</h1>
      </div>

      {/* Thông báo lỗi nếu có */}
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      <div className="table-responsive text-nowrap">
        <table className="table text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>Họ tên</th>
              <th>Nội dung</th>
              <th>Trạng thái</th>
              <th>Ngày gửi</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {isLoading ? (
              <tr><td colSpan="6" className="text-center">Đang tải dữ liệu...</td></tr>
            ) : contacts.length === 0 ? (
              <tr><td colSpan="6" className="text-center">Chưa có liên hệ nào.</td></tr>
            ) : contacts.map((contact, index) => {
                const contactId = contact.contact_id ?? contact.Contact_ID;
                const name = contact.name ?? contact.Name;
                const isRead = (contact.isread ?? contact.IsRead) === true || Number(contact.isread ?? contact.IsRead) === 1;
                return (
                  <tr key={contactId}>
                    <td>{index + 1}</td>
                    <td><strong>{name || '—'}</strong></td>
                    <td className="text-start" style={{ maxWidth: '360px', whiteSpace: 'normal' }}>{contact.message ?? contact.Message ?? '—'}</td>
                    <td>
                      <span className={`badge ${isRead ? 'bg-label-success' : 'bg-label-warning'}`}>{isRead ? 'Đã đọc' : 'Chưa đọc'}</span>
                    </td>
                    <td>{contact.createddate ? new Date(contact.createddate).toLocaleString('vi-VN') : '—'}</td>
                    <td>
                      <div className="dropdown">
                        <button type="button" className="btn p-0 dropdown-toggle hide-arrow" data-bs-toggle="dropdown" aria-label={`Thao tác với liên hệ ${name}`}>
                          <i className="bx bx-dots-vertical-rounded"></i>
                        </button>
                        <div className="dropdown-menu">
                          <Link to={`/admin/edit-contact/${contactId}`} className="dropdown-item">
                            <i className="bx bx-edit-alt me-1"></i> Sửa
                          </Link>
                          <button type="button" className="dropdown-item" onClick={() => handleDelete(contactId)}>
                            <i className="bx bx-trash me-1"></i> Xoá
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}