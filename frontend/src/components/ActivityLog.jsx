import React, { useState } from 'react';
import { AgentCube3D } from './Icons3D';

export default function ActivityLog({ activityLog = [], mode = '', lang = 'ta' }) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  return (
    <section className="rgb-card">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <div className="inline-row">
          <AgentCube3D size={24} />
          <div>
            <h3 className="card-heading">{lang === 'ta' ? 'கருவி செயல்பாட்டுப் பதிவு' : 'Agent Tool Activity Log'}</h3>
            <span className="muted-sm">{mode || 'Live tool-call telemetry'}</span>
          </div>
        </div>
        <span className="status-pill pill-dark">{activityLog.length} calls</span>
      </div>

      {activityLog.length === 0 ? (
        <p className="muted-sm">
          {lang === 'ta' ? 'கேள்வி கேட்டவுடன் கருவிகளின் செயல்பாடு இங்கே பதிவாகும்.' : 'Ask a question to trace live tool execution.'}
        </p>
      ) : (
        <div className="trace-list">
          {activityLog.map((item, idx) => {
            const open = expandedIdx === idx;
            return (
              <div className="trace-item-dark" key={`${item.tool}_${idx}`}>
                <button type="button" className="trace-row-trigger" onClick={() => setExpandedIdx(open ? null : idx)}>
                  <div className="inline-row">
                    <span className={`dot ${item.ok ? 'bg-green' : 'bg-red'}`} />
                    <code className="fn-code">{item.tool}</code>
                    <span className="muted-sm">
                      ({Object.entries(item.args || {}).map(([k, v]) => `${k}=${v ?? 'null'}`).join(', ')})
                    </span>
                  </div>
                  <div className="inline-row">
                    <span className="trace-sum">{item.summary}</span>
                    <span className="muted-sm">{item.duration_ms}ms</span>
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
