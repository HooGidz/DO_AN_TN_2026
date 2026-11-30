import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllRole() {
  const [roles, setRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(roles);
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
    fetch(`${API_URL}/api/role`)
      .then(async (response) => {
        const roleData = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            roleData?.message || "Không thể tải danh sách vai trò",
          );
        if (active) {
          setRoles(Array.isArray(roleData) ? roleData : []);
        }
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

  const handleDelete = async (role) => {
    const roleId = role.role_id ?? role.Role_ID;
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa vai trò ${role.rolename ?? role.RoleName}?`,
      )
    )
      return;
    try {
      const response = await fetch(`${API_URL}/api/role/${roleId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể xóa vai trò");
      setRoles((current) =>
        current.filter(
          (item) => String(item.role_id ?? item.Role_ID) !== String(roleId),
        ),
      );
      setMessage(result?.message || "Xóa vai trò thành công");
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center gap-3 mb-3">
        <h1 className="mb-0">Quản lý vai trò</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-role" className="btn btn-primary">
            <i className="bx bx-plus me-1" aria-hidden="true"></i>Thêm vai trò
          </Link>
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên vai trò, mô tả hoặc trạng thái..."
      />
      {message && (
        <div className="alert alert-info" role="status">
          {message}
        </div>
      )}
      <div className="card table-responsive text-nowrap">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên vai trò</th>
              <th>Mô tả</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {isLoading ? (
              <tr>
                <td colSpan="5">Đang tải dữ liệu...</td>
              </tr>
            ) : roles.length === 0 ? (
              <tr>
                <td colSpan="5">Chưa có vai trò nào.</td>
              </tr>
            ) : (
              pageItems.map((role, index) => {
                const roleId = role.role_id ?? role.Role_ID;
                const roleName = role.rolename ?? role.RoleName;
                const description = role.description ?? role.Description;
                const isActive =
                  (role.isactive ??
                    role.IsActive ??
                    role.status ??
                    role.Status) === true ||
                  Number(
                    role.isactive ??
                      role.IsActive ??
                      role.status ??
                      role.Status,
                  ) === 1;
                return (
                  <tr key={roleId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <strong>{roleName}</strong>
                    </td>
                    <td>
                      {description || (
                        <span className="text-muted">Chưa có mô tả</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge ${isActive ? "bg-label-primary" : "bg-label-danger"}`}
                      >
                        {isActive ? "Hoạt động" : "Ngừng hoạt động"}
                      </span>
                    </td>
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-role/${roleId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(roleId)}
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
        itemLabel="vai trò"
      />
    </div>
  );
}
