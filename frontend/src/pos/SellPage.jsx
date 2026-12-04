import { useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { FaArrowLeft, FaList, FaPlus, FaQrcode, FaThLarge, FaTimes } from 'react-icons/fa';
import api, { imageUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUiFeedback } from '../context/UiFeedbackContext';
import { money } from '../utils/format';
import { formatExpiry } from '../utils/expiry';
import { addByBarcode, addUnit, filterShelf, inCart, stockLevel, tidyName, lineTotal, planLines, receiptCodeFor, searchProducts, setQuantity, shelfPrice, toSale, totals } from './cart';
import { activeCart, addCart, cashSuggestions, closeCart, saveBoard, selectCart, updateCart } from './board';
import { enqueue } from './offline';
import { createKeyBuffer, SCAN_GAP_MS } from './scan';
import CustomerPicker from './CustomerPicker';
import ZaloDialog from './ZaloDialog';
import { Segmented, todayVN } from './ui';

const stockOf = (product) => product.batches.reduce((sum, b) => sum + Number(b.remaining), 0);

export default function SellPage() {
  const { user } = useAuth();
  const { confirm } = useUiFeedback();
  const { catalog, loadCatalog, board, setBoard, receipt, showReceipt, sync, devices, scanned, clearScanned, scanner } = useOutletContext();
  const [search, setSearch] = useState('');
  const [view, setView] = useState(() => localStorage.getItem('pos_view') || 'grid');
  const [category, setCategory] = useState('');
  const [shelf, setShelf] = useState('');
  const [notice, setNotice] = useState('');
  const searchRef = useRef(null);
  const customerRef = useRef(null);
  // Chỉ dùng ở màn hẹp: đang xem đơn thay cho kệ hàng.
  const [showTicket, setShowTicket] = useState(false);
  const [zalo, setZalo] = useState(false);
  const keys = useRef({ buffer: createKeyBuffer(), lastAt: 0, before: null });

  const cart = activeCart(board);
  const today = todayVN();
  const lines = planLines(cart, catalog, today);
  const priced = { ...cart, lines };
  const sum = totals(priced, cart.paid);
  const { total, change } = sum;

  const patch = (changes, id = cart.client_uuid) => setBoard((b) => updateCart(b, id, changes));
  const focusSearch = () => setTimeout(() => searchRef.current?.focus());

  useEffect(() => { loadCatalog(); }, [loadCatalog]);
  useEffect(() => { if (!receipt) focusSearch(); }, [receipt, board.active]);

  const scanCode = (code, base = cart) => {
    const result = addByBarcode(base, catalog, code);
    showReceipt(null);
    patch(() => result.cart, base.client_uuid);
    setNotice(result.found ? '' : `Chưa có mã ${code} trong danh mục. Tìm theo tên ở ô tìm hàng.`);
  };

  const pick = (product, unit) => {
    patch((c) => addUnit(c, product, unit));
    setNotice('');
    setSearch('');
    focusSearch();
  };

  const switchTo = (id) => { setBoard((b) => selectCart(b, id)); setNotice(''); };
  const openCart = () => { setBoard(addCart); setNotice(''); };

  // Cổng ZaloPay chỉ nhận từ 1.000 đồng. Mã hóa đơn được giữ ngay để phiếu tạm tính khớp đơn sẽ lưu.
  const canZalo = total >= 1000;
  const openZalo = () => {
    patch((c) => ({ ...c, receiptCode: receiptCodeFor(c, localStorage) }));
    setNotice('');
    setZalo(true);
  };
  const chooseMethod = (method) => {
    patch({ method });
    if (method === 'QR_TRANSFER' && canZalo && !cart.moneySeen) openZalo();
  };
  const slip = (receiptCode, soldAt, discount) => ({
    receipt_code: receiptCode,
    sold_at: soldAt,
    staff_name: user.full_name,
    customer_name: cart.customer?.name,
    items: lines.map((l) => ({ product_name: l.name, unit_name: l.unit_name, quantity: l.quantity, price: l.unit_price, total_price: lineTotal(l) })),
    discount,
    total
  });

  const dropCart = async (target) => {
    if (target.lines.length) {
      const yes = await confirm({ title: `Bỏ đơn ${target.no}?`, message: 'Toàn bộ hàng trong đơn sẽ bị bỏ.', confirmText: 'Bỏ đơn', cancelText: 'Giữ lại' });
      if (!yes) return;
    }
    setBoard((b) => closeCart(b, target.client_uuid));
    setNotice('');
  };

  // Đơn được ghi vào hàng đợi trên máy trước, rồi mới gửi: mất mạng vẫn bán và in phiếu được.
  const pay = (confirmed) => {
    if (receipt || !cart.lines.length) return;
    if (cart.method === 'CASH' && Number(cart.paid) < total) { setNotice('Tiền khách đưa chưa đủ.'); return; }
    if (cart.method === 'QR_TRANSFER' && !cart.moneySeen && confirmed !== true) {
      if (canZalo) openZalo();
      else setNotice('Đánh dấu "Đã thấy tiền về" trước khi lưu đơn.');
      return;
    }
    const sale = { ...toSale(priced, { paymentMethod: cart.method, receiptCode: receiptCodeFor(cart, localStorage), soldAt: new Date().toISOString() }), seller_id: user.id };
    try {
      enqueue(localStorage, { sale });
    } catch {
      setNotice('Không lưu được đơn trên máy này. Giải phóng bộ nhớ trình duyệt rồi bấm lại.');
      return;
    }
    const rest = closeCart(board, cart.client_uuid);
    saveBoard(localStorage, rest);
    setBoard(rest);
    setNotice('');
    showReceipt({
      ...slip(sale.receipt_code, sale.sold_at, sale.discount_amount),
      payment_method: sale.payment_method,
      paid: cart.method === 'CASH' ? Number(cart.paid) : 0
    });
    sync.flush();
  };

  // Hộp ZaloPay gọi lại sau vài giây chờ: luôn dùng giỏ mới nhất.
  const payNow = useRef(pay);
  payNow.current = pay;

  // Mã từ máy quét cổng COM hoặc camera do khung quầy chuyển vào.
  useEffect(() => {
    if (!scanned) return;
    // Đang đưa mã cho khách: không thêm hàng làm đổi số tiền.
    if (!zalo) scanCode(scanned.code);
    clearScanned();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanned?.seq]);

  // Máy quét bắn mã khi con trỏ ở bất kỳ đâu (kể cả ô tiền, ô số lượng): đưa mã vào giỏ và trả giỏ, ô tìm về như trước khi quét.
  const onKey = useRef(null);
  onKey.current = (event) => {
    if (zalo) return;
    const shortcuts = {
      F1: () => { setShowTicket(false); focusSearch(); },
      F2: openCart,
      F4: () => customerRef.current?.focus(),
      F9: () => { if (!receipt) pay(); }
    };
    if (shortcuts[event.key]) { event.preventDefault(); shortcuts[event.key](); return; }
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const state = keys.current;
    if (event.timeStamp - state.lastAt > SCAN_GAP_MS) state.before = { search, cart };
    state.lastAt = event.timeStamp;
    const code = state.buffer(event.key, event.timeStamp);
    if (!code) return;
    event.preventDefault();
    event.stopPropagation();
    devices.sawKeyboardScan();
    const { before } = state;
    setSearch(before.search);
    scanCode(code, before.cart);
  };
  useEffect(() => {
    const listener = (event) => onKey.current(event);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  const categories = [...new Set(catalog.products.map((p) => p.category_name).filter(Boolean))];
  const found = search.trim() ? searchProducts(catalog, search) : catalog.products;
  const matched = filterShelf(found, shelf);
  const shown = category ? matched.filter((p) => p.category_name === category) : matched;

  const submitSearch = (event) => {
    event.preventDefault();
    const text = search.trim();
    if (!text) return;
    if (addByBarcode(cart, catalog, text).found) { scanCode(text); setSearch(''); return; }
    if (shown.length === 1) pick(shown[0], shown[0].units[0]);
    else setNotice(shown.length ? 'Có nhiều hàng khớp, bấm chọn trong danh sách.' : `Không thấy hàng nào khớp "${text}".`);
  };

  const picked = inCart(cart);
  const changeView = (next) => { localStorage.setItem('pos_view', next); setView(next); };

  return (
    <div className={`pos-sell${showTicket ? ' show-ticket' : ''}`}>
      <section className="pos-shelf" aria-label="Hàng hóa">
        {scanner}
        <form onSubmit={submitSearch}>
          <input ref={searchRef} className="pos-scan" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Quét mã vạch hoặc gõ tên hàng (F1)" aria-label="Quét mã hoặc tìm hàng" />
        </form>
        <div className="pos-shelf-bar">
          <Segmented
            label="Lọc hàng"
            value={shelf}
            onChange={setShelf}
            options={[['', 'Tất cả'], ['sale', `Giảm giá (${filterShelf(catalog.products, 'sale').length})`]]}
          />
          <small>{shown.length} món</small>
          <div className="pos-views" role="group" aria-label="Cách xem">
            <button type="button" aria-pressed={view === 'grid'} onClick={() => changeView('grid')} title="Xem dạng lưới" aria-label="Xem dạng lưới"><FaThLarge /></button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => changeView('list')} title="Xem dạng danh sách" aria-label="Xem dạng danh sách"><FaList /></button>
          </div>
        </div>
        {categories.length > 1 && (
          <div className="pos-chips" role="group" aria-label="Nhóm hàng">
            {['', ...categories].map((name) => <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name || 'Mọi nhóm'}</button>)}
          </div>
        )}
        <div className={`pos-grid ${view}`}>
          {shown.map((product) => {
            const stock = stockOf(product);
            const [first] = product.units;
            const single = product.units.length === 1;
            const price = (unit) => {
              const now = shelfPrice(product, unit, today);
              const before = now < unit.price ? unit.price : single && product.original_price;
              return <>{money(now)}{before ? <s>{money(before)}</s> : null}</>;
            };
            const count = picked.get(product.id);
            const kind = `pos-item${count ? ' picked' : ''}`;
            const body = (
              <>
                <img src={imageUrl(product.image)} alt="" loading="lazy" />
                <h3 title={product.name}>{tidyName(product.name)}</h3>
                <span className="pos-meta">
                  <small className={`pos-stock ${stockLevel(stock)}`}>{stock ? `Còn ${stock}` : 'Hết trên phần mềm'}</small>
                  {product.sale_percent && <span className="pos-tag bad">Giảm {product.sale_percent}%</span>}
                  {product.clearance_percent && <span className="pos-tag warn">Cận date −{product.clearance_percent}%</span>}
                  {single && first.barcode && <small className="pos-code" title="Mã vạch">{first.barcode}</small>}
                </span>
                {count > 0 && <em className="pos-count" aria-label={`Trong đơn: ${count}`}>{count}</em>}
              </>
            );
            // Hàng một đơn vị: bấm cả thẻ là thêm. Nhiều đơn vị: chọn Hộp, Lốc, Thùng.
            return single ? (
              <button type="button" className={kind} key={product.id} onClick={() => pick(product, first)}>
                {body}
                <strong>{price(first)}</strong>
              </button>
            ) : (
              <article className={kind} key={product.id}>
                {body}
                {product.units.map((unit) => (
                  <button type="button" className="pos-unit" key={unit.id ?? 0} onClick={() => pick(product, unit)}>
                    <span>{unit.name}{unit.barcode && <small className="pos-code">{unit.barcode}</small>}</span><b>{price(unit)}</b>
                  </button>
                ))}
              </article>
            );
          })}
          {!shown.length && <p className="pos-empty">Không có hàng phù hợp.</p>}
        </div>
      </section>

      <section className="pos-ticket" aria-label="Đơn đang bán">
        <button type="button" className="pos-back" onClick={() => setShowTicket(false)}><FaArrowLeft /> Chọn thêm hàng</button>
        <div className="pos-tabs">
          {board.carts.map((c) => (
            <span key={c.client_uuid} className={c.client_uuid === cart.client_uuid ? 'on' : ''}>
              <button type="button" aria-pressed={c.client_uuid === cart.client_uuid} onClick={() => switchTo(c.client_uuid)}>
                {c.customer?.name || `Đơn ${c.no}`}{c.lines.length > 0 && <em>{c.lines.reduce((s, l) => s + l.quantity, 0)}</em>}
              </button>
              <button type="button" className="close" aria-label={`Bỏ đơn ${c.no}`} onClick={() => dropCart(c)}><FaTimes /></button>
            </span>
          ))}
          <button type="button" className="add" onClick={openCart} title="Mở đơn mới (F2)" aria-label="Mở đơn mới"><FaPlus /></button>
        </div>
        <CustomerPicker key={cart.client_uuid} inputRef={customerRef} value={cart.customer} onChange={(customer) => patch({ customer })} />
        {notice && <p className="pos-note warn" role="status">{notice}</p>}
        <ol className="pos-lines">
          {lines.map((line) => (
            <li key={line.key}>
              <div className="pos-line-name">
                <b>{line.name}</b>
                <button type="button" className="pos-x" aria-label={`Bỏ ${line.name}`} onClick={() => patch((c) => setQuantity(c, line.key, 0))}><FaTimes /></button>
              </div>
              <div className="pos-line-nums">
                <span className="pos-qty">
                  <button type="button" aria-label="Bớt một" onClick={() => patch((c) => setQuantity(c, line.key, line.quantity - 1))}>−</button>
                  <input inputMode="numeric" aria-label={`Số lượng ${line.name}`} value={line.quantity} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); if (n > 0) patch((c) => setQuantity(c, line.key, n)); }} />
                  <button type="button" aria-label="Thêm một" onClick={() => patch((c) => setQuantity(c, line.key, line.quantity + 1))}>+</button>
                </span>
                <span>{line.unit_name !== 'Sản phẩm' && `${line.unit_name} `}× {money(line.unit_price)}</span>
                <b>{money(lineTotal(line))}</b>
              </div>
              <div>
                {line.parts.map((part) => <span className="pos-lot" key={part.lot_number}><i>{part.lot_number}</i>{formatExpiry(part.expiry_date)} × {part.quantity}</span>)}
                {line.clearance > 0 && <span className="pos-tag warn">Giảm cận date −{money(line.clearance)}</span>}
                {line.shortDated && <span className="pos-tag warn">Hạn ngắn hơn thời gian dùng, nhắc khách</span>}
                {line.shortage > 0 && <span className="pos-tag bad">Phần mềm thiếu {line.shortage}</span>}
              </div>
            </li>
          ))}
          {!lines.length && <li className="pos-empty">Đơn trống. Quét mã hoặc chọn hàng.</li>}
        </ol>
        <div className="pos-pay">
          {sum.discount > 0 && <div className="pos-row"><span>Tiền hàng</span><b>{money(sum.subtotal)}</b></div>}
          <label className="pos-row">Giảm giá
            <input type="number" min="0" value={cart.discount || ''} placeholder="0" onChange={(e) => patch({ discount: Number(e.target.value) })} />
          </label>
          <div className="pos-due"><span>Khách cần trả</span><strong>{money(total)}</strong></div>
          <Segmented label="Cách trả tiền" value={cart.method} onChange={chooseMethod} options={[['CASH', 'Tiền mặt'], ['QR_TRANSFER', 'ZaloPay']]} />
          {cart.method === 'CASH' ? (
            <>
              <label className="pos-row">Khách đưa
                <input type="number" min="0" value={cart.paid} placeholder="0" onChange={(e) => patch({ paid: e.target.value })} />
              </label>
              {total > 0 && (
                <div className="pos-suggestions">
                  {cashSuggestions(total).map((value) => <button type="button" key={value} aria-pressed={Number(cart.paid) === value} onClick={() => patch({ paid: value })}>{money(value)}</button>)}
                </div>
              )}
              {cart.paid !== '' && <div className="pos-row pos-change"><span>{change < 0 ? 'Còn thiếu' : 'Tiền thừa'}</span><b>{money(Math.abs(change))}</b></div>}
            </>
          ) : (
            <>
              <button type="button" disabled={!canZalo} onClick={openZalo}><FaQrcode /> Hiện mã ZaloPay</button>
              <label className="pos-check"><input type="checkbox" checked={cart.moneySeen} onChange={(e) => patch({ moneySeen: e.target.checked })} /> Đã thấy tiền về (khi không dùng được mã)</label>
            </>
          )}
          <button type="button" className="pos-primary pos-big" disabled={!cart.lines.length} onClick={() => pay()}>
            Thanh toán (F9)
          </button>
        </div>
      </section>

      {zalo && !receipt && cart.method === 'QR_TRANSFER' && canZalo && (
        <ZaloDialog
          key={cart.client_uuid}
          made={cart.zalo}
          amount={total}
          receipt={slip(cart.receiptCode, new Date().toISOString(), sum.discount)}
          onMade={(order) => patch({ zalo: order })}
          onPaid={() => { setZalo(false); payNow.current(true); }}
          onClose={() => setZalo(false)}
        />
      )}

      <button type="button" className="pos-jump" onClick={() => setShowTicket(true)}>
        <span>Xem đơn ({cart.lines.reduce((sum, l) => sum + l.quantity, 0)} món)</span>
        <b>{money(total)}</b>
      </button>
    </div>
  );
}
