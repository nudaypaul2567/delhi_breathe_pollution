import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ArrowDownUp } from 'lucide-react';

import { MODELS } from '../constants';
import { fetchForecastRecords } from '../services/api';
import { ForecastRecord } from '../types';

type SortKey = keyof ForecastRecord;

type SortState = {
  key: SortKey;
  direction: 'asc' | 'desc';
};

const numericFormatter = (value: number | null) => (value === null ? '-' : value.toFixed(2));

export const Research: React.FC = () => {
  const [records, setRecords] = useState<ForecastRecord[]>([]);
  const [sort, setSort] = useState<SortState>({ key: 'time', direction: 'asc' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadRecords = async () => {
      try {
        const result = await fetchForecastRecords();
        setRecords(result);
      } catch (error) {
        console.error('Failed to load research records', error);
      } finally {
        setLoading(false);
      }
    };

    loadRecords();
  }, []);

  const radarData = useMemo(
    () => [
      { metric: 'R2 x100', CatBoost: 92, Transformer: 93, LSTM: 89 },
      { metric: 'RMSE Inverse', CatBoost: 78, Transformer: 81, LSTM: 69 },
      { metric: 'MAE Inverse', CatBoost: 80, Transformer: 83, LSTM: 74 },
      { metric: 'Stability', CatBoost: 96, Transformer: 94, LSTM: 91 },
      { metric: 'Latency Score', CatBoost: 88, Transformer: 71, LSTM: 79 },
    ],
    []
  );

  const sortedRecords = useMemo(() => {
    const next = [...records];
    next.sort((left, right) => {
      const leftValue = left[sort.key];
      const rightValue = right[sort.key];

      if (leftValue === rightValue) return 0;
      const modifier = sort.direction === 'asc' ? 1 : -1;
      if (leftValue === null) return 1;
      if (rightValue === null) return -1;
      return leftValue > rightValue ? modifier : -modifier;
    });
    return next;
  }, [records, sort]);

  const correlationStats = useMemo(() => {
    if (!records.length) {
      return { slope: 0, averageNo2: 0, averageO3: 0 };
    }

    const valid = records.filter((entry) => entry.predicted_NO2 !== null && entry.predicted_O3 !== null);
    const avgNo2 = valid.reduce((sum, entry) => sum + (entry.predicted_NO2 ?? 0), 0) / valid.length;
    const avgO3 = valid.reduce((sum, entry) => sum + (entry.predicted_O3 ?? 0), 0) / valid.length;
    return { slope: avgO3 / Math.max(avgNo2, 1), averageNo2: avgNo2, averageO3: avgO3 };
  }, [records]);

  const toggleSort = (key: SortKey) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const columns: Array<{ key: SortKey; label: string }> = [
    { key: 'time', label: 'Timestamp' },
    { key: 'predicted_NO2', label: 'Pred NO2' },
    { key: 'predicted_O3', label: 'Pred O3' },
    { key: 'NO2_forecast', label: 'NO2 Forecast' },
    { key: 'O3_forecast', label: 'O3 Forecast' },
    { key: 'T_forecast', label: 'Temp' },
    { key: 'q_forecast', label: 'Humidity q' },
    { key: 'u_forecast', label: 'Wind U' },
    { key: 'v_forecast', label: 'Wind V' },
    { key: 'w_forecast', label: 'Vertical W' },
  ];

  return (
    <div className="space-y-6 pb-10">
      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.24em] text-cyan-600/80">Research workspace</p>
            <h1 className="mt-2 text-4xl font-black tracking-tight">Model behavior and raw forecast records.</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
              Compare model strengths, inspect the NO2 and O3 relationship, and audit every available CSV row in a sortable table.
            </p>
          </div>
          <div className="rounded-full border border-border/70 bg-background/60 px-4 py-2 text-sm text-muted-foreground">
            {records.length} records loaded
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight">Radar model comparison</h2>
            <p className="text-sm text-muted-foreground">A compact look at performance tradeoffs for the strongest three candidates.</p>
          </div>
          <div className="h-[360px]">
            <ResponsiveContainer>
              <RadarChart data={radarData}>
                <PolarGrid />
                <PolarAngleAxis dataKey="metric" tick={{ fill: 'currentColor', fontSize: 12 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="CatBoost" dataKey="CatBoost" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.18} strokeWidth={2} />
                <Radar name="Transformer" dataKey="Transformer" stroke="#10b981" fill="#10b981" fillOpacity={0.16} strokeWidth={2} />
                <Radar name="LSTM" dataKey="LSTM" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.14} strokeWidth={2} />
                <Legend />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">NO2 vs O3 correlation</h2>
              <p className="text-sm text-muted-foreground">Scatter plot of predicted values across the full forecast dataset.</p>
            </div>
            <div className="text-right text-sm text-muted-foreground">
              <div>Average NO2: {correlationStats.averageNo2.toFixed(2)}</div>
              <div>Average O3: {correlationStats.averageO3.toFixed(2)}</div>
            </div>
          </div>
          <div className="h-[360px]">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                <XAxis type="number" dataKey="predicted_NO2" name="Predicted NO2" stroke="currentColor" fontSize={12} />
                <YAxis type="number" dataKey="predicted_O3" name="Predicted O3" stroke="currentColor" fontSize={12} />
                <Tooltip cursor={{ strokeDasharray: '4 4' }} formatter={(value: number) => value.toFixed(2)} />
                <Scatter data={records} fill="#8b5cf6" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 rounded-3xl border border-border/70 bg-background/60 p-4 text-sm text-muted-foreground">
            Observed ozone-to-NO2 slope is approximately {correlationStats.slope.toFixed(2)} across the available forecast rows.
          </div>
        </div>
      </section>

      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Sortable forecast table</h2>
            <p className="text-sm text-muted-foreground">Complete CSV-backed records for audit, export prep, and debugging.</p>
          </div>
          <div className="rounded-full border border-border/70 px-3 py-1 text-xs font-medium text-muted-foreground">
            Click a header to sort
          </div>
        </div>

        <div className="overflow-hidden rounded-[24px] border border-border/70">
          <div className="max-h-[520px] overflow-auto">
            <table className="min-w-full divide-y divide-border/70 text-sm">
              <thead className="sticky top-0 z-10 bg-slate-950 text-slate-100">
                <tr>
                  {columns.map((column) => (
                    <th key={column.key} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.22em]">
                      <button onClick={() => toggleSort(column.key)} className="inline-flex items-center gap-2 whitespace-nowrap">
                        {column.label}
                        <ArrowDownUp size={12} />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 bg-card/50">
                {loading ? (
                  <tr>
                    <td colSpan={columns.length} className="px-4 py-8 text-center text-muted-foreground">
                      Loading records...
                    </td>
                  </tr>
                ) : (
                  sortedRecords.map((record) => (
                    <tr key={record.time} className="transition hover:bg-cyan-500/5">
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{new Date(record.time).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3">{numericFormatter(record.predicted_NO2)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.predicted_O3)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.NO2_forecast)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.O3_forecast)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.T_forecast)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.q_forecast)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.u_forecast)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.v_forecast)}</td>
                      <td className="px-4 py-3">{numericFormatter(record.w_forecast)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {MODELS.slice(0, 4).map((model) => (
            <div key={model.id} className="rounded-3xl border border-border/70 bg-background/60 p-4">
              <div className="text-sm font-semibold">{model.name}</div>
              <div className="mt-2 text-xs text-muted-foreground">RMSE {model.rmse} | R2 {model.r2}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
