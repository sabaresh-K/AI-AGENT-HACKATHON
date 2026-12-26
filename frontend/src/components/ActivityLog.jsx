import React, { useState } from 'react';
import { AgentCube3D } from './Icons3D';

export default function ActivityLog({ activityLog = [], mode = '', lang = 'ta' }) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  return (
    <section className="bento-card activity-section">
      <div className="section-head-row" style={{ marginBottom: 10 }}>
        <div className="inline-row">
          <AgentCube3D size={26} />
          <div>
            <h3 className="card-title">{lang === 'ta' ? 'கருவி செயல்பாட்டுப் பதிவு' : 'Tool Execution Trace'}</h3>
            <span className="muted-sm">{mode || 'Live agent tool calls'}</span>
          </div>
        </div>
        <span className="count-chip">{activityLog.length} calls</span>
      </div>

      {activityLog.length === 0 ? (
        <p className="muted-sm">
          {lang === 'ta' ? 'கேள்வி கேட்டவுடன் கருவிகளின் செயல்பாடு இங்கே தெரியும்.' : 'Tool calls and outputs will appear here.'}
        </p>
      ) : (
        <div className="trace-timeline">
          {activityLog.map((item, idx) => {
            const open = expandedIdx === idx;
            return (
              <div className="trace-step" key={`${item.tool}_${idx}`}>
                <button type="button" className="trace-btn" onClick={() => setExpandedIdx(open ? null : idx)}>
                  <div className="trace-left">
                    <span className={`trace-dot ${item.ok ? 'dot-ok' : 'dot-fail'}`} />
                    <code className="trace-fn">{item.tool}</code>
                    <span className="trace-args">
                      ({Object.entries(item.args || {}).map(([k, v]) => `${k}: ${v ?? 'null'}`).join(', ')})
                    </span>
                  </div>
                  <div className="trace-right">
                    <span className="trace-summary">{item.summary}</span>
                    <span className="trace-ms">{item.duration_ms}ms</span>
                    <span className="muted-sm">{open ? '▲' : '▼'}</span>
                  </div>
                </button>
                {open && <pre className="trace-json">{JSON.stringify(item.result, null, 2)}</pre>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
