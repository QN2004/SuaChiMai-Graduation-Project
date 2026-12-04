// Tin đẩy từ máy chủ (SSE). Đọc bằng fetch vì EventSource không gửi được token đăng nhập.
export const parseEvents = (buffer) => {
  const blocks = buffer.split('\n\n');
  const rest = blocks.pop();
  const events = blocks.flatMap((block) => {
    const field = (name) => block.split('\n').find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2);
    return field('event') ? [{ event: field('event'), data: JSON.parse(field('data') || 'null') }] : [];
  });
  return { events, rest };
};

// Giữ một kết nối tới máy chủ, đứt thì nối lại. Trả hàm ngắt.
export const keepStream = (url, { token, onOpen, onEvent, onClose, retryMs = 5000 }) => {
  const controller = new AbortController();
  const run = async () => {
    while (!controller.signal.aborted) {
      try {
        const response = await fetch(url, { headers: { Authorization: `Bearer ${token()}` }, signal: controller.signal });
        if (!response.ok) throw new Error(`stream ${response.status}`);
        onOpen();
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const parsed = parseEvents(buffer + value);
          buffer = parsed.rest;
          parsed.events.forEach(onEvent);
        }
      } catch {
        // mất mạng hoặc đã ngắt: vòng lặp quyết định nối lại
      }
      if (controller.signal.aborted) return;
      onClose();
      await new Promise((resolve) => setTimeout(resolve, retryMs));
    }
  };
  run();
  return () => controller.abort();
};
