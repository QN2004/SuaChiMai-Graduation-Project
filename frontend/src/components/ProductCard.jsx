import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaBan, FaCartPlus, FaStar } from 'react-icons/fa';
import { imageUrl } from '../api/client';
import { useCart } from '../context/CartContext';
import { money } from '../utils/format';
import { formatDate, stockLabel } from '../utils/expiry';
import VariantPicker from './VariantPicker';

const fallbackImage = 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=900&q=80';

export default function ProductCard({ product: card }) {
  const { addToCart } = useCart();
  // Dòng nhiều size: thẻ mang tên dòng, chọn size tại chỗ; giá, ảnh, tồn và món bỏ vào giỏ theo size đang chọn.
  const hasVariants = card.variants?.length > 1;
  const [chosenId, setChosenId] = useState(null);
  const chosen = hasVariants ? card.variants.find((v) => v.id === (chosenId ?? card.id)) : null;
  const { variants, label, ...product } = { ...card, ...chosen };
  const price = Number(product.sale_price || product.price || 0);
  const original = Number(product.price || 0);
  const hasSale = Boolean(product.sale_price) && original > price;
  const discount = hasSale ? Math.round(((original - price) / original) * 100) : 0;
  const rating = Number(product.average_rating || 0);
  const reviews = Number(product.review_count || 0);
  const outOfStock = Number(product.stock) <= 0;
  const clearance = !outOfStock && product.near_expiry_discount ? Number(product.near_expiry_discount) : 0;
  const title = hasVariants ? product.variant_group : product.name;

  return (
    <article className={`product-card${outOfStock ? ' is-sold-out' : ''}`}>
      <Link to={`/products/${product.slug}`} className="product-image">
        <img
          src={imageUrl(product.image)}
          alt={title}
          loading="lazy"
          width="400"
          height="400"
          onError={(event) => {
            event.currentTarget.src = fallbackImage;
          }}
        />
        {hasSale && !outOfStock && (
          <span className="badge">
            {discount > 0 ? `-${discount}%` : 'Khuyến mãi'}
          </span>
        )}
        {outOfStock && <span className={`sold-out-badge${product.offline_reason ? ' is-offline' : ''}`}>{stockLabel(product)}</span>}
        {clearance > 0 && <span className="near-expiry-badge">Cận date −{clearance}%</span>}
      </Link>

      <div className="product-body">
        <div className="product-brand">{product.brand_name || 'Sữa Chi Mai'}</div>
        <Link to={`/products/${product.slug}`} className="product-name">{title}</Link>
        {hasVariants && <VariantPicker variants={card.variants} currentId={product.id} onSelect={setChosenId} compact />}

        <div className="product-meta-row">
          {reviews > 0 ? (
            <div className="rating">
              <FaStar />
              <span>{rating.toFixed(1)}</span>
              <em>({reviews})</em>
            </div>
          ) : (
            <div className="rating rating-empty">Chưa có đánh giá</div>
          )}
        </div>

        <div className="price-row">
          <strong>{money(price)}</strong>
          {hasSale && <del>{money(original)}</del>}
        </div>
        {clearance > 0 && (
          <span className="cart-line-split">
            Lô cận date (HSD {formatDate(product.next_expiry_date)}): {money(Math.round((price * (100 - clearance)) / 100))}
          </span>
        )}

        {outOfStock ? (
          <button type="button" className="btn sold-out-btn full product-cart-btn" disabled>
            <FaBan />
            {stockLabel(product)}
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Thêm ${product.name} vào giỏ`}
            className="btn primary full product-cart-btn"
            onClick={() => addToCart(product, 1)}
          >
            <FaCartPlus />
            Thêm vào giỏ
          </button>
        )}
      </div>
    </article>
  );
}
