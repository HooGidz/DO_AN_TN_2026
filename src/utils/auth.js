import Cookies from "js-cookie";

export const getUserToken = () =>
  Cookies.get("userToken") ||
  localStorage.getItem("userToken") ||
  localStorage.getItem("hogi_user_token") ||
  "";

export const getUserAuthHeaders = (headers = {}) => {
  const token = getUserToken();
  return token ? { ...headers, Authorization: `Bearer ${token}` } : headers;
};

export const clearUserAuth = () => {
  Cookies.remove("userToken", { path: "/" });
  Cookies.remove("hogi_user", { path: "/" });
  localStorage.removeItem("userToken");
  localStorage.removeItem("hogi_user_token");
  localStorage.removeItem("hogi_user");
};
