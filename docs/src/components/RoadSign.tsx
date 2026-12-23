import type { ReactNode } from 'react';

export interface SignRow {
  fa: string;
  en: string;
  value: ReactNode;
}

export default function RoadSign({ rows, children }: { rows: readonly SignRow[]; children?: ReactNode }) {
  return (
    <div className="road-sign">
      {rows.map((row) => (
        <div className="road-sign-row" key={row.en}>
          <span className="road-sign-names">
            <span lang="fa" dir="rtl">{row.fa}</span>
            <span lang="en" dir="ltr">{row.en}</span>
          </span>
          <span className="road-sign-value">{row.value}</span>
        </div>
      ))}
      {children}
    </div>
  );
}
