import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaSearch, FaSlidersH, FaTimes } from 'react-icons/fa';
import api from '../api/client';
import Loading from '../components/Loading';
import ProductCard from '../components/ProductCard';

const emptyFilters = {
  q: '',
  category: '',
  brand: '',
  sort: 'latest',
  minPrice: '',
  maxPrice: '',
  onSale: '',
  page: 1
};

const readFilters = (params) => ({
  q: params.get('q') || '',
  category: params.get('category') || '',
  brand: params.get('brand') || '',
  sort: params.get('sort') || 'latest',
  minPrice: params.get('minPrice') || '',
  maxPrice: params.get('maxPrice') || '',
  onSale: params.get('onSale') === '1' ? '1' : '',
  page: Number(params.get('page')) || 1
});

const categoryIdsFromValue = (value) => String(value || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

export default function ProductListPage() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => readFilters(params));
  const [searchInput, setSearchInput] = useState(() => params.get('q') || '');
  const [minPriceInput, setMinPriceInput] = useState(() => params.get('minPrice') || '');
  const [maxPriceInput, setMaxPriceInput] = useState(() => params.get('maxPrice') || '');
  const [data, setData] = useState({ items: [], total: 0 });
  const [meta, setMeta] = useState({ brands: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [listError, setListError] = useState('');
  // setParams đổi mỗi khi URL đổi; giữ qua ref để effect ghi URL chỉ chạy khi bộ lọc đổi, không ghi đè URL mới bằng bộ lọc cũ.
  const setParamsRef = useRef(setParams);
  setParamsRef.current = setParams;

  useEffect(() => {
    Promise.all([api.get('/brands'), api.get('/categories')]).then(([brands, categories]) => {
      setMeta({ brands: brands.data || [], categories: categories.data || [] });
    });
  }, []);

  useEffect(() => {
    const next = readFilters(params);
    setFilters((current) => {
      const same = Object.keys(emptyFilters).every((key) => String(current[key]) === String(next[key]));
      return same ? current : next;
    });
    setSearchInput(next.q);
    setMinPriceInput(next.minPrice);
    setMaxPriceInput(next.maxPrice);
  }, [params]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => {
        if (current.q === searchInput && current.minPrice === minPriceInput && current.maxPrice === maxPriceInput) {
          return current;
        }
        return { ...current, q: searchInput, minPrice: minPriceInput, maxPrice: maxPriceInput, page: 1 };
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, minPriceInput, maxPriceInput]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.get('/products', { params: filters })
      .then((res) => {
        if (!alive) return;
        setData(res.data);
        setListError('');
        setHasLoaded(true);
      })
      .catch((err) => {
        if (!alive) return;
        setListError(err.message || 'Không tải được danh sách sản phẩm');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    const next = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) next[key] = String(value);
    });
    const nextQuery = new URLSearchParams(next).toString();
    if (window.location.search.replace(/^\?/, '') !== nextQuery) {
      setParamsRef.current(next, { replace: true });
    }

    return () => {
      alive = false;
    };
  }, [filters]);

  const update = (key, value) => setFilters((current) => ({
    ...current,
    [key]: value,
    page: key === 'page' ? value : 1
  }));

  const clearFilters = () => {
    setSearchInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setFilters({ ...emptyFilters });
  };

  const pages = Math.max(1, Math.ceil(data.total / 12));
  const selectedCategoryIds = useMemo(() => categoryIdsFromValue(filters.category), [filters.category]);
  const selectedCategories = useMemo(() => meta.categories.filter(
    (item) => selectedCategoryIds.includes(String(item.id))
  ), [meta.categories, selectedCategoryIds]);
  const selectedBrand = meta.brands.find((item) => String(item.id) === String(filters.brand));
  const hasActiveFilters = Boolean(
    filters.q || filters.category || filters.brand || filters.minPrice || filters.maxPrice || filters.onSale || (filters.sort && filters.sort !== 'latest')
  );

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.onSale) chips.push({ key: 'onSale', label: 'Đang giảm giá' });
    if (filters.q) chips.push({ key: 'q', label: `“${filters.q}”` });
    selectedCategories.forEach((category) => chips.push({
      key: `category:${category.id}`,
      label: category.name
    }));
    if (selectedBrand) chips.push({ key: 'brand', label: selectedBrand.name });
    if (filters.minPrice) chips.push({ key: 'minPrice', label: `Từ ${Number(filters.minPrice).toLocaleString('vi-VN')}đ` });
    if (filters.maxPrice) chips.push({ key: 'maxPrice', label: `Đến ${Number(filters.maxPrice).toLocaleString('vi-VN')}đ` });
    return chips;
  }, [filters, selectedBrand, selectedCategories]);

  const toggleCategory = (categoryId) => {
    const value = String(categoryId);
    const next = selectedCategoryIds.includes(value)
      ? selectedCategoryIds.filter((id) => id !== value)
      : [...selectedCategoryIds, value];
    update('category', next.join(','));
  };

  const removeChip = (key) => {
    if (key.startsWith('category:')) {
      toggleCategory(key.split(':')[1]);
      return;
    }
    if (key === 'q') setSearchInput('');
    if (key === 'minPrice') setMinPriceInput('');
    if (key === 'maxPrice') setMaxPriceInput('');
    if (key === 'sort') update('sort', 'latest');
    else update(key, '');
  };

  const title = selectedCategories.length === 1 ? selectedCategories[0].name : filters.onSale ? 'Sản phẩm đang giảm giá' : 'Tất cả sản phẩm';
  const subtitle = selectedCategories.length > 1
    ? `Đang hiển thị sản phẩm thuộc ${selectedCategories.length} danh mục đã chọn.`
    : selectedCategories.length === 1
      ? `Sản phẩm thuộc danh mục ${selectedCategories[0].name}.`
    : 'Tìm theo tên, lọc danh mục, thương hiệu và khoảng giá phù hợp.';

  return (
    <section className="section shop-page">
      <div className="shop-hero">
        <div className="shop-hero-copy">
          <span className="section-kicker">Cửa hàng</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="shop-hero-stat">
          <strong>{data.total}</strong>
          <span>sản phẩm</span>
        </div>
      </div>

      {meta.categories.length > 0 && (
        <div className="shop-category-pills" role="group" aria-label="Lọc theo một hoặc nhiều danh mục">
          <button
            type="button"
            className={`shop-pill${selectedCategoryIds.length === 0 && !filters.onSale ? ' active' : ''}`}
            aria-pressed={selectedCategoryIds.length === 0 && !filters.onSale}
            onClick={() => setFilters((current) => ({ ...current, category: '', onSale: '', page: 1 }))}
          >
            Tất cả
          </button>
          <button
            type="button"
            className={`shop-pill${filters.onSale ? ' active' : ''}`}
            aria-pressed={Boolean(filters.onSale)}
            onClick={() => update('onSale', filters.onSale ? '' : '1')}
          >
            Đang giảm giá
          </button>
          {meta.categories.map((category) => (
            <button
              type="button"
              key={category.id}
              className={`shop-pill${selectedCategoryIds.includes(String(category.id)) ? ' active' : ''}`}
              aria-pressed={selectedCategoryIds.includes(String(category.id))}
              onClick={() => toggleCategory(category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}

      <div className="shop-layout">
        <aside className="filters">
          <div className="filter-heading">
            <strong>
              <FaSlidersH aria-hidden="true" />
              Bộ lọc
            </strong>
            {hasActiveFilters && (
              <button type="button" className="filter-clear" onClick={clearFilters}>
                Xóa lọc
              </button>
            )}
          </div>

          <label className="filter-field">
            <span>Tìm kiếm</span>
            <div className="filter-search">
              <FaSearch />
              <input
                placeholder="Tên sản phẩm..."
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
          </label>

          <label className="filter-field">
            <span>Thương hiệu</span>
            <select value={filters.brand} onChange={(event) => update('brand', event.target.value)}>
              <option value="">Tất cả thương hiệu</option>
              {meta.brands.map((brand) => (
                <option value={brand.id} key={brand.id}>{brand.name}</option>
              ))}
            </select>
          </label>

          <div className="filter-price-block">
            <span className="filter-price-label">Khoảng giá</span>
            <div className="filter-price-row">
              <label className="filter-field">
                <span className="visually-hidden">Giá từ</span>
                <input
                  type="number"
                  min="0"
                  placeholder="Từ"
                  value={minPriceInput}
                  onChange={(event) => setMinPriceInput(event.target.value)}
                />
              </label>
              <span className="filter-price-sep" aria-hidden="true">–</span>
              <label className="filter-field">
                <span className="visually-hidden">Giá đến</span>
                <input
                  type="number"
                  min="0"
                  placeholder="Đến"
                  value={maxPriceInput}
                  onChange={(event) => setMaxPriceInput(event.target.value)}
                />
              </label>
            </div>
          </div>
        </aside>

        <div className={`shop-results${loading && hasLoaded ? ' is-refreshing' : ''}`}>
          <div className="shop-toolbar">
            <div className="shop-toolbar-meta">
              {loading ? (
                <span>Đang tải...</span>
              ) : (
                <span>
                  Hiển thị <strong>{data.items.length}</strong> / {data.total} sản phẩm
                </span>
              )}
            </div>
            <label className="shop-sort">
              <span>Sắp xếp</span>
              <select value={filters.sort} onChange={(event) => update('sort', event.target.value)}>
                <option value="latest">Mới nhất</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
              </select>
            </label>
          </div>

          {activeChips.length > 0 && (
            <div className="filter-chips">
              {activeChips.map((chip) => (
                <button type="button" className="filter-chip-btn" key={chip.key} onClick={() => removeChip(chip.key)}>
                  {chip.label}
                  <FaTimes />
                </button>
              ))}
              <button type="button" className="filter-chip-clear" onClick={clearFilters}>
                Xóa tất cả
              </button>
            </div>
          )}

          {!hasLoaded && loading ? (
            <Loading />
          ) : listError ? (
            <div className="empty-state shop-empty">
              <h3>Không tải được sản phẩm</h3>
              <p>{listError}</p>
            </div>
          ) : data.items.length ? (
            <div className="product-grid shop-product-grid">
              {data.items.map((product) => (
                <ProductCard product={product} key={product.id} />
              ))}
            </div>
          ) : (
            <div className="empty-state shop-empty">
              <h3>Không tìm thấy sản phẩm</h3>
              <p>{filters.onSale ? 'Chưa có sản phẩm giảm giá khớp bộ lọc.' : 'Thử đổi từ khóa, danh mục hoặc khoảng giá.'}</p>
              <button type="button" className="btn primary" onClick={clearFilters}>Xóa bộ lọc</button>
            </div>
          )}

          {data.items.length > 0 && pages > 1 && (
            <div className="pagination">
              {Array.from({ length: pages }, (_, index) => (
                <button
                  className={filters.page === index + 1 ? 'active' : ''}
                  key={index}
                  type="button"
                  onClick={() => update('page', index + 1)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
