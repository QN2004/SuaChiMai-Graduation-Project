import { Button, Upload } from 'antd';
import { BarcodeOutlined, DeleteOutlined, PictureOutlined, PlusOutlined } from '@ant-design/icons';
import { imageUrl } from '../../api/client';
import UnitEditor from './UnitEditor';

let nextUid = 0;

export const toSizeRows = (sizes) => sizes.map((size) => ({ ...size, uid: ++nextUid }));

export const blankSize = () => ({
  uid: ++nextUid, label: '', price: '', sale_price: '', usage_days: 30, net_weight_g: '', weight: '', image: '',
  diaper_size: '', fit_min_kg: '', fit_max_kg: '', status: 1
});

// Bảng size của một sản phẩm: mỗi size một giá, một tồn kho, mã vạch riêng; thông tin còn lại dùng chung.
export default function SizeEditor({ sizes, diaper, onChange, onRemove, onAdd, onOpenUnits, disabled }) {
  return (
    <div className="span-3 size-editor">
      <label>Các size / quy cách và giá</label>
      <span className="muted block">Tên, danh mục, ảnh, mô tả… ở các ô khác dùng chung cho mọi size. Tồn kho của từng size tính từ lô ở trang Lô hàng.</span>
      {sizes.map((size, index) => {
        const set = (field) => (event) => onChange(size.uid, { [field]: event.target.value });
        const name = size.label || `thứ ${index + 1}`;
        const image = size.preview || (size.image && imageUrl(size.image));
        return (
          <fieldset className="size-card" key={size.uid}>
            <legend>Size {name}{size.id ? ` · còn bán ${size.stock ?? 0}` : ' · mới'}</legend>
            <div>
              <label>Size / quy cách</label>
              <input required maxLength={30} placeholder="VD: M hoặc 800g" value={size.label} onChange={set('label')} />
            </div>
            <div>
              <label>Giá niêm yết</label>
              <input required type="number" min="0" placeholder="0" value={size.price} onChange={set('price')} />
            </div>
            <div>
              <label>Giá khuyến mãi</label>
              <input type="number" min="0" placeholder="Không giảm" value={size.sale_price || ''} onChange={set('sale_price')} />
            </div>
            <div>
              <label>Thời gian dùng (ngày)</label>
              <input required type="number" min="1" value={size.usage_days ?? 30} onChange={set('usage_days')} />
            </div>
            {diaper ? (
              <>
                <div>
                  <label>Size bỉm (để gợi ý)</label>
                  <select value={size.diaper_size || ''} onChange={set('diaper_size')}>
                    <option value="">Không phải bỉm</option>
                    {['NB', 'S', 'M', 'L', 'XL', 'XXL'].map((code) => <option key={code} value={code}>{code}</option>)}
                  </select>
                </div>
                <div>
                  <label>Cân nặng bé (kg): từ – đến</label>
                  <div className="two-column-fields">
                    <input type="number" min="0" step="0.5" aria-label="Cân nặng từ" value={size.fit_min_kg ?? ''} onChange={set('fit_min_kg')} />
                    <input type="number" min="0" step="0.5" aria-label="Cân nặng đến" value={size.fit_max_kg ?? ''} onChange={set('fit_max_kg')} />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label>Khối lượng tịnh (g)</label>
                <input type="number" min="0" placeholder="VD: 800" value={size.net_weight_g ?? ''} onChange={set('net_weight_g')} />
              </div>
            )}
            <div>
              <label>Quy cách hiển thị</label>
              <input placeholder={diaper ? 'VD: 46 miếng' : 'VD: Lon 800g'} value={size.weight || ''} onChange={set('weight')} />
            </div>
            <div className="size-card-foot">
              {image && <img src={image} alt={`Ảnh size ${name}`} />}
              <Upload accept="image/*" showUploadList={false} disabled={disabled} beforeUpload={(file) => { onChange(size.uid, { file, preview: URL.createObjectURL(file) }); return false; }}>
                <Button icon={<PictureOutlined />} disabled={disabled}>{image ? 'Đổi ảnh riêng' : 'Ảnh riêng'}</Button>
              </Upload>
              {image && <Button disabled={disabled} onClick={() => onChange(size.uid, { file: null, preview: '', image: '' })}>Dùng ảnh chung</Button>}
              <label className="admin-check">
                <input type="checkbox" checked={Number(size.status) === 1} onChange={(event) => onChange(size.uid, { status: event.target.checked ? 1 : 0 })} />
                Đang bán
              </label>
              {size.units === undefined && <Button icon={<BarcodeOutlined />} disabled={disabled} onClick={() => onOpenUnits(size)}>Đơn vị và mã vạch</Button>}
              <Button danger icon={<DeleteOutlined />} disabled={disabled || sizes.length === 1} onClick={() => onRemove(size.uid)}>Bỏ size</Button>
            </div>
            {size.units !== undefined && <UnitEditor rows={size.units} defaultPrice={size.sale_price || size.price} onChange={(units) => onChange(size.uid, { units, unitsChanged: true })} />}
          </fieldset>
        );
      })}
      <div><Button type="dashed" icon={<PlusOutlined />} disabled={disabled} onClick={onAdd}>Thêm size</Button></div>
    </div>
  );
}
