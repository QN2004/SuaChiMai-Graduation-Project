import { Button } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';

let nextUid = 0;

export const toUnitRows = (units) => units.map((u) => ({ uid: ++nextUid, name: u.name, factor: u.factor, barcode: u.barcode || '', price: u.price }));

export const toUnitPayload = (rows) => rows.map((r) => ({ name: r.name, factor: Number(r.factor), barcode: r.barcode.trim() || null, price: r.price }));

// rows = null khi chưa tải được danh sách: không cho sửa để khỏi ghi đè mất đơn vị đã có.
export default function UnitEditor({ rows, onChange, defaultPrice }) {
  if (rows === null) return <div className="span-3 unit-editor"><label>Đơn vị bán và mã vạch</label><span className="muted block">Chưa tải được danh sách đơn vị. Bấm Sửa lại sản phẩm để thử lại.</span></div>;

  const update = (uid, field, value) => onChange(rows.map((r) => (r.uid === uid ? { ...r, [field]: value } : r)));
  const add = () => onChange([...rows, { uid: ++nextUid, name: rows.length ? '' : 'Hộp', factor: rows.length ? '' : 1, barcode: '', price: rows.length ? '' : Number(defaultPrice) || '' }]);

  return (
    <div className="span-3 unit-editor">
      <label>Đơn vị bán và mã vạch</label>
      <span className="muted block">
        {rows.length
          ? 'Quầy bán theo giá ở bảng này, đổi giá sản phẩm phía trên không đổi giá quầy. Quy đổi là số đơn vị nhỏ nhất (đơn vị tính tồn kho) trong một đơn vị bán.'
          : 'Chưa có đơn vị: quầy bán lẻ theo giá sản phẩm và chưa quét mã được.'}
      </span>
      {rows.length > 0 && (
        <div className="unit-row unit-head" aria-hidden="true"><span>Tên đơn vị</span><span>Quy đổi</span><span>Mã vạch</span><span>Giá tại quầy</span><span /></div>
      )}
      {rows.map((row) => (
        <div className="unit-row" key={row.uid}>
          <input required maxLength={40} aria-label="Tên đơn vị" placeholder="Hộp, Lốc, Thùng" value={row.name} onChange={(e) => update(row.uid, 'name', e.target.value)} />
          <input required type="number" min="1" step="1" aria-label="Quy đổi" placeholder="VD: 4" value={row.factor} onChange={(e) => update(row.uid, 'factor', e.target.value)} />
          {/* Máy quét kết thúc bằng Enter: chặn để không gửi cả form sản phẩm. */}
          <input maxLength={64} aria-label="Mã vạch" placeholder="Đặt con trỏ vào đây rồi quét" value={row.barcode} onChange={(e) => update(row.uid, 'barcode', e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} onFocus={(e) => e.target.select()} />
          <input required type="number" min="0" aria-label="Giá tại quầy" placeholder="0" value={row.price} onChange={(e) => update(row.uid, 'price', e.target.value)} />
          <Button danger icon={<DeleteOutlined />} aria-label={`Bỏ đơn vị ${row.name}`} onClick={() => onChange(rows.filter((r) => r.uid !== row.uid))} />
        </div>
      ))}
      <div><Button icon={<PlusOutlined />} onClick={add}>Thêm đơn vị</Button></div>
    </div>
  );
}
