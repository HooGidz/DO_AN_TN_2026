import { useState } from "react";

export const PAGE_SIZE_OPTIONS = [15, 30, 50];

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
