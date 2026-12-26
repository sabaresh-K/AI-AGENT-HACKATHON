import React, { useState } from 'react';
import { trCrop, trMandi } from '../i18n';
import { BarChart3D, MandiPin3D } from './Icons3D';

export default function PriceChart({ chartData, decisionCard, lang = 'ta' }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!chartData || !chartData.history || chartData.history.length === 0) {
    return (
      <section className="rgb-card card-3d-tilt chart-empty">
        <h3 className="card-heading">{lang === 'ta' ? 'சந்தை விலை & கணிப்பு' : 'Price & Forecast Chart'}</h3>
        <p className="muted">
          {lang === 'ta'
            ? 'பயிர் மற்றும் சந்தையைத் தேர்ந்தெடுத்து விலை போக்கைப் பார்க்கவும்.'
            : 'Select a crop and mandi to display the 30-day trend and 7-day projection.'}
        </p>
      </section>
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
    <section className="rgb-card card-3d-tilt chart-block">
      <div className="section-head">
        <div className="inline-row">
          <BarChart3D size={28} />
          <div>
            <h3 className="card-heading">{trCrop(chartData.crop, lang)} • {trMandi(chartData.mandi, lang)}</h3>
            <span className="muted-sm">
              {lang === 'ta' ? 'கடந்த 30 நாட்கள் + 7 நாள் கணிப்பு (₹/குவிண்டால்)' : '30-Day Trend + 7-Day Projection (₹/Quintal)'}
            </span>
          </div>
        </div>
        <div className="inline-row">
          <span className={`status-pill ${chartData.is_demo ? 'pill-red' : 'pill-green'}`}>
            {chartData.is_demo
              ? lang === 'ta' ? 'மாதிரி தரவு' : 'DEMO DATA'
              : lang === 'ta' ? 'நேரடி தரவு' : 'LIVE DATA'}
          </span>
          {hovered && (
            <span className="status-pill pill-dark">
              {hovered.date} • <strong>₹{Math.round(hovered.price)}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="price-svg" role="img" aria-label="Market price and forecast chart">
          <defs>
            <linearGradient id="rgbArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((val) => (
            <g key={val}>
              <line x1={padL} y1={yFor(val)} x2={W - padR} y2={yFor(val)} stroke="rgba(148,163,184,0.16)" strokeDasharray="3 3" />
              <text x={padL - 8} y={yFor(val) + 4} textAnchor="end" fontSize="11" fill="#94a3b8">
                ₹{val}
              </text>
            </g>
          ))}

          {fcBand && <path d={fcBand} fill="rgba(239, 68, 68, 0.16)" />}
          <path d={histArea} fill="url(#rgbArea)" />
          <path d={trendLine} fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="5 4" />
          <path d={histLine} fill="none" stroke="#22c55e" strokeWidth="2.8" strokeLinejoin="round" />
          {fcLine && <path d={fcLine} fill="none" stroke="#ef4444" strokeWidth="2.6" strokeDasharray="6 3" />}

          {hoverIdx !== null && (
            <line x1={xFor(hoverIdx)} y1={padT} x2={xFor(hoverIdx)} y2={padT + plotH} stroke="#ef4444" strokeOpacity="0.6" strokeDasharray="3 3" />
          )}

          {combined.map((d, idx) => (
            <g key={`${d.date}_${idx}`}>
              {(d.isAnomaly || d.isForecast || idx === histPoints.length - 1 || hoverIdx === idx) && (
                <circle
                  cx={xFor(idx)}
                  cy={yFor(d.price)}
                  r={hoverIdx === idx ? 6 : d.isAnomaly ? 5 : 3.5}
                  fill={d.isAnomaly || d.isForecast ? '#ef4444' : '#22c55e'}
                  stroke="#050608"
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
              <text key={idx} x={xFor(idx)} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#94a3b8">
                {combined[idx].date.slice(5)}
              </text>
            ))}
        </svg>

        <div className="legend-row">
          <span><i className="dot bg-green" /> {lang === 'ta' ? 'சந்தை விலை' : 'Modal Price'}</span>
          <span><i className="dot bg-muted" /> {lang === 'ta' ? 'சராசரி போக்கு' : 'Trend Line'}</span>
          <span><i className="dot bg-red" /> {lang === 'ta' ? '7 நாள் கணிப்பு மற்றும் மாற்றம்' : '7-Day Forecast & Anomaly'}</span>
        </div>
      </div>

      {nearby.length > 0 && (
        <div className="nearby-wrap">
          <div className="section-head" style={{ marginBottom: 10 }}>
            <span className="inline-row">
              <MandiPin3D size={22} />
              <strong>{lang === 'ta' ? 'அருகிலுள்ள மண்டிகள் ஒப்பீடு' : 'Nearby Mandis Comparison'}</strong>
            </span>
            <span className={`status-pill ${decisionCard.transport_cost_included ? 'pill-green' : 'pill-red'}`}>
              {decisionCard.transport_cost_included
                ? lang === 'ta' ? 'போக்குவரத்து செலவு சேர்க்கப்பட்டது' : 'Transport cost included'
                : lang === 'ta' ? 'போக்குவரத்து செலவு சேர்க்கப்படவில்லை' : 'Transport cost NOT included'}
            </span>
          </div>

          <div className="nearby-rows">
            {nearby.map((n) => {
              const maxP = Math.max(...nearby.map((x) => x.modal_price), decisionCard.modal_price || 1);
              const pct = Math.max(18, Math.round((n.modal_price / maxP) * 100));
              const isHigher = n.price_diff >= 0;
              return (
                <div className="nearby-row-item" key={n.market}>
                  <div className="nearby-left">
                    <strong>{trMandi(n.market, lang)}</strong>
                    <span className="muted-sm">{n.distance_km} {lang === 'ta' ? 'கி.மீ' : 'km'}</span>
                  </div>
                  <div className="bar-track-dark">
                    <div className={`bar-fill ${isHigher ? 'fill-green' : 'fill-red'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="nearby-right">
                    <strong>₹{n.modal_price}</strong>
                    <span className={isHigher ? 'fg-green' : 'fg-red'}>
                      {isHigher ? `+₹${n.price_diff}` : `-₹${Math.abs(n.price_diff)}`}
                    </span>
                    {n.transport_cost_included && (
                      <span className="net-badge">
                        {lang === 'ta' ? 'நிகரம்' : 'Net'} {n.net_gain >= 0 ? `+₹${n.net_gain}` : `-₹${Math.abs(n.net_gain)}`}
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
