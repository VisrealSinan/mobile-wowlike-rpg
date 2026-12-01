import React, { useState } from 'react';

interface StealthOverlayProps {
  onExit: () => void;
  autoFarming: boolean;
  onToggleAutoFarm: () => void;
  level: number;
  kills: number;
}

const SHEETS = {
  'Q4 Forecast': [
    ['Dept Code', 'Cost Center', 'Q3 Actual', 'Q4 Est.', 'Variance'],
    ['OPS-104', 'Cloud Infra', '$42,810', '$41,200', '-3.8%'],
    ['OPS-112', 'Data Pipeline', '$18,450', '$19,100', '+3.5%'],
    ['MKT-201', 'Demand Gen', '$64,200', '$62,900', '-2.0%'],
    ['ENG-308', 'Platform Core', '$112,500', '$114,800', '+2.0%'],
    ['ENG-315', 'QA Automation', '$27,300', '$26,750', '-2.0%'],
    ['FIN-402', 'Vendor Audit', '$14,120', '$13,800', '-2.3%'],
    ['HR-509', 'L&D Allocation', '$19,600', '$20,400', '+4.1%'],
    ['TOTAL', 'Consolidated', '$298,980', '$298,950', '-0.01%'],
  ],
  'Sprint KPIs': [
    ['Ticket', 'Workstream', 'Owner', 'Status', 'ETA'],
    ['OPS-441', 'SSO Token Rotation', 'J. Kim', 'In Review', 'Thu'],
    ['OPS-449', 'DB Index Tuning', 'M. Patel', 'Verified', 'Done'],
    ['OPS-452', 'Billing Webhook', 'S. Brooks', 'In QA', 'Fri'],
    ['OPS-460', 'Telemetry Rollup', 'A. Chen', 'Active', 'Mon'],
    ['OPS-467', 'SLA Alert Policy', 'R. Diaz', 'Queued', 'Tue'],
  ],
};

export const StealthOverlay: React.FC<StealthOverlayProps> = ({
  onExit,
  autoFarming,
  onToggleAutoFarm,
  level,
  kills,
}) => {
  const [sheet, setSheet] = useState<keyof typeof SHEETS>('Q4 Forecast');
  const rows = SHEETS[sheet];

  return (
    <div className="stealth-overlay" role="dialog" aria-label="Q4 Operations Workbook">
      <div className="stealth-topbar">
        <div className="stealth-title">
          <span className="stealth-badge">XLS</span>
          <span>Q4_Ops_Forecast_2026_Final.xlsx</span>
        </div>
        <button
          type="button"
          className="stealth-return-btn"
          onClick={onExit}
          title="Return to Emberfall"
        >
          Sync ✓
        </button>
      </div>

      <div className="stealth-formula-bar">
        <span className="stealth-cell-ref">B9</span>
        <span className="stealth-fx">=SUM(C2:C8)-SUM(D2:D8)</span>
      </div>

      <div className="stealth-table-wrap">
        <table className="stealth-table">
          <thead>
            <tr>
              <th className="stealth-row-num">#</th>
              {rows[0].map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((row, idx) => (
              <tr key={row[0]} className={row[0] === 'TOTAL' ? 'stealth-total-row' : ''}>
                <td className="stealth-row-num">{idx + 2}</td>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={
                      cell.startsWith('-')
                        ? 'stealth-neg'
                        : cell.startsWith('+')
                          ? 'stealth-pos'
                          : ''
                    }
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="stealth-notes">
        <div className="stealth-note-head">Executive Summary Notes</div>
        <p>
          Variance remains within ±0.5% tolerance band ahead of Q4 close. Pending final sign-off
          from Finance Systems after automated nightly batch verification.
        </p>
      </div>

      <div className="stealth-footer">
        <div className="stealth-tabs">
          {(Object.keys(SHEETS) as Array<keyof typeof SHEETS>).map((name) => (
            <button
              key={name}
              type="button"
              className={`stealth-sheet-tab ${sheet === name ? 'active' : ''}`}
              onClick={() => setSheet(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="stealth-status-pill"
          onClick={onToggleAutoFarm}
          title="Toggle silent background auto-battle"
        >
          Auto-Calc: {autoFarming ? 'ON' : 'OFF'} · v{level}.{kills % 100}
        </button>
      </div>
    </div>
  );
};
