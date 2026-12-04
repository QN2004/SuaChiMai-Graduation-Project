import { useMemo } from 'react';
import { qrImage } from './qrimage';

export default function QrCode({ text, label, className }) {
  const { size, path } = useMemo(() => qrImage(text), [text]);
  return (
    <svg className={className} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
