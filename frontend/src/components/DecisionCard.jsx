import React from 'react';
import { CropIcon3D, DecisionOrb3D } from './Icons3D';

export default function DecisionCard({ decisionCard, lang = 'ta', onQuickAlert }) {
  if (!decisionCard) {
    return (
      <div className="card-3d decision-placeholder">
        <DecisionOrb3D decision="NOT ENOUGH DATA" size={56} />
        <div>
          <h3>{lang === 'ta' ? 'உழவன் முகவர் முடிவு அட்டை' : 'Uzhavan Decision Card'}</h3>
          <p className="muted">
            {lang === 'ta'
              ? 'உங்கள் பயிர் மற்றும் சந்தை பற்றி கேள்வி கேளுங்கள் — விற்கலாமா (SELL) அல்லது காத்திருக்கலாமா (WAIT) என உடனடியாக கணக்கிடும்.'
              : 'Ask about any crop and mandi to receive a deterministic SELL, WAIT, or NOT ENOUGH DATA recommendation.'}
          </p>
        </div>
      </div>
    );
  }

  const verdict = decisionCard.decision;
  const reasons = lang === 'ta' ? decisionCard.reasons_ta : decisionCard.reasons_en;
  const confNote = lang === 'ta' ? decisionCard.confidence_note_ta : decisionCard.confidence_note_en;
  const sourceLabel = lang === 'ta' ? decisionCard.source_label_ta : decisionCard.source_label;

  return (
    <div className={`card-3d decision-card decision-${verdict.toLowerCase().replace(/\s+/g, '-')}`}>
      <div className="decision-top">
        <div className="decision-hero">
          <DecisionOrb3D decision={verdict} size={64} />
          <div>
            <div className="decision-kicker">
              {decisionCard.crop && <CropIcon3D crop={decisionCard.crop} size={22} />}
              <span>
                {decisionCard.crop || 'Crop'} {decisionCard.mandi ? `• ${decisionCard.mandi}` : ''}
              </span>
            </div>
            <h2 className="decision-verdict">
              {verdict}
              <span className="decision-badge-sub">
                {lang === 'ta' ? decisionCard.badge_ta : decisionCard.badge_en}
              </span>
            </h2>
          </div>
        </div>

        <div className="decision-badges-col">
          <span className={`source-pill ${decisionCard.is_demo ? 'pill-demo' : 'pill-live'}`}>
            {decisionCard.is_demo ? '⚠️ Demo data' : '🟢 Live data'}
          </span>
          {decisionCard.data_date && (
            <span className="date-pill">
              📅 {decisionCard.data_date} {decisionCard.is_stale ? '(Stale)' : ''}
            </span>
          )}
        </div>
      </div>

      {decisionCard.modal_price !== null && decisionCard.modal_price !== undefined && (
        <div className="kpi-grid-4">
          <div className="kpi-box">
            <span className="kpi-lbl">{lang === 'ta' ? 'இன்றைய விலை' : 'Modal Price'}</span>
            <strong className="kpi-val">₹{decisionCard.modal_price}/qtl</strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-lbl">{lang === 'ta' ? 'தினசரி மாற்றம்' : 'Day Change'}</span>
            <strong className={`kpi-val ${(decisionCard.pct_change_dod || 0) >= 0 ? 'diff-pos' : 'diff-neg'}`}>
              {decisionCard.pct_change_dod >= 0 ? '+' : ''}
              {decisionCard.pct_change_dod}%
            </strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-lbl">{lang === 'ta' ? '30 நாள் சராசரி' : '30d Average'}</span>
            <strong className="kpi-val">
              {decisionCard.avg_30d_price ? `₹${decisionCard.avg_30d_price}` : '—'}
            </strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-lbl">{lang === 'ta' ? '7 நாள் கணிப்பு' : '7d Forecast'}</span>
            <strong className="kpi-val">
              {decisionCard.forecast_7d_price ? `₹${decisionCard.forecast_7d_price}` : '—'}
            </strong>
          </div>
        </div>
      )}

      <div className="reasons-box">
        <h4>{lang === 'ta' ? 'காரணங்கள்' : 'Reasons'}</h4>
        <ul>
          {(reasons || []).map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </div>

      <div className="provenance-footer">
        <div>
          <strong>{lang === 'ta' ? 'ஆதாரம்:' : 'Source:'}</strong> {sourceLabel}
        </div>
        <div>
          <strong>{lang === 'ta' ? 'நம்பகத்தன்மை:' : 'Confidence:'}</strong> {confNote}
        </div>
        {decisionCard.transport_note_en && (
          <div className="muted-sm">
            🚚 {lang === 'ta' ? decisionCard.transport_note_ta : decisionCard.transport_note_en}
          </div>
        )}
      </div>

      {decisionCard.crop && decisionCard.mandi && decisionCard.modal_price && onQuickAlert && (
        <div className="card-actions">
          <button
            type="button"
            className="btn-outline-3d"
            onClick={() =>
              onQuickAlert({
                crop: decisionCard.crop,
                mandi: decisionCard.mandi,
                condition: `price >= ${Math.round(decisionCard.modal_price * 1.1)}`,
              })
            }
          >
            🔔 {lang === 'ta' ? 'விலை எச்சரிக்கை அமைக்கவும் (+10%)' : 'Set +10% Price Alert'}
          </button>
        </div>
      )}
    </div>
  );
}
