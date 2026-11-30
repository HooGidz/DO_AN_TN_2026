import { useMemo, useState } from "react";

export const PAGE_SIZE_OPTIONS = [15, 30, 50];

const normalizeSearchText = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi");

const containsSearchText = (value, query) => {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsSearchText(item, query));
  }
  if (typeof value === "object") {
    return Object.values(value).some((item) => containsSearchText(item, query));
  }
  return normalizeSearchText(value).includes(query);
};

export function useAdminSearch(items) {
  const [searchTerm, setSearchTerm] = useState("");
  const filteredItems = useMemo(() => {
    const query = normalizeSearchText(searchTerm.trim());
    return query
      ? items.filter((item) => containsSearchText(item, query))
      : items;
  }, [items, searchTerm]);

  return { filteredItems, searchTerm, setSearchTerm };
}

export function useAdminPagination(items) {
  const [requestedPage, setRequestedPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pageItems = items.slice(startIndex, startIndex + pageSize);

  const handlePageSizeChange = (event) => {
    setPageSize(Number(event.target.value));
    setRequestedPage(1);
  };

  return {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage: setRequestedPage,
    startIndex,
    totalPages,
  };
}
