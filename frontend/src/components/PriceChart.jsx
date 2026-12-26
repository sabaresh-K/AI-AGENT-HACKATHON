import React, { useState } from 'react';
import { MandiPin3D } from './Icons3D';

export default function PriceChart({ chartData, decisionCard, lang = 'ta' }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!chartData || !chartData.history || chartData.history.length === 0) {
    return (
      <div className="bento-card chart-empty">
        <div className="empty-icon">📈</div>
        <h3>{lang === 'ta' ? 'சந்தை விலை & கணிப்பு வரைபடம்' : 'Price Trend & 7-Day Forecast'}</h3>
        <p className="muted">
          {lang === 'ta'
            ? 'பயிர் மற்றும் சந்தையைத் தேர்ந்தெடுத்தவுடன் கடந்த 30 நாட்கள் + 7 நாள் கணிப்பு இங்கே தோன்றும்.'
            : 'Choose a crop and mandi to inspect the 30-day trend, STL baseline, and 7-day forecast.'}
        </p>
      </div>
    );
  }

  const history = chartData.history.slice(-30);
  const forecast = chartData.forecast || [];
  const combined = [
    ...history.map((h) => ({
      date: h.date,
      price: Number(h.modal_price),
      trend: Number(h.trend || h.modal_price),
      isForecast: false,
      isAnomaly: Boolean(h.is_anomaly),
    })),
    ...forecast.map((f) => ({
      date: f.date,
      price: Number(f.projected_price),
      lower: Number(f.lower_bound),
      upper: Number(f.upper_bound),
      isForecast: true,
      isAnomaly: false,
    })),
  ];

  const allVals = combined.flatMap((d) =>
    d.isForecast ? [d.price, d.lower || d.price, d.upper || d.price] : [d.price, d.trend || d.price]
  );
  const minVal = Math.max(0, Math.floor(Math.min(...allVals) * 0.92));
  const maxVal = Math.ceil(Math.max(...allVals) * 1.08) || 100;

  const W = 720;
  const H = 265;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xFor = (i) => padL + (i / Math.max(combined.length - 1, 1)) * plotW;
  const yFor = (v) => padT + ((maxVal - v) / Math.max(maxVal - minVal, 1)) * plotH;

  const histPoints = combined.filter((d) => !d.isForecast);
  const fcPoints = combined.filter((d) => d.isForecast);
  const histOffset = histPoints.length - 1;

  const histLine = histPoints.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(d.price).toFixed(1)}`).join(' ');
  const histArea = `${histLine} L ${xFor(histPoints.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const trendLine = histPoints.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(d.trend).toFixed(1)}`).join(' ');

  const fcLine =
    fcPoints.length > 0 && histPoints.length > 0
      ? `M ${xFor(histOffset).toFixed(1)} ${yFor(histPoints[histOffset].price).toFixed(1)} ` +
        fcPoints.map((d, idx) => `L ${xFor(histOffset + 1 + idx).toFixed(1)} ${yFor(d.price).toFixed(1)}`).join(' ')
      : '';

  const bandPointsTop = fcPoints.map((d, idx) => `${xFor(histOffset + 1 + idx).toFixed(1)},${yFor(d.upper).toFixed(1)}`);
  const bandPointsBot = [...fcPoints]
    .reverse()
    .map((d, rIdx) => {
      const idx = fcPoints.length - 1 - rIdx;
      return `${xFor(histOffset + 1 + idx).toFixed(1)},${yFor(d.lower).toFixed(1)}`;
    });
  const fcBand =
    fcPoints.length > 0 && histPoints.length > 0
      ? `M ${xFor(histOffset).toFixed(1)},${yFor(histPoints[histOffset].price).toFixed(1)} L ${bandPointsTop.join(' L ')} L ${bandPointsBot.join(' L ')} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minVal + (maxVal - minVal) * t));
  const hovered = hoverIdx !== null ? combined[hoverIdx] : combined[combined.length - 1];
  const nearby = decisionCard?.nearby_options?.slice(0, 5) || [];

  return (
    <section className="bento-card chart-section">
      <div className="section-head-row">
        <div>
          <h3 className="card-title">
            📈 {chartData.crop} — {chartData.mandi}
          </h3>
          <span className="muted-sm">
            {lang === 'ta' ? 'கடந்த 30 நாட்கள் + 7 நாள் கணிப்பு (₹/குவிண்டால்)' : '30-Day History & 7-Day Projection (₹/Quintal)'}
          </span>
        </div>
        <div className="chart-badges">
          <span className={`prov-badge ${chartData.is_demo ? 'badge-demo' : 'badge-live'}`}>
            {chartData.is_demo ? '⚠️ Demo data' : '🟢 Live data'}
          </span>
          {hovered && (
            <span className="readout-pill">
              {hovered.date} • <strong>₹{Math.round(hovered.price)}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="chart-canvas-box">
        <svg viewBox={`0 0 ${W} ${H}`} className="price-svg" role="img" aria-label="Price chart">
          <defs>
            <linearGradient id="areaGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16a34a" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#16a34a" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((val) => (
            <g key={val}>
              <line x1={padL} y1={yFor(val)} x2={W - padR} y2={yFor(val)} stroke="#e2ece6" strokeDasharray="3 3" />
              <text x={padL - 8} y={yFor(val) + 4} textAnchor="end" fontSize="11" fill="#64748b">
                ₹{val}
              </text>
            </g>
          ))}

          {fcBand && <path d={fcBand} fill="rgba(217, 119, 6, 0.14)" />}
          <path d={histArea} fill="url(#areaGreen)" />
          <path d={trendLine} fill="none" stroke="#0284c7" strokeWidth="1.8" strokeDasharray="5 4" />
          <path d={histLine} fill="none" stroke="#15803d" strokeWidth="2.8" strokeLinejoin="round" />
          {fcLine && <path d={fcLine} fill="none" stroke="#d97706" strokeWidth="2.6" strokeDasharray="6 3" />}

          {hoverIdx !== null && (
            <line
              x1={xFor(hoverIdx)}
              y1={padT}
              x2={xFor(hoverIdx)}
              y2={padT + plotH}
              stroke="#94a3b8"
              strokeDasharray="3 3"
            />
          )}

          {combined.map((d, idx) => (
            <g key={`${d.date}_${idx}`}>
              {(d.isAnomaly || d.isForecast || idx === histPoints.length - 1 || hoverIdx === idx) && (
                <circle
                  cx={xFor(idx)}
                  cy={yFor(d.price)}
                  r={hoverIdx === idx ? 6 : d.isAnomaly ? 5 : 3.5}
                  fill={d.isAnomaly ? '#dc2626' : d.isForecast ? '#d97706' : '#15803d'}
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              )}
              <rect
                x={xFor(idx) - plotW / Math.max(combined.length * 2, 2)}
                y={padT}
                width={plotW / Math.max(combined.length, 1)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          ))}

          {[0, Math.floor(histPoints.length / 2), histPoints.length - 1, combined.length - 1]
            .filter((v, idx, arr) => v >= 0 && v < combined.length && arr.indexOf(v) === idx)
            .map((idx) => (
              <text key={idx} x={xFor(idx)} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#64748b">
                {combined[idx].date.slice(5)}
              </text>
            ))}
        </svg>

        <div className="legend-strip">
          <span><i className="lg-dot lg-green" /> {lang === 'ta' ? 'சந்தை விலை' : 'Modal Price'}</span>
          <span><i className="lg-dot lg-blue" /> {lang === 'ta' ? 'STL போக்கு' : 'STL Trend'}</span>
          <span><i className="lg-dot lg-amber" /> {lang === 'ta' ? '7 நாள் கணிப்பு' : '7-Day Forecast'}</span>
          <span><i className="lg-dot lg-red" /> {lang === 'ta' ? 'விலை மாற்றம்' : 'Anomaly'}</span>
        </div>
      </div>

      {nearby.length > 0 && (
        <div className="nearby-section">
          <div className="section-head-row" style={{ marginBottom: 10 }}>
            <span className="inline-row">
              <MandiPin3D size={24} />
              <strong>{lang === 'ta' ? 'அருகிலுள்ள மண்டிகள் ஒப்பீடு' : 'Nearby Mandis Price & Distance'}</strong>
            </span>
            <span className="transport-chip">
              {decisionCard.transport_cost_included
                ? lang === 'ta'
                  ? '✓ போக்குவரத்து செலவு சேர்க்கப்பட்டது'
                  : '✓ Transport cost included'
                : lang === 'ta'
                ? '⚠️ போக்குவரத்து செலவு சேர்க்கப்படவில்லை'
                : '⚠️ Transport cost NOT included'}
            </span>
          </div>

          <div className="nearby-list">
            {nearby.map((n) => {
              const maxP = Math.max(...nearby.map((x) => x.modal_price), decisionCard.modal_price || 1);
              const pct = Math.max(18, Math.round((n.modal_price / maxP) * 100));
              return (
                <div className="nearby-item" key={n.market}>
                  <div className="nearby-name-col">
                    <strong>{n.market}</strong>
                    <span className="muted-sm">{n.distance_km} km</span>
                  </div>
                  <div className="nearby-progress-track">
                    <div className="nearby-progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="nearby-price-col">
                    <strong>₹{n.modal_price}</strong>
                    <span className={n.price_diff >= 0 ? 'txt-up' : 'txt-down'}>
                      {n.price_diff >= 0 ? `+₹${n.price_diff}` : `-₹${Math.abs(n.price_diff)}`}
                    </span>
                    {n.transport_cost_included && (
                      <span className="net-pill">
                        Net {n.net_gain >= 0 ? `+₹${n.net_gain}` : `-₹${Math.abs(n.net_gain)}`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
