import { useEffect, useRef, useState } from "react";

const colors = {
  good: "var(--p-color-bg-fill-success)",
  need_improve: "var(--p-color-bg-fill-warning)",
  bad: "var(--p-color-bg-fill-critical)",
};

export function getAuditRank(score, label) {
  const goodAt = label === "SEO" ? 90 : 80;
  return score >= goodAt ? "good" : score >= 50 ? "need_improve" : "bad";
}

export function AuditScoreGauge({ label, score, rank, size = 96 }) {
  const value = Math.min(100, Math.max(0, Math.round(Number(score) || 0)));
  const [display, setDisplay] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      current.current = value;
      setDisplay(value);
      return;
    }

    const start = performance.now();
    let frame;
    const animate = (time) => {
      const fraction = Math.min(1, Math.max(0, time - start) / 700);
      current.current = Math.round(from + (value - from) * (1 - (1 - fraction) ** 3));
      setDisplay(current.current);
      if (fraction < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  const arc = "M 21.716 78.284 A 40 40 0 1 1 78.284 78.284";
  return (
    <svg
      width={size}
      height={size * 0.9}
      viewBox="0 0 100 90"
      role="img"
      aria-label={`${label} ${value}/100`}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      <g fill="none" strokeWidth="9" strokeLinecap="round">
        <path d={arc} stroke="var(--p-color-border-secondary)" />
        {display > 0 && (
          <path
            d={arc}
            pathLength="100"
            stroke={colors[rank] || colors[getAuditRank(value, label)]}
            strokeDasharray="100"
            strokeDashoffset={100 - display}
          />
        )}
      </g>
      <g textAnchor="middle" fontWeight="600" aria-hidden="true">
        <text x="50" y="43" fontSize="11" fill="var(--p-color-text-secondary)">{label}</text>
        <text x="50" y="69" fontSize="25" fontWeight="700" fill="var(--p-color-text)"
          style={{ fontVariantNumeric: "tabular-nums" }}>
          {display}
        </text>
        {size > 96 && (
          <text x="50" y="84" fontSize="10" fill="var(--p-color-text-secondary)">/ 100</text>
        )}
      </g>
    </svg>
  );
}
