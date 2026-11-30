import { useId, useState } from "react";

export default function AdminSearchBar({
  onSearch,
  placeholder = "Nhập thông tin cần tìm...",
  label = "Tìm kiếm thông tin",
}) {
  const [searchInput, setSearchInput] = useState("");
  const inputId = useId();

  const handleSubmit = (event) => {
    event.preventDefault();
    onSearch(searchInput.trim());
  };

  return (
    <div className="card mb-3 admin-search-card">
      <div className="card-body">
        <form className="row g-2 align-items-end" onSubmit={handleSubmit}>
          <div className="col-md-10">
            <label htmlFor={inputId} className="form-label">
              {label}
            </label>
            <input
              id={inputId}
              type="search"
              className="form-control"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={placeholder}
            />
          </div>
          <div className="col-md-2 d-grid">
            <button type="submit" className="btn btn-primary">
              <i className="bx bx-search me-1" aria-hidden="true"></i>
              Tìm kiếm
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
