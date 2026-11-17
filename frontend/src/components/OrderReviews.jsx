import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaStar } from 'react-icons/fa';
import api, { imageUrl } from '../api/client';
import { useUiFeedback } from '../context/UiFeedbackContext';
import { useFetch } from '../hooks/useFetch';

const ratingText = ['', 'Rất tệ', 'Chưa hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'];
const MAX_COMMENT = 1000;

export function Stars({ value, size = 16 }) {
  return (
    <span className="review-stars" aria-label={`${value}/5 sao`}>
      {[1, 2, 3, 4, 5].map((n) => <FaStar key={n} size={size} className={n <= value ? 'on' : ''} />)}
    </span>
  );
}

function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="star-picker" role="radiogroup" aria-label="Chọn số sao" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} sao – ${ratingText[n]}`}
          className={n <= shown ? 'on' : ''}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
        >
          <FaStar size={26} />
        </button>
      ))}
      <span className="star-picker-text">{shown ? ratingText[shown] : 'Chọn số sao'}</span>
    </div>
  );
}

function ReviewForm({ product, onDone, onCancel }) {
  const { toast } = useUiFeedback();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!rating) {
      toast('Vui lòng chọn số sao', 'error');
      return;
    }
    setSending(true);
    try {
      const res = await api.post('/reviews', { product_id: product.product_id, rating, comment });
      toast('Cảm ơn bạn đã đánh giá');
      onDone(res.data);
    } catch (err) {
      toast(err.message || 'Không gửi được đánh giá', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="review-form" onSubmit={submit}>
      <StarPicker value={rating} onChange={setRating} />
      <textarea
        value={comment}
        maxLength={MAX_COMMENT}
        rows={3}
        placeholder="Chia sẻ cảm nhận: bé có hợp không, đóng gói, hạn sử dụng khi nhận…"
        onChange={(event) => setComment(event.target.value)}
      />
      <div className="review-form-actions">
        <small>{comment.length}/{MAX_COMMENT}</small>
        <button className="btn ghost" type="button" onClick={onCancel} disabled={sending}>Để sau</button>
        <button className="btn primary" type="submit" disabled={sending}>{sending ? 'Đang gửi…' : 'Gửi đánh giá'}</button>
      </div>
    </form>
  );
}

// Đánh giá sản phẩm của một đơn đã hoàn thành: mỗi sản phẩm một lần.
export default function OrderReviews({ items }) {
  const mine = useFetch(() => api.get('/reviews/mine'), []);
  const [openId, setOpenId] = useState(null);

  // Một sản phẩm có thể tách nhiều dòng theo lô (FEFO); chỉ đánh giá một lần.
  const products = [...new Map(items.map((item) => [Number(item.product_id), item])).values()];
  const reviewed = new Map((mine.data || []).map((review) => [Number(review.product_id), review]));
  const remaining = products.filter((p) => !reviewed.has(Number(p.product_id))).length;

  const done = (review) => {
    mine.setData([review, ...(mine.data || [])]);
    setOpenId(null);
  };

  return (
    <section className="order-detail-card order-review-card">
      <div className="order-section-heading">
        <div>
          <h2>Đánh giá sản phẩm</h2>
          <p>{mine.loading && !mine.data ? 'Đang tải…' : remaining ? `Còn ${remaining} sản phẩm chưa đánh giá` : 'Bạn đã đánh giá tất cả sản phẩm trong đơn'}</p>
        </div>
      </div>
      <ul className="order-review-list">
        {products.map((product) => {
          const id = Number(product.product_id);
          const review = reviewed.get(id);
          return (
            <li key={id}>
              <div className="order-review-head">
                <img src={imageUrl(product.image)} alt="" />
                <div>
                  <strong>{product.base_name || product.product_name}</strong>
                  {review ? (
                    <div className="order-review-mine">
                      <Stars value={review.rating} />
                      {Number(review.status) !== 1 && <span className="tone-chip off">Đang ẩn</span>}
                      {review.comment && <p>{review.comment}</p>}
                    </div>
                  ) : product.slug ? (
                    <Link className="small muted" to={`/products/${product.slug}`}>Xem sản phẩm</Link>
                  ) : null}
                </div>
                {!review && openId !== id && (
                  <button className="btn primary order-review-open" type="button" onClick={() => setOpenId(id)}>
                    <FaStar /> Viết đánh giá
                  </button>
                )}
              </div>
              {!review && openId === id && <ReviewForm product={product} onDone={done} onCancel={() => setOpenId(null)} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
