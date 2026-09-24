import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function MenuPage() {
  const [allMenu, setAllMenu] = useState([]);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadMenus = async () => {
      try {
        const response = await fetch(`${API_URL}/api/menu`);

        if (!response.ok) {
          throw new Error("Không thể tải danh sách menu");
        }

        const menus = await response.json();
        setAllMenu(Array.isArray(menus) ? menus : []);
      } catch (error) {
        setMessage(error.message);
      } finally {
        setIsLoading(false);
      }
    };

    loadMenus();
  }, []);

  const handleDelete = (menuId) => {
    const confirmed = window.confirm(
      "Bạn có chắc chắn muốn xoá menu này không?"
    );

    if (!confirmed) return;

    // Sau này có thể gọi API DELETE ở đây
    window.location.assign(`/admin/delete-menu/${menuId}`);
  };

  return (
    <div className="p-3">
      <h1>Quản lý thanh menu</h1>

      {/* Nút thêm mới */}
      <Link href="/admin/create-menu">
        <button type="button" className="btn btn-primary">
          Thêm mới
        </button>
      </Link>

      {/* Thông báo */}
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      {/* Danh sách menu */}
      <div className="table-responsive text-nowrap">
        <table className="table">
          <thead>
            <tr>
              <th>STT</th>
              <th>Tên menu</th>
              <th>Mô tả</th>
              <th>Vị trí</th>
              <th>Trạng thái</th>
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
            ) : allMenu.length === 0 ? (
              <tr>
                <td colSpan="6" className="text-center">
                  Chưa có dữ liệu menu.
                </td>
              </tr>
            ) : allMenu.map((menu, index) => {
              const menuId = menu.menu_id ?? menu.Menu_ID;
              const name = menu.name ?? menu.Name;
              const description = menu.description ?? menu.Description;
              const position = menu.position ?? menu.Position;
              const isActive = menu.isactive ?? menu.IsActive;

              return (
              <tr key={menuId}>
                {/* STT */}
                <td>{index + 1}</td>

                {/* Tên menu */}
                <td>
                  <i className="fab fa-angular fa-lg text-danger me-3"></i>

                  <strong>{name}</strong>
                </td>

                {/* Mô tả */}
                <td>{description}</td>

                {/* Vị trí */}
                <td>{position}</td>

                {/* Trạng thái */}
                <td>
                  {isActive == 1 || isActive === true ? (
                    <span className="badge bg-label-primary me-1">
                      Hoạt động
                    </span>
                  ) : (
                    <span className="badge bg-label-danger me-1">
                      Ngừng hoạt động
                    </span>
                  )}
                </td>

                {/* Thao tác */}
                <td>
                  <div className="dropdown">
                    <button
                      type="button"
                      className="btn p-0 dropdown-toggle hide-arrow"
                      data-bs-toggle="dropdown"
                    >
                      <i className="bx bx-dots-vertical-rounded"></i>
                    </button>

                    <div className="dropdown-menu">
                      {/* Sửa */}
                      <Link
                        to={`/admin/edit-menu/${menuId}`}
                        className="dropdown-item"
                      >
                        <i className="bx bx-edit-alt me-1"></i>
                        Sửa
                      </Link>

                      {/* Xóa */}
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => handleDelete(menuId)}
                      >
                        <i className="bx bx-trash me-1"></i>
                        Xoá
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

