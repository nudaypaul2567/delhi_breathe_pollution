import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Bar,
  Line,
} from 'recharts';
import { Cpu, TimerReset, Zap } from 'lucide-react';

import { MODELS } from '../constants';

export const Models: React.FC = () => {
  const comparisonData = useMemo(
    () =>
      MODELS.map((model) => ({
        name: model.name,
        rmse: model.rmse,
        r2: Number((model.r2 * 100).toFixed(1)),
      })),
    []
  );

  return (
    <div className="space-y-6 pb-10">
      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <p className="text-sm font-medium uppercase tracking-[0.24em] text-cyan-600/80">Model registry</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">Eight model candidates, one glance comparison.</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
          Compare accuracy, latency, and operational stability across the current model roster before promoting a forecast engine.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {MODELS.map((model) => (
          <article key={model.id} className="rounded-[24px] border border-white/50 bg-white/70 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-600/80">{model.type}</div>
                <h2 className="mt-2 text-2xl font-bold tracking-tight">{model.name}</h2>
              </div>
              <div className="rounded-2xl bg-cyan-500/10 p-3 text-cyan-600 dark:text-cyan-400">
                <Cpu size={18} />
              </div>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{model.description}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-background/70 p-3">
                <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">RMSE</div>
                <div className="mt-2 text-2xl font-black">{model.rmse}</div>
              </div>
              <div className="rounded-2xl bg-background/70 p-3">
                <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">R2</div>
                <div className="mt-2 text-2xl font-black">{model.r2}</div>
              </div>
              <div className="rounded-2xl bg-background/70 p-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground"><TimerReset size={12} /> Latency</div>
                <div className="mt-2 text-2xl font-black">{model.inferenceMs} ms</div>
              </div>
              <div className="rounded-2xl bg-background/70 p-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground"><Zap size={12} /> Stability</div>
                <div className="mt-2 text-2xl font-black">{model.stability}%</div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-slate-950 px-4 py-3 text-sm text-slate-200">
              MAE {model.mae} | Energy score {model.energyScore}
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <div className="mb-4">
          <h2 className="text-2xl font-bold tracking-tight">Dual-axis comparison chart</h2>
          <p className="text-sm text-muted-foreground">RMSE bars paired with R2 score lines for every model in the catalog.</p>
        </div>
        <div className="h-[420px]">
          <ResponsiveContainer>
            <ComposedChart data={comparisonData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
              <XAxis dataKey="name" stroke="currentColor" fontSize={12} angle={-20} textAnchor="end" height={72} />
              <YAxis yAxisId="left" stroke="currentColor" fontSize={12} />
              <YAxis yAxisId="right" orientation="right" stroke="currentColor" fontSize={12} domain={[60, 100]} />
              <Tooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="rmse" fill="#0ea5e9" radius={[10, 10, 0, 0]} name="RMSE" />
              <Line yAxisId="right" type="monotone" dataKey="r2" stroke="#f59e0b" strokeWidth={3} dot={{ r: 4 }} name="R2 x100" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
