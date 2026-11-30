export const normalizeOrderStatus = (status) =>
  String(status || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");

export const getOrderStatusBadgeClass = (status) => {
  const normalized = normalizeOrderStatus(status);
  if (["hoan thanh", "completed"].includes(normalized))
    return "bg-label-success";
  if (["da huy", "canceled", "cancelled"].includes(normalized))
    return "bg-label-danger";
  if (
    ["dang giao hang", "hoan hang", "da hoan hang", "returned"].includes(
      normalized,
    )
  )
    return "bg-label-info";
  if (
    [
      "da xac nhan",
      "dang chuan bi hang",
      "dang xu ly",
      "dang dong goi",
      "processing",
    ].includes(normalized)
  )
    return "bg-label-primary";
  return "bg-label-warning";
};
