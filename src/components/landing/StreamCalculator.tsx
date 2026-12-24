"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, TimerReset } from "lucide-react";
import { cn, formatDuration, formatNumber } from "@/lib/format";

const DURATIONS = [
  { id: "10m", label: "10 min", seconds: 600 },
  { id: "1h", label: "1 hour", seconds: 3600 },
  { id: "1d", label: "1 day", seconds: 86400 },
  { id: "7d", label: "7 days", seconds: 604800 },
  { id: "30d", label: "30 days", seconds: 2592000 },
  { id: "90d", label: "90 days", seconds: 7776000 },
] as const;

type DurationId = (typeof DURATIONS)[number]["id"];

export function StreamCalculator() {
  const [amount, setAmount] = useState(6000);
  const [durationId, setDurationId] = useState<DurationId>("30d");
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [previewSpeed, setPreviewSpeed] = useState(true);
  const elapsedRef = useRef(0);

  const duration = useMemo(
    () => DURATIONS.find((item) => item.id === durationId)?.seconds ?? 2592000,
    [durationId],
  );

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.min(0.18, (now - last) / 1000);
      last = now;
      const advance = previewSpeed ? (duration / 20) * delta : delta;
      setElapsed((value) => Math.min(duration, value + advance));
    }, 90);
    return () => window.clearInterval(interval);
  }, [playing, previewSpeed, duration]);

  useEffect(() => {
    if (elapsed >= duration && playing) {
      setPlaying(false);
    }
  }, [duration, elapsed, playing]);

  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const progress = duration > 0 ? Math.min(1, elapsed / duration) : 0;
  const accrued = safeAmount * progress;
  const remaining = Math.max(0, safeAmount - accrued);
  const perSecond = safeAmount / duration;
  const perHour = perSecond * 3600;
  const perDay = perSecond * 86400;
  const complete = progress >= 0.9999;

  const chooseDuration = (id: DurationId) => {
    setDurationId(id);
    setElapsed(0);
    setPlaying(true);
  };

  const reset = () => {
    setElapsed(0);
    setPlaying(true);
  };

  return (
    <section className="landing-section calculator-section" id="streaming">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">Live streaming experience</p>
            <h2 className="section-title">
              Why wait
              <br />
              for payday?
            </h2>
          </div>
          <p className="section-copy">
            People work continuously. Compensation can move continuously too. Set an
            allocation and a schedule, then watch how a confidential stream accrues.
          </p>
        </div>

        <div className="calculator-grid reveal">
          <div className="calculator-controls graphite-card">
            <div className="calculator-controls-head">
              <span className="micro-label">Local simulation</span>
              <span className="pill pill-dark">
                <span className={cn("dot", playing && !complete ? "dot-lime" : "dot-muted")} />
                {complete ? "Complete" : playing ? "Flowing" : "Paused"}
              </span>
            </div>

            <label className="field calculator-amount-field">
              <span className="field-label">Total allocation</span>
              <span className="input-shell input-shell-large">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={100}
                  value={Number.isFinite(amount) ? amount : ""}
                  onChange={(event) => setAmount(Number(event.target.value))}
                  aria-label="Total allocation"
                />
                <span className="input-suffix">cUSDC</span>
              </span>
            </label>

            <div className="field">
              <span className="field-label">Duration</span>
              <div className="segmented segmented-dark duration-presets" role="group" aria-label="Stream duration">
                {DURATIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn("segment", durationId === item.id && "is-active")}
                    onClick={() => chooseDuration(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="calculator-toggle-row">
              <div>
                <span className="field-label">Time acceleration</span>
                <p className="field-hint">The preview compresses the full schedule into 20 seconds.</p>
              </div>
              <div className="segmented segmented-dark segmented-compact" role="group" aria-label="Preview speed">
                <button
                  type="button"
                  className={cn("segment", !previewSpeed && "is-active")}
                  onClick={() => setPreviewSpeed(false)}
                >
                  Real time
                </button>
                <button
                  type="button"
                  className={cn("segment", previewSpeed && "is-active")}
                  onClick={() => setPreviewSpeed(true)}
                >
                  Preview
                </button>
              </div>
            </div>

            <div className="calculator-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (complete) setElapsed(0);
                  setPlaying((value) => !value);
                }}
              >
                {playing ? <Pause size={16} /> : <Play size={16} />}
                {playing ? "Pause" : complete ? "Replay" : "Play"}
              </button>
              <button type="button" className="btn btn-dark-outline" onClick={reset}>
                <RotateCcw size={16} />
                Reset
              </button>
            </div>

            <p className="fine-print">
              Local simulation only. No real funds are moving. Onchain settlement uses
              integer token units and confirmed block timestamps.
            </p>
          </div>

          <div className="calculator-display graphite-card">
            <div className="calculator-display-top">
              <span className="micro-label">Accrued earnings</span>
              <span className="mono calculator-token-badge">
                <TimerReset size={14} />
                {formatDuration(duration)}
              </span>
            </div>

            <div className="calculator-big-number" aria-live="off">
              <span>{formatNumber(accrued, 6)}</span>
              <small>cUSDC</small>
            </div>

            <div className="calculator-track" aria-hidden="true">
              <div className="calculator-track-labels">
                <span>Start</span>
                <span>{Math.round(progress * 100)}%</span>
                <span>Complete</span>
              </div>
              <div className="calculator-track-rail">
                <span className="calculator-track-fill" style={{ width: `${progress * 100}%` }} />
                <span className="calculator-track-marker" style={{ left: `${progress * 100}%` }}>
                  <i />
                </span>
              </div>
            </div>

            <div className="calculator-stats">
              <div>
                <span>Per second</span>
                <strong>{formatNumber(perSecond, 6)}</strong>
              </div>
              <div>
                <span>Per hour</span>
                <strong>{formatNumber(perHour, 4)}</strong>
              </div>
              <div>
                <span>Per day</span>
                <strong>{formatNumber(perDay, 2)}</strong>
              </div>
              <div>
                <span>Remaining</span>
                <strong>{formatNumber(remaining, 2)}</strong>
              </div>
            </div>

            <div className="calculator-example-line">
              <span className="dot dot-lime" />
              <span>
                {formatNumber(safeAmount, 2)} cUSDC over {formatDuration(duration)} ·{" "}
                {formatNumber(perDay, 2)} cUSDC every day
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
