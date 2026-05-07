import React from 'react';

import { CPCB_AQI_SCALE, NAAQS_LIMITS } from '../constants';

export const Policy: React.FC = () => {
  return (
    <div className="space-y-6 pb-10">
      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <p className="text-sm font-medium uppercase tracking-[0.24em] text-cyan-600/80">Policy reference</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">CPCB AQI bands and NAAQS limits in one place.</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
          A focused compliance reference for interpreting dashboard values against the national AQI categories and ambient air quality standards.
        </p>
      </section>

      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <div className="mb-4">
          <h2 className="text-2xl font-bold tracking-tight">CPCB AQI scale</h2>
          <p className="text-sm text-muted-foreground">Reference categories used to communicate health risk and operating posture.</p>
        </div>
        <div className="overflow-hidden rounded-[24px] border border-border/70">
          <table className="min-w-full divide-y divide-border/70 text-sm">
            <thead className="bg-slate-950 text-slate-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">Category</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">AQI Range</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">Interpretation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 bg-card/50">
              {CPCB_AQI_SCALE.map((row) => (
                <tr key={row.category}>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3 font-semibold">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: row.color }} />
                      {row.category}
                    </div>
                  </td>
                  <td className="px-4 py-4 font-medium">{row.range}</td>
                  <td className="px-4 py-4 text-muted-foreground">{row.guidance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <div className="mb-4">
          <h2 className="text-2xl font-bold tracking-tight">NAAQS pollutant limits</h2>
          <p className="text-sm text-muted-foreground">National Ambient Air Quality Standards commonly referenced for dashboard interpretation.</p>
        </div>
        <div className="overflow-hidden rounded-[24px] border border-border/70">
          <table className="min-w-full divide-y divide-border/70 text-sm">
            <thead className="bg-slate-950 text-slate-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">Pollutant</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">Averaging Time</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">Limit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 bg-card/50">
              {NAAQS_LIMITS.map((row) => (
                <tr key={`${row.pollutant}-${row.averaging}`}>
                  <td className="px-4 py-4 font-semibold">{row.pollutant}</td>
                  <td className="px-4 py-4 text-muted-foreground">{row.averaging}</td>
                  <td className="px-4 py-4 font-medium">{row.limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
