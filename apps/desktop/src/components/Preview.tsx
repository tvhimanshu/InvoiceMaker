import { useEffect, useRef, useState } from 'react';

const A4_WIDTH_PX = 794; // 210mm at 96dpi
const A4_HEIGHT_PX = 1123;

/** Live, scaled A4 preview of the invoice HTML. Sandboxed: no scripts run. */
export function Preview({ html }: { html: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, (entry.contentRect.width - 24) / A4_WIDTH_PX)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="preview" ref={wrap}>
      <div className="preview-page" style={{ width: A4_WIDTH_PX * scale, height: A4_HEIGHT_PX * scale }}>
        <iframe
          title="Invoice preview"
          sandbox=""
          srcDoc={html}
          style={{ width: A4_WIDTH_PX, height: A4_HEIGHT_PX, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}
