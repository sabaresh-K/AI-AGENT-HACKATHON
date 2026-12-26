import React, { useState } from 'react';
import { TOOL_TA, trCrop, trMandi } from '../i18n';
import { AgentCube3D } from './Icons3D';

export default function ActivityLog({ activityLog = [], mode = '', lang = 'ta' }) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  const formatSummary = (item) => {
    if (lang !== 'ta') return item.summary;
    const r = item.result || {};
    if (!item.ok) return `பிழை: ${r.error || 'தோல்வி'}`;
    if (item.tool === 'get_price_history') {
      const tag = r.is_demo ? 'மாதிரி தரவு' : 'நேரடி தரவு';
      return `₹${Math.round(r.latest_price || 0)}/குவிண்டால் (${tag})`;
    }
    if (item.tool === 'get_forecast') {
      return `7 நாள் கணிப்பு: ₹${Math.round(r.day7_projected_price || 0)}`;
    }
    if (item.tool === 'check_anomaly') {
      return r.is_anomaly ? 'விலை மாற்றம் கண்டறியப்பட்டது' : 'சாதாரண விலை';
    }
    if (item.tool === 'compare_nearby_mandis') {
      return `${(r.nearby_mandis || []).length} அருகிலுள்ள மண்டிகள் ஒப்பீடு`;
    }
    if (item.tool === 'get_weather') {
      return `${trMandi(r.city, 'ta')}: ${r.today?.temp ?? ''}°C`;
    }
    if (item.tool === 'get_subsidies') {
      return `${(r.subsidies || []).length} திட்டங்கள்`;
    }
    return 'முடிந்தது';
  };

  return (
    <section className="rgb-card card-3d-tilt">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <div className="inline-row">
          <AgentCube3D size={26} />
          <div>
            <h3 className="card-heading">{lang === 'ta' ? 'கருவி செயல்பாட்டுப் பதிவு' : 'Agent Tool Activity Log'}</h3>
            <span className="muted-sm">
              {lang === 'ta'
                ? 'நேரடி கருவி செயல்பாட்டு விவரம்'
                : mode || 'Live tool-call telemetry'}
            </span>
          </div>
        </div>
        <span className="status-pill pill-dark">
          {activityLog.length} {lang === 'ta' ? 'அழைப்புகள்' : 'calls'}
        </span>
      </div>

      {activityLog.length === 0 ? (
        <p className="muted-sm">
          {lang === 'ta' ? 'கேள்வி கேட்டவுடன் கருவிகளின் செயல்பாடு இங்கே பதிவாகும்.' : 'Ask a question to trace live tool execution.'}
        </p>
      ) : (
        <div className="trace-list">
          {activityLog.map((item, idx) => {
            const open = expandedIdx === idx;
            const label = lang === 'ta' ? TOOL_TA[item.tool] || item.tool : item.tool;
            const cropArg = item.args?.crop ? trCrop(item.args.crop, lang) : null;
            const mandiArg = item.args?.mandi ? trMandi(item.args.mandi, lang) : null;
            return (
              <div className="trace-item-dark" key={`${item.tool}_${idx}`}>
                <button type="button" className="trace-row-trigger" onClick={() => setExpandedIdx(open ? null : idx)}>
                  <div className="inline-row">
                    <span className={`dot ${item.ok ? 'bg-green' : 'bg-red'}`} />
                    <code className="fn-code">{label}</code>
                    {(cropArg || mandiArg) && (
                      <span className="muted-sm">
                        ({[cropArg, mandiArg].filter(Boolean).join(' • ')})
                      </span>
                    )}
                  </div>
                  <div className="inline-row">
                    <span className="trace-sum">{formatSummary(item)}</span>
                    <span className="muted-sm">
                      {item.duration_ms} {lang === 'ta' ? 'மி.வி' : 'ms'}
                    </span>
                    <span className="muted-sm">{open ? '▲' : '▼'}</span>
                  </div>
                </button>
                {open && <pre className="trace-pre">{JSON.stringify(item.result, null, 2)}</pre>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
