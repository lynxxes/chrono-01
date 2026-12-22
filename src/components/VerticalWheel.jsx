import React, { useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';

export default function VerticalWheel({ onStep, contextLabel, valueLabel }) {
  const [offsetPx, setOffsetPx] = useState(0);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef({
    active: false,
    lastY: 0,
    accumPx: 0,
    lastTime: 0,
  });

  const stepThreshold = 20;

  const triggerStep = (dir, velocity = 1) => {
    setOffsetPx((prev) => (prev + dir * 12) % 240);
    soundEngine.playRollerDetent(velocity);
    onStep(dir);
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    soundEngine.ensureContext();
    setDragging(true);
    dragRef.current = {
      active: true,
      lastY: e.clientY,
      accumPx: 0,
      lastTime: performance.now(),
    };
  };

  const handlePointerMove = (e) => {
    const st = dragRef.current;
    if (!st.active) return;

    const now = performance.now();
    const dy = e.clientY - st.lastY;
    const dt = Math.max(8, now - st.lastTime);
    const velocity = dy / dt;

    st.lastY = e.clientY;
    st.lastTime = now;
    st.accumPx += dy;
    setOffsetPx((prev) => (prev + dy) % 240);

    while (Math.abs(st.accumPx) >= stepThreshold) {
      // Dragging UP (negative dy) increments value / moves cursor up;
      // pass natural scroll direction: dir = +1 for dragging down (next item / decrease?),
      // Wait: let's make dir explicit: +1 = UP (increase MIN/VOL, cursor UP), -1 = DOWN (decrease MIN/VOL, cursor DOWN)
      const dir = st.accumPx < 0 ? 1 : -1;
      st.accumPx += dir * stepThreshold;
      soundEngine.playRollerDetent(velocity * 7);
      onStep(dir);
    }
  };

  const handlePointerUp = (e) => {
    if (dragRef.current.active) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
    dragRef.current.active = false;
    setDragging(false);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    // Scroll wheel up (deltaY < 0) => dir +1, down => dir -1
    const dir = e.deltaY < 0 ? 1 : -1;
    triggerStep(dir, 1.15);
  };

  return (
    <div className="vwheel-module" aria-label="Machined Vertical Knurled Scroll Wheel">
      <div className="vwheel-meta-top">
        <span className="vwheel-mode-tag">{contextLabel}</span>
        <span className="vwheel-val-tag">{valueLabel}</span>
      </div>

      <div className="vwheel-frame">
        <button
          type="button"
          className="vwheel-nudge"
          aria-label="Scroll wheel up"
          onClick={() => triggerStep(1, 1)}
        >
          ▲
        </button>

        <div
          className={`vwheel-well ${dragging ? 'is-dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          role="slider"
          aria-orientation="vertical"
          aria-label={`Vertical knurled scroll wheel (${contextLabel})`}
          aria-valuetext={valueLabel}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              triggerStep(1, 1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              triggerStep(-1, 1);
            }
          }}
        >
          <div
            className="vwheel-drum"
            style={{ backgroundPosition: `0 ${offsetPx}px` }}
          >
            <div className="vwheel-sheen" />
          </div>
        </div>

        <button
          type="button"
          className="vwheel-nudge"
          aria-label="Scroll wheel down"
          onClick={() => triggerStep(-1, 1)}
        >
          ▼
        </button>
      </div>
    </div>
  );
}
