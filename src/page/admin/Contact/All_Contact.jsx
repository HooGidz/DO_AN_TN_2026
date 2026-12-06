import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllContact() {
  const [contacts, setContacts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(contacts);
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
    fetch(`${API_URL}/api/contact`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách liên hệ");
        if (active) setContacts(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (contactId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa liên hệ này không?")) return;
    try {
      const response = await fetch(`${API_URL}/api/contact/${contactId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Xóa liên hệ thất bại");
      setContacts((current) =>
        current.filter(
          (contact) =>
            String(contact.contact_id ?? contact.Contact_ID) !==
            String(contactId),
        ),
      );
      setMessage(result?.message || "Xóa liên hệ thành công");
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý liên hệ</h1>
        <PageSizeSelector pageSize={pageSize} onChange={handlePageSizeChange} />
      </div>

      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm họ tên, nội dung hoặc trạng thái liên hệ..."
      />

      {/* Thông báo lỗi nếu có */}
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      <div className="card table-responsive text-nowrap">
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
              <tr>
                <td colSpan="6" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : contacts.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center">
                  Chưa có liên hệ nào.
                </td>
              </tr>
            ) : (
              pageItems.map((contact, index) => {
                const contactId = contact.contact_id ?? contact.Contact_ID;
                const name = contact.name ?? contact.Name;
                const isRead =
                  (contact.isread ?? contact.IsRead) === true ||
                  Number(contact.isread ?? contact.IsRead) === 1;
                return (
                  <tr key={contactId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <strong>{name || "—"}</strong>
                    </td>
                    <td
                      className="text-start"
                      style={{ maxWidth: "360px", whiteSpace: "normal" }}
                    >
                      {contact.message ?? contact.Message ?? "—"}
                    </td>
                    <td>
                      <span
                        className={`badge ${isRead ? "bg-label-success" : "bg-label-warning"}`}
                      >
                        {isRead ? "Đã đọc" : "Chưa đọc"}
                      </span>
                    </td>
                    <td>
                      {contact.createddate
                        ? new Date(contact.createddate).toLocaleString("vi-VN")
                        : "—"}
                    </td>
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-contact/${contactId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Xem
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(contactId)}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <PaginationFooter
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        pageSize={pageSize}
        total={filteredItems.length}
        itemLabel="liên hệ"
      />
    </div>
  );
}
