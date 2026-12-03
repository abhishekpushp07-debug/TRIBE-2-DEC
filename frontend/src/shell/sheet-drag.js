// Drag-to-dismiss for the Create sheet (tribe-design §6, mirrored from mobile create-sheet.tsx): 1:1 downward,
// rubber-band upward (max 32 px), dismiss past min(64 px, 15 % of the height) or on a downward flick > 500 px/s.
// Reduced motion maps the drag to opacity instead of translate. Taps on buttons in the header are not drags.
import { useEffect, useRef, useState } from "react";

const RUBBER = 32;
const FLICK = 500;
const SLOP = 6;

export function dismissThreshold(sheetHeight) {
  return Math.min(64, sheetHeight * 0.15);
}

export function useSheetDrag({ open, reduced, onDismiss }) {
  const sheetRef = useRef(null);
  const g = useRef(null);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (open) setDy(0);
  }, [open]);

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    g.current = { startY: e.clientY, active: false, samples: [{ y: 0, t: e.timeStamp }], h: sheetRef.current?.offsetHeight || 1 };
  };
  const onPointerMove = (e) => {
    const s = g.current;
    if (!s) return;
    const raw = e.clientY - s.startY;
    if (!s.active && Math.abs(raw) < SLOP) return;
    if (!s.active) {
      s.active = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragging(true);
    }
    s.samples = [...s.samples.filter((x) => e.timeStamp - x.t < 100), { y: raw, t: e.timeStamp }];
    setDy(raw >= 0 ? raw : -RUBBER * (1 - Math.exp(raw / RUBBER)));
  };
  const onPointerUp = (e) => {
    const s = g.current;
    g.current = null;
    if (!s?.active) return;
    setDragging(false);
    const last = s.samples[s.samples.length - 1];
    const first = s.samples[0];
    const held = e.timeStamp - last.t > 120;
    const v = held || last.t === first.t ? 0 : ((last.y - first.y) / (last.t - first.t)) * 1000;
    if (last.y > dismissThreshold(s.h) || (v > FLICK && last.y > 8)) onDismiss();
    else setDy(0);
  };

  const style = dy === 0 && !dragging
    ? undefined
    : reduced
      ? { opacity: 1 - Math.min(0.6, Math.max(0, dy) / (sheetRef.current?.offsetHeight || 1)) }
      : { transform: `translateY(${dy}px)`, transition: dragging ? "none" : "transform 400ms var(--ease-out)" };

  return {
    sheetRef,
    style,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
