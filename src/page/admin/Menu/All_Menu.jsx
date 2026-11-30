import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function MenuPage() {
  const [allMenu, setAllMenu] = useState([]);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [expandedMenus, setExpandedMenus] = useState(new Set());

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

  const handleDelete = async (menuId) => {
    const confirmed = window.confirm(
      "Bạn có chắc chắn muốn xoá menu này không?",
    );

    if (!confirmed) return;

    try {
      const response = await fetch(`${API_URL}/api/menu/${menuId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.message || "Không thể xoá menu");
      setAllMenu((menus) =>
        menus.filter((menu) => (menu.menu_id ?? menu.Menu_ID) !== menuId),
      );
      setMessage("Xoá menu thành công");
    } catch (error) {
      setMessage(error.message);
    }
  };

  const menuTree = useMemo(() => {
    const childrenByParent = new Map();
    const getMenuId = (menu) => menu.menu_id ?? menu.Menu_ID;
    const getParentId = (menu) =>
      menu.parent_id ?? menu.parentid ?? menu.Parent_ID ?? menu.ParentID;
    const sortMenus = (menus) =>
      menus.sort((first, second) => {
        const positionDifference =
          Number(first.position ?? first.Position ?? 0) -
          Number(second.position ?? second.Position ?? 0);
        return (
          positionDifference ||
          Number(getMenuId(first)) - Number(getMenuId(second))
        );
      });

    allMenu.forEach((menu) => {
      const parentId = getParentId(menu);
      const key =
        parentId === null ||
        parentId === undefined ||
        parentId === 0 ||
        parentId === "0"
          ? "root"
          : String(parentId);
      const children = childrenByParent.get(key) || [];
      children.push(menu);
      childrenByParent.set(key, children);
    });

    childrenByParent.forEach(sortMenus);
    return { childrenByParent, getMenuId };
  }, [allMenu]);

  const {
    filteredItems: matchedMenus,
    searchTerm,
    setSearchTerm,
  } = useAdminSearch(allMenu);
  const visibleMenuRows = useMemo(() => {
    if (searchTerm) return matchedMenus.map((menu) => ({ menu, level: 0 }));

    const flattenMenus = (menus, level = 0) =>
      menus.flatMap((menu) => {
        const menuId = menuTree.getMenuId(menu);
        const children = menuTree.childrenByParent.get(String(menuId)) || [];
        return [
          { menu, level },
          ...(expandedMenus.has(String(menuId))
            ? flattenMenus(children, level + 1)
            : []),
        ];
      });

    return flattenMenus(menuTree.childrenByParent.get("root") || []);
  }, [expandedMenus, matchedMenus, menuTree, searchTerm]);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(visibleMenuRows);

  const toggleMenu = (menuId) => {
    setExpandedMenus((current) => {
      const next = new Set(current);
      const key = String(menuId);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý thanh menu</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-menu" className="btn btn-primary">
            Thêm mới
          </Link>
        </div>
      </div>

      <AdminSearchBar
        onSearch={(query) => {
          setSearchTerm(query);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên menu, mô tả hoặc vị trí..."
      />

      {/* Thông báo */}
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}

      {/* Danh sách menu */}
      <div className="card table-responsive text-nowrap">
        <table className="table text-center">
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
            ) : (
              pageItems.map(({ menu, level }, index) => {
                const menuId = menuTree.getMenuId(menu);
                const children = searchTerm
                  ? []
                  : menuTree.childrenByParent.get(String(menuId)) || [];
                const isExpanded = expandedMenus.has(String(menuId));
                const name = menu.name ?? menu.Name;
                const isActive = menu.isactive ?? menu.IsActive;
                return (
                  <tr key={menuId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      <div
                        className="d-flex align-items-center"
                        style={{ paddingLeft: `${level * 28}px` }}
                      >
                        {children.length > 0 ? (
                          <button
                            type="button"
                            className="btn p-0 me-2"
                            style={{
                              width: "30px",
                              height: "30px",
                              fontSize: "1.25rem",
                            }}
                            onClick={() => toggleMenu(menuId)}
                            aria-label={
                              isExpanded ? `Thu gọn ${name}` : `Mở rộng ${name}`
                            }
                          >
                            <i
                              className={`bx ${isExpanded ? "bx-chevron-down" : "bx-chevron-right"}`}
                            ></i>
                          </button>
                        ) : (
                          <span style={{ width: "24px" }} />
                        )}
                        {level > 0 && (
                          <span className="me-2" aria-hidden="true">
                            &#8226;
                          </span>
                        )}
                        <i className="fab fa-angular fa-lg text-danger me-2"></i>
                        <strong>{name}</strong>
                      </div>
                    </td>
                    <td>{menu.description ?? menu.Description}</td>
                    <td>{menu.position ?? menu.Position}</td>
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
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-menu/${menuId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(menuId)}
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
        total={visibleMenuRows.length}
        itemLabel="mục menu"
      />
    </div>
  );
}
