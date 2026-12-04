// Máy quầy giữ một kết nối đẩy (SSE). Cửa hàng mất liên lạc thì máy chủ không biết hàng nào đã ra
// khỏi quầy, nên web chuyển sang thận trọng với hàng còn ít.
const envConfig = () => ({
  open: process.env.STORE_OPEN || '07:00-21:00',
  graceMs: Number(process.env.GUARD_GRACE_MS) || 60000,
  threshold: Number(process.env.GUARD_THRESHOLD) || 5
});

const minutes = (text) => text.split(':').reduce((hours, part) => hours * 60 + Number(part), 0);
const isOpen = (hours, nowMs) => {
  const [from, to] = hours.split('-').map(minutes);
  const now = minutes(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(nowMs));
  return now >= from && now < to;
};

export const createPresence = ({ now = Date.now, config = envConfig } = {}) => {
  const counters = new Set();
  // null: chưa quầy nào từng kết nối kể từ khi máy chủ chạy, cửa hàng chưa dùng quầy thì không chặn web.
  let lostAt = null;
  return {
    join(send) {
      const counter = { send };
      counters.add(counter);
      return () => {
        if (counters.delete(counter) && !counters.size) lostAt = now();
      };
    },
    broadcast(event, data) {
      for (const counter of counters) counter.send(event, data);
    },
    cautious() {
      const { open, graceMs } = config();
      return !counters.size && lostAt !== null && now() - lostAt > graceMs && isOpen(open, now());
    },
    threshold: () => config().threshold || 5
  };
};

export const presence = createPresence();
