import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import api, { imageUrl } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money } from '../../utils/format';
import { batchStatus, formatExpiry } from '../../utils/expiry';
import { searchProducts } from '../cart';
import { Empty, ErrorNote, Segmented, todayVN, useLoad } from '../ui';

const FILTERS = ['EXPIRED', 'BLOCKED', 'NEAR_EXPIRY'];
const ADVICE = {
  EXPIRED: 'Lấy xuống khỏi kệ, quầy không bán được lô đã hết hạn.',
  BLOCKED: 'Chỉ còn bán tại quầy, nhớ báo khách hạn còn ngắn.',
  NEAR_EXPIRY: 'Đưa ra trước kệ để bán trước.'
};
const blank = { lot_number: '', manufactured_date: '', expiry_date: '', quantity: '' };

function ReceiveForm({ product, unitIndex, onUnit, onSaved }) {
  const { toast } = useUiFeedback();
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const unit = product.units[unitIndex] || product.units[0];
  const base = (Number(form.quantity) || 0) * unit.factor;
  const needsDates = Number(product.track_expiry ?? 1) === 1;
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api.post('/batches', { ...form, product_id: product.id, quantity: base });
      toast(`Đã nhập ${base} vào lô ${form.lot_number}`);
      setForm(blank);
      onSaved();
    } catch (err) {
      toast(err.message || 'Không nhập được lô', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="pos-form grid" onSubmit={save}>
      {product.units.length > 1 && (
        <label>Đơn vị nhập
          <select value={unitIndex} onChange={(e) => onUnit(Number(e.target.value))}>
            {product.units.map((u, i) => <option key={u.id ?? 0} value={i}>{u.name}{u.factor > 1 && ` (${u.factor})`}</option>)}
          </select>
        </label>
      )}
      <label>Số lượng<input type="number" min="1" step="1" required {...field('quantity')} /></label>
      <label>Số lô<input required maxLength={50} placeholder="L240915" {...field('lot_number')} /></label>
      <label>Ngày sản xuất{!needsDates && ' (nếu có)'}<input type="date" max={todayVN()} required={needsDates} {...field('manufactured_date')} /></label>
      <label>Hạn sử dụng{!needsDates && ' (nếu có)'}<input type="date" required={needsDates} {...field('expiry_date')} /></label>
      <button type="submit" className="pos-primary" disabled={busy || !base}>{base ? `Nhập ${base} vào kho` : 'Nhập vào kho'}</button>
    </form>
  );
}

// Một trang cho hàng hóa: tra giá, xem lô và hạn, nhập thêm lô.
export default function StockPage() {
  const { isAdmin } = useAuth();
  const { catalog, loadCatalog } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.includes(params.get('filter')) ? params.get('filter') : '';
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(null);
  const batches = useLoad(() => api.get('/batches', { params: { in_stock: '1' } }));
  const lots = batches.data || [];
  const count = (status) => lots.filter((b) => b.status === status).length;

  const matched = search.trim() ? searchProducts(catalog, search) : catalog.products;
  const results = filter ? matched.filter((p) => lots.some((b) => b.product_id === p.id && b.status === filter)) : matched;
  const product = catalog.products.find((p) => p.id === chosen?.id);
  const productLots = lots.filter((b) => b.product_id === product?.id);

  const choose = (item, unitIndex = 0) => setChosen({ id: item.id, unitIndex });
  const submit = (event) => {
    event.preventDefault();
    const code = search.trim();
    const item = catalog.products.find((p) => p.units.some((u) => u.barcode === code));
    if (item) { choose(item, item.units.findIndex((u) => u.barcode === code)); setSearch(''); } else if (results.length === 1) choose(results[0]);
  };

  return (
    <>
      <header className="pos-hub">
        <h1>Kho</h1>
        <Segmented label="Lọc theo hạn" value={filter} onChange={(key) => setParams(key ? { filter: key } : {})} options={[['', 'Tất cả hàng'], ...FILTERS.map((key) => [key, `${batchStatus[key].label} (${count(key)})`])]} />
        {isAdmin && <Link className="pos-btn" to="/admin/batches">Đặt giá xả hàng</Link>}
      </header>
      <div className="pos-page">
        <ErrorNote error={batches.error} onRetry={batches.reload} />
        {filter && <p className="pos-sum">{ADVICE[filter]}</p>}
        <div className="pos-split">
          <div>
            <form onSubmit={submit}>
              <input className="pos-scan" autoFocus aria-label="Quét mã hoặc tìm hàng" placeholder="Quét mã vạch hoặc gõ tên hàng" value={search} onChange={(e) => setSearch(e.target.value)} />
            </form>
            <ul className="pos-pick">
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" aria-pressed={product?.id === p.id} onClick={() => choose(p)}>
                    <span><b>{p.name}</b></span>
                    <span className="end"><b>{money(p.units[0].price)}</b><small>Còn {p.batches.reduce((s, b) => s + Number(b.remaining), 0)}</small></span>
                  </button>
                </li>
              ))}
              {!results.length && <li><Empty>Không có hàng nào khớp.</Empty></li>}
            </ul>
          </div>
          <section className="pos-card">
            {!product ? <Empty>Quét hoặc chọn một món để xem giá, hạn dùng và nhập thêm hàng.</Empty> : (
              <>
                <div className="pos-product">
                  <img src={imageUrl(product.image)} alt="" />
                  <h2>{product.name}</h2>
                </div>
                <ul className="pos-list">
                  {product.units.map((u) => (
                    <li key={u.id ?? 0}>
                      <span>{u.name === 'Sản phẩm' ? 'Giá bán' : u.name}{u.factor > 1 && ` (${u.factor})`}<small>{u.barcode || 'Chưa có mã vạch'}</small></span>
                      <strong className="pos-price">{money(u.price)}</strong>
                    </li>
                  ))}
                </ul>
                <h3>Lô còn trong kho</h3>
                {productLots.length ? (
                  <ul className="pos-list">
                    {productLots.map((b) => (
                      <li key={b.id}>
                        <span>Lô {b.lot_number}<small>HSD {formatExpiry(b.expiry_date)}</small></span>
                        <span><span className={`pos-tag ${batchStatus[b.status]?.tone}`}>{batchStatus[b.status]?.label}</span></span>
                        <b>Còn {b.remaining}</b>
                      </li>
                    ))}
                  </ul>
                ) : <Empty>{batches.loading ? 'Đang tải...' : 'Không còn lô nào.'}</Empty>}
                <h3>Hàng mới về</h3>
                <ReceiveForm key={product.id} product={product} unitIndex={chosen.unitIndex} onUnit={(unitIndex) => setChosen({ ...chosen, unitIndex })} onSaved={() => { batches.reload(); loadCatalog(); }} />
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
