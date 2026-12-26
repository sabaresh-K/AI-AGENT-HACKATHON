import React, { useState } from 'react';
import { AgentCube3D } from './Icons3D';

export default function ActivityLog({ activityLog = [], mode = '', lang = 'ta' }) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  return (
    <div className="card-3d activity-card">
      <div className="activity-header">
        <div className="inline-flex-center">
          <AgentCube3D size={28} />
          <div>
            <h3>{lang === 'ta' ? 'கருவி செயல்பாட்டுப் பதிவு' : 'Agent Tool Activity Log'}</h3>
            <span className="muted-sm">
              {mode ? `Mode: ${mode}` : lang === 'ta' ? 'ஒவ்வொரு கருவி அழைப்பும் நேரடியாகப் பதிவாகும்' : 'Live trace of every tool call & result'}
            </span>
          </div>
        </div>
        <span className="count-pill">{activityLog.length} calls</span>
      </div>

      {activityLog.length === 0 ? (
        <div className="muted-sm" style={{ padding: '10px 0' }}>
          {lang === 'ta'
            ? 'இன்னும் கருவிகள் அழைக்கப்படவில்லை. முகவர் அரட்டையில் கேள்வி கேளுங்கள்.'
            : 'No tool calls yet. Ask the agent a question to inspect live tool execution.'}
        </div>
      ) : (
        <div className="activity-list">
          {activityLog.map((item, idx) => {
            const isOpen = expandedIdx === idx;
            return (
              <div className={`activity-item ${item.ok ? 'act-ok' : 'act-err'}`} key={`${item.tool}_${idx}`}>
                <button
                  type="button"
                  className="activity-row-btn"
                  onClick={() => setExpandedIdx(isOpen ? null : idx)}
                >
                  <div className="act-left">
                    <span className={`act-dot ${item.ok ? 'dot-green' : 'dot-red'}`} />
                    <code className="tool-name">{item.tool}</code>
                    <span className="tool-args">
                      ({Object.entries(item.args || {}).map(([k, v]) => `${k}=${v ?? 'null'}`).join(', ')})
                    </span>
                  </div>
                  <div className="act-right">
                    <span className="act-summary">{item.summary}</span>
                    <span className="act-time">{item.duration_ms} ms</span>
                    <span>{isOpen ? '▲' : '▼'}</span>
                  </div>
                </button>
                {isOpen && (
                  <pre className="act-json">{JSON.stringify(item.result, null, 2)}</pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
