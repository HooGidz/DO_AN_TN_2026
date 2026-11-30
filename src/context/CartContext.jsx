import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import Cookies from "js-cookie";

const CartContext = createContext(null);
const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

// The hook is intentionally colocated so consumers share the provider's context.
// eslint-disable-next-line react-refresh/only-export-components
export const useCart = () => useContext(CartContext);

const getHeaders = () => {
  const headers = { "Content-Type": "application/json" };
  const token = Cookies.get("userToken") || localStorage.getItem("userToken");
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
};

// LocalStorage helpers for guest cart
const getGuestCart = () => {
  try {
    const local = localStorage.getItem("HOOGI_cart");
    return local ? JSON.parse(local) : [];
  } catch {
    return [];
  }
};

const saveGuestCart = (items) => {
  localStorage.setItem("HOOGI_cart", JSON.stringify(items));
};

const calcGuestTotals = (items) => {
  const totalCount = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0,
  );
  const totalPrice = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0,
  );
  return { totalCount, totalPrice };
};

const applyCartResponse = (
  data,
  setCartItems,
  setTotalCount,
  setTotalPrice,
) => {
  if (!data.success || !data.cart) return false;
  setCartItems(data.cart.items || []);
  setTotalCount(Number(data.totalCount) || 0);
  setTotalPrice(Number(data.totalPrice) || 0);
  return data.cart;
};

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState([]);
  const [totalPrice, setTotalPrice] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [cartId, setCartId] = useState(() =>
    localStorage.getItem("HOOGI_cart_id"),
  );
  const [user, setUser] = useState(() => {
    try {
      const stored =
        Cookies.get("HOOGI_user") || localStorage.getItem("HOOGI_user");
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const logout = useCallback(() => {
    Cookies.remove("userToken", { path: "/" });
    Cookies.remove("HOOGI_user", { path: "/" });
    localStorage.removeItem("userToken");
    localStorage.removeItem("HOOGI_user");
    localStorage.removeItem("HOOGI_user_token");
    localStorage.removeItem("HOOGI_cart_id");
    localStorage.removeItem("HOOGI_cart");
    setUser(null);
    setCartItems([]);
    setTotalCount(0);
    setTotalPrice(0);
    setCartId(null);
    window.location.href = "/";
  }, []);

  const mergeCart = async (guestItems) => {
    try {
      const response = await fetch(`${API_URL}/api/cart/merge`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ items: guestItems }),
      });
      const data = await response.json();
      const cart = applyCartResponse(
        data,
        setCartItems,
        setTotalCount,
        setTotalPrice,
      );
      if (cart?.id) {
        localStorage.setItem("HOOGI_cart_id", String(cart.id));
        setCartId(String(cart.id));
      }
      localStorage.removeItem("HOOGI_cart");
      return Boolean(cart);
    } catch (error) {
      console.error("Lỗi gộp giỏ hàng:", error);
      return false;
    }
  };

  const fetchCart = useCallback(async () => {
    setLoading(true);
    try {
      const token =
        Cookies.get("userToken") || localStorage.getItem("userToken");
      if (!token) {
        // Guest mode
        const guestItems = getGuestCart();
        setCartItems(guestItems);
        const totals = calcGuestTotals(guestItems);
        setTotalCount(totals.totalCount);
        setTotalPrice(totals.totalPrice);
        setLoading(false);
        return;
      }

      // Logged in mode
      const url = new URL(`${API_URL}/api/cart`);
      if (cartId) url.searchParams.set("cart_id", cartId);
      const response = await fetch(url, {
        headers: {
          ...getHeaders(),
          ...(cartId ? { "x-cart-id": cartId } : {}),
        },
      });
      const data = await response.json();
      const cart = applyCartResponse(
        data,
        setCartItems,
        setTotalCount,
        setTotalPrice,
      );
      if (cart?.id && !cartId) {
        localStorage.setItem("HOOGI_cart_id", String(cart.id));
        setCartId(String(cart.id));
      }
    } catch (error) {
      console.error("Lỗi lấy giỏ hàng:", error);
    } finally {
      setLoading(false);
    }
  }, [cartId]);

  const checkAuth = useCallback(async () => {
    const token = Cookies.get("userToken");
    if (
      !token &&
      (localStorage.getItem("userToken") || localStorage.getItem("HOOGI_user"))
    ) {
      logout();
      return;
    }

    if (token) {
      try {
        const response = await fetch(`${API_URL}/api/user-auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          logout();
          return;
        }
        const data = await response.json();
        if (data?.user) {
          const currentUser = {
            ...data.user,
            avatar_url: data.user.avatar_url || data.user.avatar || "",
          };
          setUser(currentUser);
          Cookies.set("HOOGI_user", JSON.stringify(currentUser), {
            expires: 24 / 24,
            path: "/",
            sameSite: "Lax",
          });
        } else {
          logout();
          return;
        }
      } catch (error) {
        console.error("Auth check failed:", error);
        logout();
        return;
      }
    } else {
      setUser(null);
    }
    fetchCart();
  }, [fetchCart, logout]);

  useEffect(() => {
    const timer = setTimeout(checkAuth, 0);
    return () => clearTimeout(timer);
  }, [checkAuth]);

  const [lastAddedItem, setLastAddedItem] = useState(null);

  const closeAddToCartPopup = () => setLastAddedItem(null);

  const addToCart = async (product, quantity = 1, options = {}) => {
    try {
      const response = await fetch(`${API_URL}/api/cart/add`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          product_id: product.product_id || product.Product_ID || product.id,
          quantity,
          guest_cart_id: cartId,
        }),
      });
      const data = await response.json();
      const cart = applyCartResponse(
        data,
        setCartItems,
        setTotalCount,
        setTotalPrice,
      );
      if (cart?.id && !cartId) {
        localStorage.setItem("HOOGI_cart_id", String(cart.id));
        setCartId(String(cart.id));
      }
      if (cart && !options.suppressNotification) {
        setLastAddedItem({ product, quantity });
      }
      return Boolean(cart);
    } catch (error) {
      (mergeCart, console.error("Lỗi thêm giỏ hàng:", error));
      return false;
    }
  };

  const updateQuantity = async (productId, quantity) => {
    try {
      const response = await fetch(`${API_URL}/api/cart/update`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({
          product_id: productId,
          quantity,
          cart_id: cartId,
        }),
      });
      const data = await response.json();
      applyCartResponse(data, setCartItems, setTotalCount, setTotalPrice);
    } catch (error) {
      console.error("Lỗi cập nhật số lượng:", error);
    }
  };

  const removeFromCart = async (productId) => {
    try {
      const url = new URL(`${API_URL}/api/cart/remove/${productId}`);
      if (cartId) url.searchParams.set("cart_id", cartId);
      const response = await fetch(url, {
        method: "DELETE",
        headers: getHeaders(),
      });
      const data = await response.json();
      applyCartResponse(data, setCartItems, setTotalCount, setTotalPrice);
    } catch (error) {
      console.error("Lỗi xóa sản phẩm:", error);
    }
  };

  const clearCart = async () => {
    try {
      const response = await fetch(`${API_URL}/api/cart/clear`, {
        method: "DELETE",
        headers: getHeaders(),
        body: JSON.stringify({ cart_id: cartId }),
      });
      const data = await response.json();
      if (data.success) {
        setCartItems([]);
        setTotalCount(0);
        setTotalPrice(0);
      }
    } catch (error) {
      console.error("Lỗi xóa toàn bộ giỏ hàng:", error);
    }
  };

  return (
    <CartContext.Provider
      value={{
        cartItems,
        totalPrice,
        totalCount,
        loading,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        fetchCart,
        lastAddedItem,
        closeAddToCartPopup,
        user,
        setUser,
        logout,
        checkAuth,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};
