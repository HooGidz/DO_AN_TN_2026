import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function AllUser() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { filteredItems, setSearchTerm } = useAdminSearch(users);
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
    Promise.all([
      fetch(`${API_URL}/api/user`),
      fetch(`${API_URL}/api/user/roles`),
    ])
      .then(async ([usersResponse, rolesResponse]) => {
        const [userData, roleData] = await Promise.all([
          usersResponse.json().catch(() => null),
          rolesResponse.json().catch(() => null),
        ]);
        if (!usersResponse.ok)
          throw new Error(userData?.message || "Không thể tải danh sách user");
        if (!rolesResponse.ok)
          throw new Error(
            roleData?.message || "Không thể tải danh sách vai trò",
          );
        if (active) {
          setUsers(Array.isArray(userData) ? userData : []);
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

  const handleDelete = async (user) => {
    const userId = user.account_id ?? user.Account_ID;
    if (
      !window.confirm(
        `Bạn có chắc muốn xoá tài khoản ${user.username ?? user.Username}?`,
      )
    )
      return;
    try {
      const response = await fetch(`${API_URL}/api/user/${userId}`, {
        method: "DELETE",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể xoá tài khoản");
      setUsers((current) =>
        current.filter(
          (item) =>
            String(item.account_id ?? item.Account_ID) !== String(userId),
        ),
      );
      setMessage("Xoá tài khoản thành công");
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center gap-3 mb-3">
        <h1 className="mb-0">Quản lý tài khoản</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/users/create" className="btn btn-primary">
            <i className="bx bx-user-plus me-1" aria-hidden="true"></i>Thêm mới
          </Link>
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên tài khoản, họ tên hoặc vai trò..."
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
              <th>Tên tài khoản</th>
              <th>Tên đầy đủ</th>
              <th>Giới tính</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {isLoading ? (
              <tr>
                <td colSpan="7">Đang tải dữ liệu...</td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan="7">Chưa có tài khoản nào.</td>
              </tr>
            ) : (
              pageItems.map((user, index) => {
                const userId = user.account_id ?? user.Account_ID;
                const roleId = user.role_id ?? user.Role_ID;
                const role = roles.find(
                  (item) => String(item.role_id) === String(roleId),
                );
                const isActive =
                  (user.isactive ?? user.IsActive) === true ||
                  Number(user.isactive ?? user.IsActive) === 1;
                const avatar = user.avatar ?? user.Avatar;
                const gender = user.gender ?? user.Gender;
                return (
                  <tr key={userId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <div className="d-flex align-items-center justify-content-center gap-2">
                        {avatar && (
                          <img
                            src={`${API_URL}${avatar}`}
                            alt=""
                            width="36"
                            height="36"
                            className="rounded-circle"
                            style={{ objectFit: "cover" }}
                          />
                        )}
                        <strong>{user.username ?? user.Username}</strong>
                      </div>
                    </td>
                    <td>{user.fullname ?? user.FullName}</td>
                    <td>{gender || "—"}</td>
                    <td>
                      {role?.rolename ??
                        role?.RoleName ??
                        (Number(roleId) === 1 ? "Admin" : "User")}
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
                          to={`/admin/users/${userId}/edit`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(user)}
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
        itemLabel="tài khoản"
      />
    </div>
  );
}
