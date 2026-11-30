import { clearUserAuth, getUserToken } from "./auth";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export const changePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
  const token = getUserToken();
  if (!token) {
    throw new Error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
  }

  const response = await fetch(`${API_URL}/api/user/change-password`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
  });
  const result = await response.json().catch(() => null);

  if (response.status === 401 || response.status === 403) {
    clearUserAuth();
  }
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || "Không thể cập nhật mật khẩu");
  }

  return result;
};
