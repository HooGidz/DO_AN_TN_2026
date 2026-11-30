import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllProvider() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("danger");
  const { filteredItems, setSearchTerm } = useAdminSearch(providers);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  useEffect(() => {
    const loadProviders = async () => {
      try {
        const response = await fetch(`${API_URL}/api/provider`);
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            data?.message || "Không thể tải danh sách nhà cung cấp",
          );
        setProviders(Array.isArray(data) ? data : []);
      } catch (error) {
        setMessage(error.message);
      } finally {
        setLoading(false);
      }
    };

    loadProviders();
  }, []);

  const handleDelete = async (providerId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa nhà cung cấp này không?"))
      return;

    try {
      const response = await fetch(`${API_URL}/api/provider/${providerId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể xóa nhà cung cấp");
      setProviders((current) =>
        current.filter(
          (provider) =>
            String(provider.provider_id ?? provider.Provider_ID) !==
            String(providerId),
        ),
      );
      setMessageType("success");
      setMessage(data?.message || "Xóa nhà cung cấp thành công");
    } catch (error) {
      setMessageType("danger");
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý nhà cung cấp</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-provider" className="btn btn-primary">
            Thêm mới
          </Link>
        </div>
      </div>

      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên, địa chỉ, số điện thoại hoặc email..."
      />

      {message && (
        <div className={`alert alert-${messageType}`} role="alert">
          {message}
        </div>
      )}

      <div className="card table-responsive text-nowrap">
        <table className="table text-center">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên nhà cung cấp</th>
              <th>Địa chỉ</th>
              <th>Số điện thoại</th>
              <th>Email</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {loading ? (
              <tr>
                <td colSpan="7" className="text-center">
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : providers.length === 0 ? (
              <tr>
                <td colSpan="7" className="text-center">
                  Chưa có nhà cung cấp.
                </td>
              </tr>
            ) : (
              pageItems.map((provider, index) => {
                const providerId = provider.provider_id ?? provider.Provider_ID;
                const name = provider.providername ?? provider.ProviderName;
                const isActive = provider.status ?? provider.Status;

                return (
                  <tr key={providerId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <strong>{name}</strong>
                    </td>
                    <td>
                      {provider.address ?? provider.Address ?? (
                        <span className="text-muted">Chưa có</span>
                      )}
                    </td>
                    <td>
                      {provider.phone ?? provider.Phone ?? (
                        <span className="text-muted">Chưa có</span>
                      )}
                    </td>
                    <td>
                      {provider.email ?? provider.Email ?? (
                        <span className="text-muted">Chưa có</span>
                      )}
                    </td>
                    <td>
                      {isActive === true || isActive == 1 ? (
                        <span className="badge bg-label-primary">Hợp tác</span>
                      ) : (
                        <span className="badge bg-label-danger">
                          Ngừng hợp tác
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-provider/${providerId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(providerId)}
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
        itemLabel="nhà cung cấp"
      />
    </div>
  );
}
