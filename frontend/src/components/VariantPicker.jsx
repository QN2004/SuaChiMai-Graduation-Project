import { Link } from 'react-router-dom';
import { money } from '../utils/format';

const kg = (value) => String(Number(value)).replace('.', ',');
const fitText = ({ fit_min_kg: min, fit_max_kg: max }) => {
  if (min && max) return `${kg(min)}–${kg(max)} kg`;
  if (max) return `dưới ${kg(max)} kg`;
  return min ? `từ ${kg(min)} kg` : '';
};

// Trên trang chi tiết, chọn size là chuyển sang trang của size đó; trên thẻ sản phẩm (có onSelect)
// chỉ đổi size đang chọn tại chỗ.
export default function VariantPicker({ variants, currentId, onSelect, compact = false, label = 'Chọn size' }) {
  if (!variants?.length) return null;
  return (
    <div className={`variant-picker${compact ? ' is-compact' : ''}`}>
      {!compact && <div className="variant-label">{label}</div>}
      <div className="variant-options" role="group" aria-label={label}>
        {variants.map((variant) => {
          const fit = fitText(variant);
          const soldOut = Number(variant.stock) <= 0;
          const price = money(Number(variant.sale_price || variant.price));
          const active = variant.id === currentId;
          const props = {
            className: `variant-chip${active ? ' is-active' : ''}${soldOut ? ' is-out' : ''}`,
            title: [fit, price, soldOut ? 'Hết hàng' : ''].filter(Boolean).join(' · ')
          };
          const content = (
            <>
              <strong>{variant.label}</strong>
              {!compact && <small>{soldOut ? 'Hết hàng' : fit || price}</small>}
            </>
          );
          return onSelect ? (
            <button key={variant.id} type="button" aria-pressed={active} onClick={() => onSelect(variant.id)} {...props}>{content}</button>
          ) : (
            <Link key={variant.id} to={`/products/${variant.slug}`} replace aria-current={active ? 'true' : undefined} {...props}>{content}</Link>
          );
        })}
      </div>
    </div>
  );
}
