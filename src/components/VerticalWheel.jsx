import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';

export default function VerticalWheel({ onStep, contextLabel, valueLabel }) {
  const [offsetPx, setOffsetPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const slotRef = useRef(null);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const dragRef = useRef({
    active: false,
    lastY: 0,
    accumPx: 0,
    lastTime: 0,
  });

  const stepThreshold = 18;

  const triggerStep = (dir, velocity = 1) => {
    setOffsetPx((prev) => (prev - dir * 10) % 240);
    soundEngine.playRollerDetent(velocity);
    onStepRef.current(dir);
  };

  // Attach native non-passive wheel listener to prevent console warnings on mousewheel scroll
  useEffect(() => {
    const el = slotRef.current;
    if (!el) return undefined;
    const onNativeWheel = (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      setOffsetPx((prev) => (prev - dir * 10) % 240);
      soundEngine.playRollerDetent(1.15);
      onStepRef.current(dir);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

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
      const dir = st.accumPx < 0 ? 1 : -1;
      st.accumPx += dir * stepThreshold;
      soundEngine.playRollerDetent(velocity * 7);
      onStepRef.current(dir);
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

  return (
    <div className="vwheel-module" aria-label="Machined Cylindrical Knurled Scroll Roller">
      <div className="vwheel-meta-top">
        <span className="vwheel-mode-tag">{contextLabel}</span>
        <span className="vwheel-val-tag">{valueLabel}</span>
      </div>

      <div className="vwheel-housing">
        <div
          ref={slotRef}
          className={`vwheel-slot ${dragging ? 'is-dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="slider"
          aria-orientation="vertical"
          aria-label={`Machined diamond-knurled roller (${contextLabel})`}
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
            className="vwheel-cylinder"
            style={{ backgroundPosition: `0 ${offsetPx}px, 0 ${offsetPx}px, 0 ${offsetPx}px` }}
          >
            <div className="vwheel-diamond-mesh" style={{ backgroundPosition: `0 ${offsetPx}px` }} />
            <div className="vwheel-cyl-lighting" />
          </div>
          <div className="vwheel-slot-bevel" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
