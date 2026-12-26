import React from 'react';
import { CropIcon3D, DecisionOrb3D } from './Icons3D';

export default function DecisionCard({ decisionCard, lang = 'ta', onQuickAlert }) {
  if (!decisionCard) {
    return (
      <div className="bento-card decision-hero-empty">
        <DecisionOrb3D decision="NOT ENOUGH DATA" size={62} />
        <div>
          <h2 className="card-title">
            {lang === 'ta' ? 'உழவன் சந்தை முடிவு அட்டை' : 'Market Decision Card'}
          </h2>
          <p className="muted">
            {lang === 'ta'
              ? 'மேலே உள்ள பயிர்/சந்தையைத் தேர்ந்தெடுக்கவும் அல்லது உழவன் AI-இடம் கேள்வி கேட்கவும்.'
              : 'Select a crop and mandi or ask the AI Copilot to compute SELL, WAIT, or NOT ENOUGH DATA.'}
          </p>
        </div>
      </div>
    );
  }

  const verdict = decisionCard.decision;
  const reasons = lang === 'ta' ? decisionCard.reasons_ta : decisionCard.reasons_en;
  const confNote = lang === 'ta' ? decisionCard.confidence_note_ta : decisionCard.confidence_note_en;
  const sourceLabel = lang === 'ta' ? decisionCard.source_label_ta : decisionCard.source_label;
  const verdictClass = verdict.toLowerCase().replace(/\s+/g, '-');

  return (
    <section className={`bento-card decision-hero-card verdict-${verdictClass}`}>
      <div className="decision-top-row">
        <div className="decision-identity">
          <DecisionOrb3D decision={verdict} size={70} />
          <div>
            <div className="decision-context">
              {decisionCard.crop && <CropIcon3D crop={decisionCard.crop} size={22} />}
              <span>
                {decisionCard.crop || 'Crop'}
                {decisionCard.mandi ? ` • ${decisionCard.mandi}` : ''}
                {decisionCard.district ? ` (${decisionCard.district})` : ''}
              </span>
            </div>
            <div className="decision-headline-row">
              <h2 className="verdict-title">{verdict}</h2>
              <span className={`verdict-sub-pill pill-${verdictClass}`}>
                {lang === 'ta' ? decisionCard.badge_ta : decisionCard.badge_en}
              </span>
            </div>
          </div>
        </div>

        <div className="provenance-pills">
          <span className={`prov-badge ${decisionCard.is_demo ? 'badge-demo' : 'badge-live'}`}>
            {decisionCard.is_demo ? '⚠️ Demo data' : '🟢 Live data'}
          </span>
          {decisionCard.data_date && (
            <span className="prov-badge badge-date">
              📅 {decisionCard.data_date}
              {decisionCard.is_stale ? ' (Stale)' : ''}
            </span>
          )}
          {decisionCard.crop && decisionCard.mandi && decisionCard.modal_price && onQuickAlert && (
            <button
              type="button"
              className="btn-soft-amber"
              onClick={() =>
                onQuickAlert({
                  crop: decisionCard.crop,
                  mandi: decisionCard.mandi,
                  condition: `price >= ${Math.round(decisionCard.modal_price * 1.1)}`,
                })
              }
            >
              🔔 {lang === 'ta' ? '+10% எச்சரிக்கை' : '+10% Alert'}
            </button>
          )}
        </div>
      </div>

      {decisionCard.modal_price !== null && decisionCard.modal_price !== undefined && (
        <div className="kpi-strip">
          <div className="kpi-tile">
            <span className="kpi-label">{lang === 'ta' ? 'இன்றைய விலை' : 'Modal Price'}</span>
            <strong className="kpi-number">₹{decisionCard.modal_price}</strong>
            <span className="kpi-unit">/ quintal</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-label">{lang === 'ta' ? 'தினசரி மாற்றம்' : 'Day Change'}</span>
            <strong className={`kpi-number ${(decisionCard.pct_change_dod || 0) >= 0 ? 'txt-up' : 'txt-down'}`}>
              {decisionCard.pct_change_dod >= 0 ? '+' : ''}
              {decisionCard.pct_change_dod}%
            </strong>
            <span className="kpi-unit">DoD</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-label">{lang === 'ta' ? '30 நாள் சராசரி' : '30-Day Avg'}</span>
            <strong className="kpi-number">
              {decisionCard.avg_30d_price ? `₹${decisionCard.avg_30d_price}` : '—'}
            </strong>
            <span className="kpi-unit">/ quintal</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-label">{lang === 'ta' ? '7 நாள் கணிப்பு' : '7-Day Forecast'}</span>
            <strong className="kpi-number">
              {decisionCard.forecast_7d_price ? `₹${decisionCard.forecast_7d_price}` : '—'}
            </strong>
            <span className="kpi-unit">
              {decisionCard.forecast_slope_7d_pct !== undefined
                ? `${decisionCard.forecast_slope_7d_pct >= 0 ? '+' : ''}${decisionCard.forecast_slope_7d_pct}%`
                : 'model'}
            </span>
          </div>
        </div>
      )}

      <div className="decision-details-grid">
        <div className="reasons-panel">
          <h4>{lang === 'ta' ? 'முடிவுக்கான காரணங்கள்' : 'Why This Decision'}</h4>
          <ul>
            {(reasons || []).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
        <div className="meta-panel">
          <div>
            <span className="meta-k">{lang === 'ta' ? 'தரவு ஆதாரம்' : 'Data Source'}</span>
            <p className="meta-v">{sourceLabel}</p>
          </div>
          <div>
            <span className="meta-k">{lang === 'ta' ? 'நம்பகத்தன்மை' : 'Confidence'}</span>
            <p className="meta-v">{confNote}</p>
          </div>
          {decisionCard.transport_note_en && (
            <div className="transport-note-box">
              🚚 {lang === 'ta' ? decisionCard.transport_note_ta : decisionCard.transport_note_en}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
