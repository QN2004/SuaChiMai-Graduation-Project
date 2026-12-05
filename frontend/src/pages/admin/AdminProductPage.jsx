import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Space, Tag, Tooltip, Upload } from 'antd';
import {
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  PictureOutlined,
  PlusOutlined,
  SaveOutlined
} from '@ant-design/icons';
import api, { imageUrl } from '../../api/client';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money } from '../../utils/format';
import UnitEditor, { toUnitPayload, toUnitRows } from './UnitEditor';
import SizeEditor, { blankSize, toSizeRows } from './SizeEditor';
import { groupProducts, linePayload, lineSizes, sharedImage } from './productLines';

const empty = {
  category_id: '',
  brand_id: '',
  name: '',
  image: '',
  price: '',
  sale_price: '',
  usage_days: 30,
  audience: 'CHILD',
  stage_min_months: '',
  stage_max_months: '',
  net_weight_g: '',
  diaper_size: '',
  fit_min_kg: '',
  fit_max_kg: '',
  variant_group: '',
  variant_label: '',
  cmpa_safe: 0,
  lactose_free: 0,
  sell_online: 1,
  track_expiry: 1,
  age_range: '',
  origin: '',
  weight: '',
  ingredients: '',
  benefits: '',
  usage_instructions: '',
  short_description: '',
  description: '',
  status: 1,
  is_featured: 0
};

const normalizeForm = (data) => ({
  ...data,
  sale_price: data.sale_price === '' ? null : data.sale_price
});

export default function AdminProductPage() {
  const { toast, confirm } = useUiFeedback();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ categories: [], brands: [] });
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);
  const [localPreview, setLocalPreview] = useState('');
  const [units, setUnits] = useState([]);
  const [unitsChanged, setUnitsChanged] = useState(false);
  // sizes = null: sản phẩm một size; mảng: sản phẩm nhiều size, mỗi phần tử một size.
  const [sizes, setSizes] = useState(null);
  // Sản phẩm đang mở trong form, để bỏ qua câu trả lời đến muộn của sản phẩm trước.
  const openProduct = useRef(null);

  const load = () => Promise.all([
    api.get('/products/admin/all'),
    api.get('/categories'),
    api.get('/brands')
  ]).then(([products, categories, brands]) => {
    setItems(products.data);
    setMeta({ categories: categories.data, brands: brands.data });
  }).finally(() => setLoading(false));

  const clearPendingImage = () => {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setPendingFile(null);
    setLocalPreview('');
  };

  const resetFormState = () => {
    clearPendingImage();
    setForm(empty);
    setEditing(null);
    setPreviewOpen(false);
    openProduct.current = null;
    setUnits([]);
    setUnitsChanged(false);
    setSizes(null);
  };

  useEffect(() => {
    load();
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upload = async (file) => {
    const data = new FormData();
    data.append('image', file);
    return (await api.post('/upload', data)).data.url;
  };

  const saveSizes = async (shared) => {
    const rows = [];
    for (const size of sizes) rows.push(size.file ? { ...size, image: await upload(size.file) } : size);
    const body = linePayload(shared, rows);
    const ids = (editing ? await api.put(`/products/lines/${editing}`, body) : await api.post('/products/lines', body)).data.ids;
    const saved = rows.map((size, index) => ({ ...size, id: ids[index], file: null, preview: '' }));
    const failed = [];
    for (const size of saved.filter((s) => s.unitsChanged)) {
      try {
        await api.put(`/products/${size.id}/units`, { units: toUnitPayload(size.units) });
        size.unitsChanged = false;
      } catch (err) {
        failed.push(`size ${size.label}: ${err.message || 'có lỗi xảy ra'}`);
      }
    }
    if (failed.length) {
      // Sản phẩm đã lưu: giữ form ở chế độ sửa để chỉ cần chỉnh lại đơn vị.
      clearPendingImage();
      setEditing(ids[0]);
      setForm((current) => ({ ...current, image: shared.image, variant_group: body.name }));
      setSizes(saved);
      toast(`Đã lưu sản phẩm nhưng chưa lưu đơn vị của ${failed.join('; ')}`, 'error');
    } else {
      toast(editing ? 'Đã cập nhật sản phẩm' : 'Đã thêm sản phẩm');
      resetFormState();
    }
    load();
  };

  const changeSize = (uid, patch) => setSizes((current) => current?.map((s) => (s.uid === uid ? { ...s, ...patch } : s)));

  const openUnits = (size) => {
    if (!size.id) {
      changeSize(size.uid, { units: [] });
      return;
    }
    changeSize(size.uid, { units: null });
    api.get(`/products/${size.id}/units`)
      .then((res) => changeSize(size.uid, { units: toUnitRows(res.data) }))
      .catch((err) => {
        changeSize(size.uid, { units: undefined });
        toast(err.message || 'Không tải được đơn vị của sản phẩm', 'error');
      });
  };

  // Chuyển qua lại khi sản phẩm chưa được lưu dạng nhiều size.
  const toggleSizes = (enabled) => {
    if (!enabled) {
      setSizes(null);
      return;
    }
    const first = {
      ...blankSize(),
      ...(editing ? { id: editing, stock: form.stock, units: units ?? undefined, unitsChanged } : { units: units?.length ? units : undefined, unitsChanged }),
      price: form.price, sale_price: form.sale_price || '', usage_days: form.usage_days, net_weight_g: form.net_weight_g ?? '',
      weight: form.weight || '', diaper_size: form.diaper_size || '', fit_min_kg: form.fit_min_kg ?? '', fit_max_kg: form.fit_max_kg ?? '', status: form.status
    };
    setSizes([first, blankSize()]);
  };

  const save = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      const payload = normalizeForm({
        category_id: form.category_id,
        brand_id: form.brand_id,
        name: form.name,
        image: form.image,
        price: form.price,
        sale_price: form.sale_price,
        usage_days: Number(form.usage_days) || 30,
        audience: form.audience || 'CHILD',
        stage_min_months: form.stage_min_months ?? '',
        stage_max_months: form.stage_max_months ?? '',
        net_weight_g: form.net_weight_g ?? '',
        diaper_size: form.diaper_size || '',
        fit_min_kg: form.fit_min_kg ?? '',
        fit_max_kg: form.fit_max_kg ?? '',
        cmpa_safe: Number(form.cmpa_safe) ? 1 : 0,
        lactose_free: Number(form.lactose_free) ? 1 : 0,
        sell_online: Number(form.sell_online) ? 1 : 0,
        track_expiry: Number(form.track_expiry) ? 1 : 0,
        age_range: form.age_range,
        origin: form.origin,
        weight: form.weight,
        ingredients: form.ingredients,
        benefits: form.benefits,
        usage_instructions: form.usage_instructions,
        short_description: form.short_description,
        description: form.description,
        status: Number(form.status) === 0 ? 0 : 1,
        is_featured: Number(form.is_featured) === 1 ? 1 : 0
      });

      if (pendingFile) payload.image = await upload(pendingFile);
      if (sizes) {
        await saveSizes({ ...payload, variant_group: form.variant_group });
        return;
      }

      let productId = editing;
      if (editing) await api.put(`/products/${editing}`, payload);
      else productId = (await api.post('/products', payload)).data.id;

      if (unitsChanged) {
        try {
          await api.put(`/products/${productId}/units`, { units: toUnitPayload(units) });
        } catch (err) {
          // Sản phẩm đã lưu: giữ form ở chế độ sửa để chỉ cần chỉnh lại đơn vị.
          setEditing(productId);
          openProduct.current = productId;
          clearPendingImage();
          setForm((current) => ({ ...current, image: payload.image }));
          toast(`Đã lưu sản phẩm nhưng chưa lưu đơn vị: ${err.message || 'có lỗi xảy ra'}`, 'error');
          load();
          return;
        }
      }
      toast(editing ? 'Đã cập nhật sản phẩm' : 'Đã thêm sản phẩm');
      resetFormState();
      load();
    } catch (err) {
      toast(err.message || 'Lỗi khi lưu sản phẩm', 'error');
    } finally {
      setSaving(false);
    }
  };

  const pickImage = (file) => {
    if (!file) return false;
    if (localPreview) URL.revokeObjectURL(localPreview);
    setPendingFile(file);
    setLocalPreview(URL.createObjectURL(file));
    setPreviewOpen(false);
    return false;
  };

  const clearImage = () => {
    clearPendingImage();
    setForm((current) => ({ ...current, image: '' }));
    setPreviewOpen(false);
  };

  const edit = (entry) => {
    clearPendingImage();
    const product = entry.sizes[0];
    setEditing(product.id);
    const { category_name, brand_name, average_rating, review_count, ...rest } = product;
    openProduct.current = product.id;
    setUnitsChanged(false);
    setPreviewOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (entry.isLine) {
      setForm({ ...empty, ...rest, name: entry.name, image: sharedImage(entry.sizes), status: 1 });
      setSizes(toSizeRows(lineSizes(entry.sizes)));
      setUnits([]);
      return;
    }
    setForm({ ...empty, ...rest });
    setSizes(null);
    setUnits(null);
    api.get(`/products/${product.id}/units`)
      .then((res) => { if (openProduct.current === product.id) setUnits(toUnitRows(res.data)); })
      .catch((err) => toast(err.message || 'Không tải được đơn vị của sản phẩm', 'error'));
  };

  const remove = async (entry) => {
    const ok = await confirm({
      title: 'Xóa sản phẩm?',
      message: entry.sizes.length > 1
        ? `Xóa “${entry.name}” cùng cả ${entry.sizes.length} size, kể cả lô hàng của chúng. Thao tác này không thể hoàn tác.`
        : 'Thao tác này không thể hoàn tác. Bạn có chắc muốn xóa sản phẩm này?',
      confirmText: 'Xóa',
      cancelText: 'Giữ lại',
      tone: 'danger'
    });
    if (!ok) return;
    try {
      await api.delete(entry.isLine ? `/products/lines/${entry.id}` : `/products/${entry.id}`);
      toast('Đã xóa sản phẩm');
      if (entry.sizes.some((s) => s.id === editing)) resetFormState();
      load();
    } catch (err) {
      toast(err.message || 'Lỗi khi xóa', 'error');
    }
  };

  const products = groupProducts(items);

  return (
    <div className={`admin-page${loading ? ' is-refreshing' : ''}`}>
      <div className="admin-hero">
        <div>
          <span className="admin-kicker">Kho hàng</span>
          <h1>Quản lý sản phẩm</h1>
          <p>Quản lý kho hàng, giá bán, trạng thái hiển thị và thông tin chi tiết các sản phẩm sữa.</p>
        </div>
        <div className="admin-hero-metrics">
          <span><strong>{products.length}</strong> sản phẩm</span>
          <span><strong>{products.filter((p) => p.sizes.some((s) => s.is_featured === 1)).length}</strong> nổi bật</span>
        </div>
      </div>

      <form className="panel product-form" onSubmit={save}>
        <div className="panel-head product-form-head">
          <div>
            <h3>{editing ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới'}</h3>
            <p>Thông tin càng rõ, khách hàng càng dễ chọn đúng sản phẩm.</p>
          </div>
        </div>

        <div className="span-2">
          <label>{sizes ? 'Tên sản phẩm (chung cho mọi size)' : 'Tên sản phẩm'}</label>
          <input required maxLength={sizes ? 120 : 200} placeholder="Nhập tên sản phẩm..." value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </div>

        <div>
          <label>Kiểu bán</label>
          <label className="admin-check" title="Bật cho sản phẩm bán theo nhiều size bỉm hoặc nhiều khối lượng, mỗi size một giá">
            <input type="checkbox" checked={Boolean(sizes)} disabled={Boolean(editing && form.variant_group)} onChange={(event) => toggleSizes(event.target.checked)} />
            Có nhiều size / quy cách
          </label>
        </div>

        <div>
          <label>Danh mục</label>
          <select required value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
            <option value="">Chọn danh mục</option>
            {meta.categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
          </select>
        </div>

        <div>
          <label>Thương hiệu</label>
          <select required value={form.brand_id} onChange={(event) => setForm({ ...form, brand_id: event.target.value })}>
            <option value="">Chọn thương hiệu</option>
            {meta.brands.map((brand) => <option value={brand.id} key={brand.id}>{brand.name}</option>)}
          </select>
        </div>

        {!sizes && (
          <>
            <div>
              <label>Giá niêm yết</label>
              <input type="number" required placeholder="0" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </div>

            <div>
              <label>Giá khuyến mãi</label>
              <input type="number" placeholder="0" value={form.sale_price || ''} onChange={(event) => setForm({ ...form, sale_price: event.target.value })} />
            </div>

            <div>
              <label>Thời gian sử dụng (ngày)</label>
              <input
                type="number"
                min="1"
                required
                title="Số ngày khách dùng hết một sản phẩm. Lô còn hạn ít hơn (thời gian này + thời gian giao) sẽ ngừng bán online."
                value={form.usage_days ?? 30}
                onChange={(event) => setForm({ ...form, usage_days: event.target.value })}
              />
              <span className="muted block">Tồn kho tính từ các lô ở trang Lô hàng{editing ? ` (hiện còn bán: ${form.stock ?? 0})` : ''}.</span>
            </div>
          </>
        )}

        <div>
          <label>Đối tượng</label>
          <select value={form.audience || 'CHILD'} onChange={(event) => setForm({ ...form, audience: event.target.value })}>
            <option value="CHILD">Trẻ em</option>
            <option value="MOTHER">Mẹ bầu / cho con bú</option>
            <option value="ADULT">Người lớn</option>
            <option value="OTHER">Khác (bỉm, đồ dùng)</option>
          </select>
        </div>

        <div>
          <label>Tuổi dùng (tháng): từ – đến</label>
          <div className="two-column-fields">
            <input type="number" min="0" placeholder="Từ" value={form.stage_min_months ?? ''} onChange={(event) => setForm({ ...form, stage_min_months: event.target.value })} />
            <input type="number" min="0" placeholder="Đến (trống = không giới hạn)" value={form.stage_max_months ?? ''} onChange={(event) => setForm({ ...form, stage_max_months: event.target.value })} />
          </div>
        </div>

        {!sizes && (
          <>
            <div>
              <label>Khối lượng tịnh (g)</label>
              <input type="number" min="0" placeholder="VD: 800" value={form.net_weight_g ?? ''} onChange={(event) => setForm({ ...form, net_weight_g: event.target.value })} />
            </div>

            {form.audience === 'OTHER' && (
              <>
                <div>
                  <label>Size bỉm</label>
                  <select value={form.diaper_size || ''} onChange={(event) => setForm({ ...form, diaper_size: event.target.value })}>
                    <option value="">Không phải bỉm</option>
                    {['NB', 'S', 'M', 'L', 'XL', 'XXL'].map((size) => <option key={size} value={size}>{size}</option>)}
                  </select>
                </div>
                <div>
                  <label>Cân nặng khuyến nghị (kg): từ – đến</label>
                  <div className="two-column-fields">
                    <input type="number" min="0" step="0.5" placeholder="Từ" value={form.fit_min_kg ?? ''} onChange={(event) => setForm({ ...form, fit_min_kg: event.target.value })} />
                    <input type="number" min="0" step="0.5" placeholder="Đến" value={form.fit_max_kg ?? ''} onChange={(event) => setForm({ ...form, fit_max_kg: event.target.value })} />
                  </div>
                </div>
              </>
            )}
          </>
        )}

        <div className="span-2">
          <label>{sizes ? 'Hình ảnh chung' : 'Hình ảnh'}</label>
          <Space wrap size={10}>
            <Upload accept="image/*" showUploadList={false} beforeUpload={pickImage} disabled={saving}>
              <Button icon={<PictureOutlined />} disabled={saving}>
                {(localPreview || form.image) ? 'Đổi ảnh' : 'Chọn ảnh'}
              </Button>
            </Upload>
            {(localPreview || form.image) && (
              <Button danger disabled={saving} onClick={clearImage}>Xóa ảnh</Button>
            )}
          </Space>
          {(localPreview || form.image) ? (
            <button type="button" className="image-thumb-btn" onClick={() => setPreviewOpen(true)} title="Xem ảnh lớn">
              <img className="admin-preview" src={localPreview || imageUrl(form.image)} alt="Preview" />
              <span>{pendingFile ? 'Chưa lưu — nhấn để xem lớn' : 'Nhấn để xem lớn'}</span>
            </button>
          ) : (
            <div className="image-empty-hint">Chưa chọn ảnh</div>
          )}
          {previewOpen && (localPreview || form.image) && createPortal(
            <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="Xem ảnh" onClick={() => setPreviewOpen(false)}>
              <div className="image-lightbox-card" onClick={(event) => event.stopPropagation()}>
                <div className="image-lightbox-head">
                  <strong>Xem ảnh</strong>
                  <Button icon={<CloseOutlined />} onClick={() => setPreviewOpen(false)}>Đóng</Button>
                </div>
                <img src={localPreview || imageUrl(form.image)} alt="Ảnh xem lớn" />
              </div>
            </div>,
            document.body
          )}
        </div>

        <div>
          <label>Độ tuổi</label>
          <input placeholder="VD: 1-3 tuổi" value={form.age_range || ''} onChange={(event) => setForm({ ...form, age_range: event.target.value })} />
        </div>

        <div>
          <label>Xuất xứ</label>
          <input placeholder="VD: Việt Nam" value={form.origin || ''} onChange={(event) => setForm({ ...form, origin: event.target.value })} />
        </div>

        {sizes ? (
          <SizeEditor
            sizes={sizes}
            diaper={form.audience === 'OTHER'}
            disabled={saving}
            onChange={changeSize}
            onRemove={(uid) => setSizes((current) => current.filter((s) => s.uid !== uid))}
            onAdd={() => setSizes((current) => [...current, blankSize()])}
            onOpenUnits={openUnits}
          />
        ) : (
          <>
            <div>
              <label>Khối lượng / Quy cách</label>
              <input placeholder="VD: Lon 800g" value={form.weight || ''} onChange={(event) => setForm({ ...form, weight: event.target.value })} />
            </div>

            <UnitEditor rows={units} defaultPrice={form.sale_price || form.price} onChange={(rows) => { setUnits(rows); setUnitsChanged(true); }} />
          </>
        )}

        <div className="span-3">
          <label>Mô tả ngắn</label>
          <textarea rows="2" placeholder="Tóm tắt đặc điểm nổi bật..." value={form.short_description || ''} onChange={(event) => setForm({ ...form, short_description: event.target.value })} />
        </div>

        <div className="span-3">
          <label>Mô tả chi tiết</label>
          <textarea rows="4" placeholder="Thông tin đầy đủ về sản phẩm..." value={form.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </div>

        <div className="span-3">
          <label>Thành phần</label>
          <textarea rows="2" placeholder="Danh sách các thành phần dinh dưỡng..." value={form.ingredients || ''} onChange={(event) => setForm({ ...form, ingredients: event.target.value })} />
        </div>

        <div className="span-3 two-column-fields">
          <div>
            <label>Công dụng</label>
            <textarea placeholder="Lợi ích mang lại..." value={form.benefits || ''} onChange={(event) => setForm({ ...form, benefits: event.target.value })} />
          </div>
          <div>
            <label>Hướng dẫn sử dụng</label>
            <textarea placeholder="Cách pha hoặc sử dụng..." value={form.usage_instructions || ''} onChange={(event) => setForm({ ...form, usage_instructions: event.target.value })} />
          </div>
        </div>

        <div className="span-3 admin-check-row">
          <label className="admin-check">
            <input
              type="checkbox"
              checked={Number(form.is_featured) === 1}
              onChange={(event) => setForm({ ...form, is_featured: event.target.checked ? 1 : 0 })}
            />
            Sản phẩm nổi bật
          </label>
          {!sizes && (
            <label className="admin-check">
              <input
                type="checkbox"
                checked={Number(form.status) === 1}
                onChange={(event) => setForm({ ...form, status: event.target.checked ? 1 : 0 })}
              />
              Đang bán
            </label>
          )}
          <label className="admin-check">
            <input type="checkbox" checked={Number(form.cmpa_safe) === 1} onChange={(event) => setForm({ ...form, cmpa_safe: event.target.checked ? 1 : 0 })} />
            An toàn cho trẻ dị ứng đạm bò
          </label>
          <label className="admin-check">
            <input type="checkbox" checked={Number(form.lactose_free) === 1} onChange={(event) => setForm({ ...form, lactose_free: event.target.checked ? 1 : 0 })} />
            Không lactose
          </label>
          <label className="admin-check">
            <input type="checkbox" checked={Number(form.sell_online) === 1} onChange={(event) => setForm({ ...form, sell_online: event.target.checked ? 1 : 0 })} />
            Bán online (bỏ chọn: chỉ bán tại quầy)
          </label>
          <label className="admin-check">
            <input type="checkbox" checked={Number(form.track_expiry) === 1} onChange={(event) => setForm({ ...form, track_expiry: event.target.checked ? 1 : 0 })} />
            Theo dõi hạn sử dụng
          </label>
        </div>

        <div className="span-3 form-actions">
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={saving}
            icon={editing ? <SaveOutlined /> : <PlusOutlined />}
          >
            {editing ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới'}
          </Button>
          {editing && (
            <Button size="large" icon={<CloseOutlined />} onClick={resetFormState} disabled={saving}>
              Hủy bỏ
            </Button>
          )}
        </div>
      </form>

      <div className="panel table-wrap">
        <div className="panel-toolbar">
          <h3>Danh sách sản phẩm ({products.length})</h3>
        </div>
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Sản phẩm</th>
              <th>Giá bán</th>
              <th>Tồn kho</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {products.length ? products.map((entry) => {
              const product = entry.sizes[0];
              const blocked = entry.sizes.filter((s) => s.offline_reason);
              const clearance = entry.sizes.find((s) => !s.offline_reason && s.near_expiry_discount);
              const sizeName = (s) => (entry.isLine ? ` ${s.variant_label}` : '');
              return (
                <tr key={entry.key}>
                  <td>{entry.id}</td>
                  <td>
                    <div className="admin-media-cell">
                      <img src={imageUrl(product.image)} alt={entry.name} />
                      <div>
                        <strong>{entry.name}</strong>
                        <span className="muted block">{product.category_name} / {product.brand_name}</span>
                        {entry.isLine && <span className="muted block">{entry.sizes.length} size: {entry.sizes.map((s) => s.variant_label).join(' · ')}</span>}
                      </div>
                    </div>
                  </td>
                  <td>
                    {entry.sizes.length > 1 ? (
                      <strong>{entry.minPrice === entry.maxPrice ? money(entry.minPrice) : `${money(entry.minPrice)} – ${money(entry.maxPrice)}`}</strong>
                    ) : product.sale_price ? (
                      <div>
                        <strong className="price-highlight">{money(product.sale_price)}</strong>
                        <del className="muted block">{money(product.price)}</del>
                      </div>
                    ) : (
                      <strong>{money(product.price)}</strong>
                    )}
                  </td>
                  <td>
                    {entry.stock}
                    {entry.sizes.length > 1 && <span className="muted block">{entry.sizes.map((s) => `${s.variant_label}: ${s.stock}`).join(' · ')}</span>}
                    {blocked.map((s) => <span key={s.id} className="tone-chip bad block-chip" title="Kho còn lô nhưng bị khóa vì HSD">Ngừng bán online{sizeName(s)}</span>)}
                    {clearance && <span className="tone-chip warn block-chip">Cận date{sizeName(clearance)} −{clearance.near_expiry_discount}%</span>}
                  </td>
                  <td>
                    <Space size={6} wrap>
                      <Tag color={entry.active ? 'success' : 'default'}>
                        {entry.active ? 'Đang bán' : 'Tạm ẩn'}
                      </Tag>
                      {entry.sizes.some((s) => s.is_featured === 1) && <Tag color="gold">Hot</Tag>}
                      {Number(product.sell_online) === 0 && <Tag color="blue">Chỉ tại quầy</Tag>}
                    </Space>
                  </td>
                  <td>
                    <Space size={8}>
                      <Tooltip title="Sửa">
                        <Button type="primary" ghost shape="circle" icon={<EditOutlined />} onClick={() => edit(entry)} />
                      </Tooltip>
                      <Tooltip title="Xóa">
                        <Button danger shape="circle" icon={<DeleteOutlined />} onClick={() => remove(entry)} />
                      </Tooltip>
                    </Space>
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan="6"><div className="empty-state">Chưa có sản phẩm nào.</div></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
