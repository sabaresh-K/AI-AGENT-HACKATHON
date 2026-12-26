import React from 'react';
import { BellSvg, CropIcon3D, DecisionOrb3D } from './Icons3D';

export default function DecisionCard({ decisionCard, lang = 'ta', onQuickAlert }) {
  if (!decisionCard) {
    return (
      <section className="rgb-card decision-empty">
        <DecisionOrb3D decision="NOT ENOUGH DATA" size={62} />
        <div>
          <h2 className="card-heading">
            {lang === 'ta' ? 'உழவன் சந்தை முடிவு அட்டை' : 'Market Decision Terminal'}
          </h2>
          <p className="muted">
            {lang === 'ta'
              ? 'பயிர் மற்றும் சந்தையைத் தேர்ந்தெடுக்கவும் அல்லது AI-இடம் கேட்கவும்.'
              : 'Pick a crop and mandi or ask the Copilot to compute SELL, WAIT, or NOT ENOUGH DATA.'}
          </p>
        </div>
      </section>
    );
  }

  const verdict = decisionCard.decision;
  const reasons = lang === 'ta' ? decisionCard.reasons_ta : decisionCard.reasons_en;
  const confNote = lang === 'ta' ? decisionCard.confidence_note_ta : decisionCard.confidence_note_en;
  const sourceLabel = lang === 'ta' ? decisionCard.source_label_ta : decisionCard.source_label;
  const verdictSlug = verdict.toLowerCase().replace(/\s+/g, '-');

  return (
    <section className={`rgb-card decision-card verdict-${verdictSlug}`}>
      <div className="decision-header">
        <div className="decision-main">
          <DecisionOrb3D decision={verdict} size={72} />
          <div>
            <div className="decision-kicker">
              {decisionCard.crop && <CropIcon3D crop={decisionCard.crop} size={22} />}
              <span>
                {decisionCard.crop || 'Crop'}
                {decisionCard.mandi ? ` // ${decisionCard.mandi}` : ''}
                {decisionCard.district ? ` (${decisionCard.district})` : ''}
              </span>
            </div>
            <div className="verdict-row">
              <h2 className={`verdict-text txt-${verdictSlug}`}>{verdict}</h2>
              <span className={`verdict-tag tag-${verdictSlug}`}>
                {lang === 'ta' ? decisionCard.badge_ta : decisionCard.badge_en}
              </span>
            </div>
          </div>
        </div>

        <div className="decision-meta-pills">
          <span className={`status-pill ${decisionCard.is_demo ? 'pill-red' : 'pill-green'}`}>
            {decisionCard.is_demo ? 'DEMO DATA' : 'LIVE DATA'}
          </span>
          {decisionCard.data_date && (
            <span className="status-pill pill-dark">
              {decisionCard.data_date}
              {decisionCard.is_stale ? ' (STALE)' : ''}
            </span>
          )}
          {decisionCard.crop && decisionCard.mandi && decisionCard.modal_price && onQuickAlert && (
            <button
              type="button"
              className="btn-red-outline"
              onClick={() =>
                onQuickAlert({
                  crop: decisionCard.crop,
                  mandi: decisionCard.mandi,
                  condition: `price >= ${Math.round(decisionCard.modal_price * 1.1)}`,
                })
              }
            >
              <BellSvg size={14} />
              <span>{lang === 'ta' ? '+10% எச்சரிக்கை' : '+10% Alert'}</span>
            </button>
          )}
        </div>
      </div>

      {decisionCard.modal_price !== null && decisionCard.modal_price !== undefined && (
        <div className="kpi-row-4">
          <div className="kpi-box-dark">
            <span className="kpi-lbl">{lang === 'ta' ? 'இன்றைய விலை' : 'Modal Price'}</span>
            <strong className="kpi-big">₹{decisionCard.modal_price}</strong>
            <span className="kpi-sub">per quintal</span>
          </div>
          <div className="kpi-box-dark">
            <span className="kpi-lbl">{lang === 'ta' ? 'தினசரி மாற்றம்' : 'Day Change'}</span>
            <strong className={`kpi-big ${(decisionCard.pct_change_dod || 0) >= 0 ? 'fg-green' : 'fg-red'}`}>
              {decisionCard.pct_change_dod >= 0 ? '+' : ''}
              {decisionCard.pct_change_dod}%
            </strong>
            <span className="kpi-sub">DoD delta</span>
          </div>
          <div className="kpi-box-dark">
            <span className="kpi-lbl">{lang === 'ta' ? '30 நாள் சராசரி' : '30-Day Avg'}</span>
            <strong className="kpi-big">
              {decisionCard.avg_30d_price ? `₹${decisionCard.avg_30d_price}` : '—'}
            </strong>
            <span className="kpi-sub">baseline</span>
          </div>
          <div className="kpi-box-dark">
            <span className="kpi-lbl">{lang === 'ta' ? '7 நாள் கணிப்பு' : '7-Day Forecast'}</span>
            <strong className={`kpi-big ${(decisionCard.forecast_slope_7d_pct || 0) >= 0 ? 'fg-green' : 'fg-red'}`}>
              {decisionCard.forecast_7d_price ? `₹${decisionCard.forecast_7d_price}` : '—'}
            </strong>
            <span className="kpi-sub">
              {decisionCard.forecast_slope_7d_pct !== undefined
                ? `${decisionCard.forecast_slope_7d_pct >= 0 ? '+' : ''}${decisionCard.forecast_slope_7d_pct}%`
                : 'model'}
            </span>
          </div>
        </div>
      )}

      <div className="decision-split-bottom">
        <div className="reasons-block">
          <h4>{lang === 'ta' ? 'முடிவுக்கான காரணங்கள்' : 'Decision Signals'}</h4>
          <ul>
            {(reasons || []).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
        <div className="provenance-block">
          <div>
            <span className="prov-k">{lang === 'ta' ? 'தரவு ஆதாரம்' : 'Source'}</span>
            <p className="prov-v">{sourceLabel}</p>
          </div>
          <div>
            <span className="prov-k">{lang === 'ta' ? 'நம்பகத்தன்மை' : 'Confidence'}</span>
            <p className="prov-v">{confNote}</p>
          </div>
          {decisionCard.transport_note_en && (
            <div className="transport-alert">
              {lang === 'ta' ? decisionCard.transport_note_ta : decisionCard.transport_note_en}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
