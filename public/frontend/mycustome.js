(function initializeHOOGICustom(global) {
  let apiUrl = "http://localhost:5000";
  // const popularSearches = ['Kem chống nắng', 'Tẩy trang', 'Sữa rửa mặt', 'Tẩy tế bào chết', 'Bioderma', "Kiehl's", 'Bagsmart'];
  const fallbackBanners = [
    "/backend/public/media/banners/unilever-sub-banner-home-desktop-427x140.jpg",
    "/backend/public/media/banners/loreal-cpd-sub-banner-home-desktop-427x140.jpg",
    "/backend/public/media/banners/sunplay-sub-banner-home-desktop-427x140-13032026_img_427x140.jpg",
  ];
  function setHome2ApiUrl(url) {
    if (url) apiUrl = url.replace(/\/+$/, "");
  }

  function normalizeHomeData(data) {
    return {
      categories: Array.isArray(data?.categories) ? data.categories : [],
      allCategories: Array.isArray(data?.allCategories)
        ? data.allCategories
        : [],
      banners: Array.isArray(data?.banners) ? data.banners : [],
      hotProducts: Array.isArray(data?.hotProducts) ? data.hotProducts : [],
      products: Array.isArray(data?.products) ? data.products : [],
      latestProducts: Array.isArray(data?.latestProducts)
        ? data.latestProducts
        : [],
      topRatedProducts: Array.isArray(data?.topRatedProducts)
        ? data.topRatedProducts
        : [],
      reviewProducts: Array.isArray(data?.reviewProducts)
        ? data.reviewProducts
        : [],
      featuredBrands: Array.isArray(data?.featuredBrands)
        ? data.featuredBrands
        : [],
      imageBrands: Array.isArray(data?.imageBrands) ? data.imageBrands : [],
      brands: Array.isArray(data?.brands) ? data.brands : [],
      blogs: Array.isArray(data?.blogs) ? data.blogs : [],
      clinicServices: Array.isArray(data?.clinicServices)
        ? data.clinicServices
        : [],
    };
  }

  function home2ImageUrl(image, folder = "products") {
    if (!image) return "";
    if (/^(https?:)?\/\//i.test(image)) return image;
    const path = image.startsWith("public/") ? `/${image.slice(7)}` : image;
    if (path.startsWith("/media/")) return `${apiUrl}${path}`;
    if (path.startsWith("/uploads/"))
      return `${apiUrl}${path.replace("/uploads/", "/media/")}`;
    if (path.startsWith("/frontend/")) return path;
    if (path.startsWith("/")) return path;
    return `${apiUrl}/media/${folder}/${path}`;
  }

  function formatHome2Price(value) {
    const amount = Number(value);
    return Number.isFinite(amount)
      ? `${new Intl.NumberFormat("vi-VN").format(amount)} đ`
      : "Liên hệ";
  }

  function productDiscount(product) {
    const price = Number(product.Price ?? product.price);
    const sale = Number(product.PriceSale ?? product.pricesale);
    if (!price || !sale || sale >= price) return null;
    return Math.round((1 - sale / price) * 100);
  }

  function addHome2CartItem(product) {
    const current = JSON.parse(
      global.localStorage.getItem("HOOGI_cart") || "[]",
    );
    if (!Array.isArray(current))
      throw new Error("Dữ liệu giỏ hàng không hợp lệ");

    const productId = product.Product_ID;
    const existing = current.find(
      (item) => String(item.product_id) === String(productId),
    );
    const next = existing
      ? current.map((item) =>
          String(item.product_id) === String(productId)
            ? { ...item, quantity: Number(item.quantity || 0) + 1 }
            : item,
        )
      : [
          ...current,
          {
            product_id: productId,
            name: product.Name,
            price: Number(product.PriceSale ?? product.Price ?? 0),
            image: product.ImageMain,
            quantity: 1,
          },
        ];

    global.localStorage.setItem("HOOGI_cart", JSON.stringify(next));
    return next.reduce((count, item) => count + Number(item.quantity || 0), 0);
  }

  global.HOOGICustom = Object.freeze({
    addHome2CartItem,
    fallbackBanners,
    formatHome2Price,
    home2ImageUrl,
    normalizeHomeData,
    productDiscount,
    setHome2ApiUrl,
  });
})(globalThis);
