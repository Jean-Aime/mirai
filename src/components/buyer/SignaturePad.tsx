"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/**
 * Draw-on-screen signature pad. Emits a trimmed PNG data URL, or null when cleared.
 */
export function SignaturePad({
  onChange,
  disabled = false,
  height = 170,
}: {
  onChange: (dataUrl: string | null) => void;
  disabled?: boolean;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const hasInkRef = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  function paintBackground(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(300, Math.floor((rect.width || 320) * ratio));
    canvas.height = Math.floor(height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0A1622";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);

  function pointFromEvent(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    drawing.current = true;
    lastPoint.current = pointFromEvent(event);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const last = lastPoint.current;
    if (!ctx || !last) return;
    event.preventDefault();
    const next = pointFromEvent(event);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    lastPoint.current = next;
    if (!hasInkRef.current) {
      hasInkRef.current = true;
      setHasInk(true);
    }
  }

  function finishStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    lastPoint.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (hasInkRef.current) {
      onChange(canvas.toDataURL("image/png"));
    }
  }

  function clear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintBackground(canvas);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0A1622";
    }
    hasInkRef.current = false;
    lastPoint.current = null;
    setHasInk(false);
    onChange(null);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] text-[#8CA3BA]">Draw your signature with your mouse, finger or stylus.</p>
        <button
          type="button"
          onClick={clear}
          disabled={disabled || !hasInk}
          className="btn btn-ghost btn-sm"
        >
          Clear
        </button>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="Signature drawing area"
        style={{ height, touchAction: "none" }}
        className={`mt-2 w-full cursor-crosshair rounded-xl border border-white/15 bg-white ${
          disabled ? "cursor-not-allowed opacity-60" : ""
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onPointerLeave={finishStroke}
      />
      <p className="mt-1.5 text-[11px] text-[#8CA3BA]">
        {hasInk ? "Signature captured. You can clear it to draw again." : "No signature yet."}
      </p>
    </div>
  );
}
