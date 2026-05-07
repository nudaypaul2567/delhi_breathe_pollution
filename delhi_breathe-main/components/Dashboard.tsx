import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ComposedChart,
  Area,
} from 'recharts';
import { Activity, CalendarRange, Database, Gauge, Wind, TrendingUp, Sun, CloudRain } from 'lucide-react';

import { DEFAULT_FROM_DATE, DEFAULT_TO_DATE, GRANULARITIES, SITES, calculateCpcbAqi } from '../constants';
import { fetchForecastBounds, fetchForecastData } from '../services/api';
import { ForecastPoint } from '../types';

const mapBounds = {
  minLat: 28.5,
  maxLat: 28.86,
  minLng: 77.02,
  maxLng: 77.32,
};

const delhiOutline = '70,55 105,28 180,20 245,32 305,25 365,54 382,110 358,172 385,246 348,314 286,330 230,357 172,340 135,292 102,255 72,185 56,120';

const formatChartTime = (value: string) =>
  new Date(value).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
  });

const formatLiveClock = (date: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);

const estimateAqi = calculateCpcbAqi;
const stationHealth = (aqi: number) => (aqi < 100 ? 'Stable' : aqi < 180 ? 'Watch' : 'Alert');
const stationTone = (aqi: number) => (aqi < 100 ? 'text-emerald-500' : aqi < 180 ? 'text-amber-500' : 'text-rose-500');
const stationDot = (aqi: number) => (aqi < 100 ? 'bg-emerald-500' : aqi < 180 ? 'bg-amber-500' : 'bg-rose-500');

export const Dashboard: React.FC = () => {
  const [fromDate, setFromDate] = useState(DEFAULT_FROM_DATE);
  const [toDate, setToDate] = useState(DEFAULT_TO_DATE);
  const [granularity, setGranularity] = useState('1h');
  const [data, setData] = useState<ForecastPoint[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadingBounds, setLoadingBounds] = useState(true);
  const [minDate, setMinDate] = useState<string | undefined>(undefined);
  const [maxDate, setMaxDate] = useState<string | undefined>(undefined);
  const [clock, setClock] = useState(() => new Date());
  const [hoveredStationId, setHoveredStationId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const loadBounds = async () => {
      try {
        const bounds = await fetchForecastBounds();
        if (bounds.min_date) {
          setFromDate(bounds.min_date);
          setMinDate(bounds.min_date);
        }
        if (bounds.max_date) {
          setToDate(bounds.max_date);
          setMaxDate(bounds.max_date);
        }
      } catch (error) {
        console.error('Failed to load forecast bounds', error);
      } finally {
        setLoadingBounds(false);
      }
    };

    loadBounds();
  }, []);

  useEffect(() => {
    if (loadingBounds || !fromDate || !toDate) {
      return;
    }

    const loadData = async () => {
      setLoadingData(true);
      try {
        const result = await fetchForecastData({
          fromDate,
          toDate,
          granularity,
          sites: SITES.map((site) => site.id),
        });

        // Group by time to get a single average Delhi-wide reading per timestamp.
        const grouped = result.reduce((acc: any, curr: any) => {
          if (!curr.time) return acc;
          if (!acc[curr.time]) {
            acc[curr.time] = { time: curr.time, predicted_NO2: 0, predicted_O3: 0, count: 0 };
          }
          if (curr.predicted_NO2 !== null && curr.predicted_NO2 !== undefined) {
             acc[curr.time].predicted_NO2 += curr.predicted_NO2;
          }
          if (curr.predicted_O3 !== null && curr.predicted_O3 !== undefined) {
             acc[curr.time].predicted_O3 += curr.predicted_O3;
          }
          acc[curr.time].count += 1;
          return acc;
        }, {});

        const averagedData = Object.values(grouped)
          .map((v: any) => ({
            time: v.time,
            predicted_NO2: v.count > 0 ? +(v.predicted_NO2 / v.count).toFixed(2) : null,
            predicted_O3: v.count > 0 ? +(v.predicted_O3 / v.count).toFixed(2) : null,
          }))
          .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

        setData(averagedData);
      } catch (error) {
        console.error('Failed to load forecast data', error);
        setData([]);
      } finally {
        setLoadingData(false);
      }
    };

    loadData();
  }, [fromDate, toDate, granularity, loadingBounds]);

  const metrics = useMemo(() => {
    if (!data.length) {
      return { avgNo2: 0, avgO3: 0, aqi: 0, points: 0, latestNo2: 0, latestO3: 0 };
    }

    const validNo2 = data.map((entry) => entry.predicted_NO2 ?? 0);
    const validO3 = data.map((entry) => entry.predicted_O3 ?? 0);
    const avgNo2 = validNo2.reduce((sum, value) => sum + value, 0) / validNo2.length;
    const avgO3 = validO3.reduce((sum, value) => sum + value, 0) / validO3.length;
    const latest = data[data.length - 1];

    return {
      avgNo2,
      avgO3,
      aqi: estimateAqi(avgNo2, avgO3),
      points: data.length,
      latestNo2: latest.predicted_NO2 ?? avgNo2,
      latestO3: latest.predicted_O3 ?? avgO3,
    };
  }, [data]);

  // Use REAL per-site pollution ratios from SIH 2025 training data
  // instead of fake hardcoded biases. Each site's no2Avg/o3Avg are
  // actual historical averages from ground monitoring stations.
  const globalNo2Avg = SITES.reduce((s, site) => s + site.no2Avg, 0) / SITES.length;
  const globalO3Avg = SITES.reduce((s, site) => s + site.o3Avg, 0) / SITES.length;

  const stationStatuses = useMemo(
    () =>
      SITES.map((site) => {
        // Scale latest prediction by this site's real pollution ratio
        const no2Ratio = site.no2Avg / (globalNo2Avg || 1);
        const o3Ratio = site.o3Avg / (globalO3Avg || 1);
        const stationNo2 = Math.max(1, Math.round(metrics.latestNo2 * no2Ratio));
        const stationO3 = Math.max(1, Math.round(metrics.latestO3 * o3Ratio));
        const stationAqi = estimateAqi(stationNo2, stationO3);

        return {
          ...site,
          no2: stationNo2,
          o3: stationO3,
          aqi: stationAqi,
          status: stationHealth(stationAqi),
        };
      }),
    [metrics]
  );

  const combinedData = useMemo(
    () =>
      data.map((entry) => ({
        ...entry,
        aqiEstimate: estimateAqi(entry.predicted_NO2 ?? 0, entry.predicted_O3 ?? 0),
      })),
    [data]
  );

  const selectedStation = hoveredStationId ? stationStatuses.find((site) => site.id === hoveredStationId) : null;

  // --- Next-day forecast: use the last data point as the upcoming prediction ---
  const nextDayForecast = useMemo(() => {
    if (data.length < 2) return null;
    const last = data[data.length - 1];
    const secondLast = data[data.length - 2];
    const no2 = last.predicted_NO2 ?? 0;
    const o3 = last.predicted_O3 ?? 0;
    const prevNo2 = secondLast.predicted_NO2 ?? 0;
    const prevO3 = secondLast.predicted_O3 ?? 0;
    const aqi = estimateAqi(no2, o3);
    const category = aqi <= 50 ? 'Good' : aqi <= 100 ? 'Satisfactory' : aqi <= 200 ? 'Moderate' : aqi <= 300 ? 'Poor' : aqi <= 400 ? 'Very Poor' : 'Severe';
    const categoryColor = aqi <= 50 ? 'text-emerald-500' : aqi <= 100 ? 'text-lime-500' : aqi <= 200 ? 'text-yellow-500' : aqi <= 300 ? 'text-orange-500' : 'text-red-500';
    const no2Trend = no2 > prevNo2 ? 'Rising' : no2 < prevNo2 ? 'Falling' : 'Stable';
    const o3Trend = o3 > prevO3 ? 'Rising' : o3 < prevO3 ? 'Falling' : 'Stable';
    const dateStr = last.time
      ? new Date(last.time).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
      : 'Next forecast';
    return { no2, o3, aqi, category, categoryColor, no2Trend, o3Trend, dateStr };
  }, [data]);

  const statCards = [
    { label: 'NO2 Average', value: `${metrics.avgNo2.toFixed(1)} ug/m3`, icon: Wind, accent: 'from-cyan-500 to-sky-600' },
    { label: 'O3 Average', value: `${metrics.avgO3.toFixed(1)} ug/m3`, icon: Activity, accent: 'from-emerald-500 to-teal-600' },
    { label: 'AQI Estimate', value: metrics.aqi.toString(), icon: Gauge, accent: 'from-amber-500 to-orange-600' },
    { label: 'Data Points', value: metrics.points.toString(), icon: Database, accent: 'from-violet-500 to-fuchsia-600' },
  ];

  return (
    <div className="space-y-6 pb-10">
      <section className="grid gap-4 rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 font-medium text-emerald-600 dark:text-emerald-400">
              <span className="live-dot" /> Live
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/70 px-3 py-1">
              <CalendarRange size={14} /> {formatLiveClock(clock)} IST
            </span>
          </div>
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.25em] text-cyan-600/80">Operations overview</p>
            <h1 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">Delhi air quality, mapped live from forecast output.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Track station health, pollutant curves, and a blended AQI estimate from the current forecast window. The interface is tuned for quick monitoring with the latest CSV-backed records.
            </p>
          </div>
        </div>

        <div className="grid gap-3 rounded-[24px] border border-cyan-500/15 bg-slate-950 px-5 py-4 text-slate-100 shadow-xl shadow-cyan-900/20">
          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-300">Date controls</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-2 text-xs uppercase tracking-[0.22em] text-slate-400">
              From
              <input
                type="date"
                value={fromDate}
                min={minDate}
                max={toDate}
                onChange={(event) => setFromDate(event.target.value)}
                disabled={loadingBounds}
                className="w-full rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none ring-0 transition focus:border-cyan-400"
              />
            </label>
            <label className="space-y-2 text-xs uppercase tracking-[0.22em] text-slate-400">
              To
              <input
                type="date"
                value={toDate}
                min={fromDate}
                max={maxDate}
                onChange={(event) => setToDate(event.target.value)}
                disabled={loadingBounds}
                className="w-full rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none ring-0 transition focus:border-cyan-400"
              />
            </label>
          </div>
          <label className="space-y-2 text-xs uppercase tracking-[0.22em] text-slate-400">
            Granularity
            <select
              value={granularity}
              onChange={(event) => setGranularity(event.target.value)}
              className="w-full rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400"
            >
              {GRANULARITIES.slice(0, 3).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-2xl bg-slate-900/80 p-4 text-xs text-slate-400">
            {loadingBounds
              ? 'Detecting the available dataset date range...'
              : 'Current range loads all seven stations into the dashboard summary. Hover over the map or station cards to inspect location-specific estimates.'}
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon, accent }) => (
          <div key={label} className="rounded-[24px] border border-white/50 bg-white/70 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
            <div className={`inline-flex rounded-2xl bg-gradient-to-br ${accent} p-3 text-white shadow-lg`}>
              <Icon size={18} />
            </div>
            <div className="mt-5 text-sm font-medium text-muted-foreground">{label}</div>
            <div className="mt-2 text-3xl font-black tracking-tight">{value}</div>
          </div>
        ))}
      </section>

      {/* ═══ NEXT-DAY FORECAST OUTLOOK ═══ */}
      {nextDayForecast && (
        <section className="rounded-[28px] border border-amber-500/20 bg-gradient-to-br from-amber-50/80 via-white/80 to-orange-50/80 p-6 shadow-2xl shadow-amber-900/5 backdrop-blur-xl dark:from-amber-950/30 dark:via-card/80 dark:to-orange-950/30 dark:border-amber-500/10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 p-2.5 text-white shadow-lg">
                  <TrendingUp size={18} />
                </div>
                <p className="text-sm font-medium uppercase tracking-[0.24em] text-amber-600/80 dark:text-amber-400/80">Forecast outlook</p>
              </div>
              <h2 className="mt-2 text-2xl font-black tracking-tight">
                Next prediction — {nextDayForecast.dateStr}
              </h2>
            </div>
            <div className={`rounded-2xl border px-5 py-3 text-center ${
              nextDayForecast.aqi <= 100
                ? 'border-emerald-500/20 bg-emerald-500/10'
                : nextDayForecast.aqi <= 200
                ? 'border-amber-500/20 bg-amber-500/10'
                : 'border-red-500/20 bg-red-500/10'
            }`}>
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">AQI</div>
              <div className="text-3xl font-black">{nextDayForecast.aqi}</div>
              <div className={`text-sm font-bold ${nextDayForecast.categoryColor}`}>{nextDayForecast.category}</div>
            </div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/50 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">NO2 forecast</div>
              <div className="mt-2 text-2xl font-black">{nextDayForecast.no2.toFixed(1)} <span className="text-sm font-medium text-muted-foreground">µg/m³</span></div>
              <div className={`mt-1 text-sm font-medium ${
                nextDayForecast.no2Trend === 'Rising' ? 'text-rose-500' : nextDayForecast.no2Trend === 'Falling' ? 'text-emerald-500' : 'text-slate-500'
              }`}>↕ {nextDayForecast.no2Trend}</div>
            </div>
            <div className="rounded-2xl border border-white/50 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">O3 forecast</div>
              <div className="mt-2 text-2xl font-black">{nextDayForecast.o3.toFixed(1)} <span className="text-sm font-medium text-muted-foreground">µg/m³</span></div>
              <div className={`mt-1 text-sm font-medium ${
                nextDayForecast.o3Trend === 'Rising' ? 'text-rose-500' : nextDayForecast.o3Trend === 'Falling' ? 'text-emerald-500' : 'text-slate-500'
              }`}>↕ {nextDayForecast.o3Trend}</div>
            </div>
            <div className="rounded-2xl border border-white/50 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Health advisory</div>
              <div className="mt-2 text-sm leading-6 text-muted-foreground">
                {nextDayForecast.aqi <= 50 && 'Air quality is excellent. Enjoy outdoor activities freely.'}
                {nextDayForecast.aqi > 50 && nextDayForecast.aqi <= 100 && 'Air quality is acceptable. Sensitive individuals should limit prolonged outdoor exertion.'}
                {nextDayForecast.aqi > 100 && nextDayForecast.aqi <= 200 && 'Moderate pollution. Reduce outdoor exercise duration, especially for children and elderly.'}
                {nextDayForecast.aqi > 200 && 'Poor air quality. Avoid outdoor activities. Use masks if going outside.'}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Interactive Delhi station map</h2>
              <p className="text-sm text-muted-foreground">Animated station markers update with the current forecast summary.</p>
            </div>
            <div className="rounded-full border border-border/70 px-3 py-1 text-xs font-medium text-muted-foreground">7 live stations</div>
          </div>

          <div className="relative overflow-hidden rounded-[24px] border border-slate-200/70 bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.14),_transparent_32%),linear-gradient(180deg,#e6f5fb_0%,#c8e6f4_58%,#eaf6fb_100%)] p-4 dark:border-white/10 dark:bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.18),_transparent_30%),linear-gradient(180deg,#12212e_0%,#182c3f_56%,#102031_100%)]">
            <svg viewBox="0 0 420 380" className="h-[420px] w-full">
              <defs>
                <filter id="softGlow">
                  <feGaussianBlur stdDeviation="6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <polygon points={delhiOutline} fill="rgba(15,118,110,0.15)" stroke="rgba(8,145,178,0.9)" strokeWidth="4" strokeLinejoin="round" />
              <path d="M110 110 C 180 140, 220 160, 320 220" stroke="rgba(14,116,144,0.25)" strokeWidth="10" fill="none" strokeLinecap="round" />
              <path d="M88 250 C 155 220, 220 200, 300 115" stroke="rgba(59,130,246,0.2)" strokeWidth="8" fill="none" strokeLinecap="round" />
              {stationStatuses.map((site) => {
                const x = ((site.lng - mapBounds.minLng) / (mapBounds.maxLng - mapBounds.minLng)) * 280 + 70;
                const y = ((mapBounds.maxLat - site.lat) / (mapBounds.maxLat - mapBounds.minLat)) * 250 + 55;
                const active = hoveredStationId === site.id;
                return (
                  <g
                    key={site.id}
                    transform={`translate(${x}, ${y})`}
                    onMouseEnter={() => setHoveredStationId(site.id)}
                    onMouseLeave={() => setHoveredStationId(null)}
                    className="cursor-pointer"
                  >
                    <circle r={active ? 26 : 20} className="map-pulse" fill="rgba(56,189,248,0.16)" />
                    <circle r={active ? 12 : 9} fill={site.aqi > 180 ? '#f43f5e' : site.aqi > 120 ? '#f59e0b' : '#10b981'} filter="url(#softGlow)" />
                    <circle r={active ? 5 : 4} fill="#ffffff" />
                    <text x={0} y={active ? -24 : -18} textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold dark:fill-slate-100">
                      {site.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {selectedStation && (
              <div className="absolute right-6 top-6 w-60 rounded-3xl border border-white/60 bg-white/85 p-4 text-sm shadow-xl shadow-slate-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/70">
                <div className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-600">Hover details</div>
                <div className="mt-2 text-xl font-bold">{selectedStation.name}</div>
                <div className={`mt-1 text-sm font-semibold ${stationTone(selectedStation.aqi)}`}>{selectedStation.status}</div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
                  <div className="rounded-2xl bg-background/80 p-3">
                    <div className="font-semibold text-muted-foreground">NO2</div>
                    <div className="mt-1 text-lg font-bold">{selectedStation.no2}</div>
                  </div>
                  <div className="rounded-2xl bg-background/80 p-3">
                    <div className="font-semibold text-muted-foreground">O3</div>
                    <div className="mt-1 text-lg font-bold">{selectedStation.o3}</div>
                  </div>
                  <div className="rounded-2xl bg-background/80 p-3">
                    <div className="font-semibold text-muted-foreground">AQI</div>
                    <div className="mt-1 text-lg font-bold">{selectedStation.aqi}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Station status</h2>
              <p className="text-sm text-muted-foreground">Scaled from the latest forecast and site baseline.</p>
            </div>
            <div className="rounded-full border border-border/70 px-3 py-1 text-xs font-medium text-muted-foreground">Updated each refresh</div>
          </div>
          <div className="space-y-3">
            {stationStatuses.map((site) => (
              <div
                key={site.id}
                onMouseEnter={() => setHoveredStationId(site.id)}
                onMouseLeave={() => setHoveredStationId(null)}
                className="flex items-center justify-between rounded-3xl border border-border/70 bg-background/60 px-4 py-3 transition hover:border-cyan-500/30 hover:shadow-lg"
              >
                <div className="flex items-center gap-3">
                  <span className={`h-3 w-3 rounded-full ${stationDot(site.aqi)}`} />
                  <div>
                    <div className="font-semibold">{site.name}</div>
                    <div className="text-xs text-muted-foreground">NO2 {site.no2} | O3 {site.o3}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold">{site.aqi}</div>
                  <div className={`text-xs font-semibold ${stationTone(site.aqi)}`}>{site.status}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight">NO2 trend</h2>
            <p className="text-sm text-muted-foreground">Forecasted nitrogen dioxide concentrations across the selected window.</p>
          </div>
          <div className="h-[320px]">
            {loadingData ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Loading NO2 series...</div>
            ) : (
              <ResponsiveContainer>
                <LineChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="time" tickFormatter={formatChartTime} minTickGap={28} stroke="currentColor" fontSize={12} />
                  <YAxis stroke="currentColor" fontSize={12} />
                  <Tooltip labelFormatter={formatChartTime} />
                  <Legend />
                  <Line type="monotone" dataKey="predicted_NO2" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} name="Predicted NO2" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
          <div className="mb-4">
            <h2 className="text-2xl font-bold tracking-tight">O3 trend</h2>
            <p className="text-sm text-muted-foreground">Forecasted ozone concentrations across the same horizon.</p>
          </div>
          <div className="h-[320px]">
            {loadingData ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Loading O3 series...</div>
            ) : (
              <ResponsiveContainer>
                <LineChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="time" tickFormatter={formatChartTime} minTickGap={28} stroke="currentColor" fontSize={12} />
                  <YAxis stroke="currentColor" fontSize={12} />
                  <Tooltip labelFormatter={formatChartTime} />
                  <Legend />
                  <Line type="monotone" dataKey="predicted_O3" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} name="Predicted O3" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-[28px] border border-white/50 bg-white/75 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-card/80">
        <div className="mb-4">
          <h2 className="text-2xl font-bold tracking-tight">Combined pollutant and AQI view</h2>
          <p className="text-sm text-muted-foreground">Dual-axis chart showing pollutant curves together with the blended AQI estimate.</p>
        </div>
        <div className="h-[360px]">
          {loadingData ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Loading combined chart...</div>
          ) : (
            <ResponsiveContainer>
              <ComposedChart data={combinedData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                <XAxis dataKey="time" tickFormatter={formatChartTime} minTickGap={28} stroke="currentColor" fontSize={12} />
                <YAxis yAxisId="left" stroke="currentColor" fontSize={12} />
                <YAxis yAxisId="right" orientation="right" stroke="currentColor" fontSize={12} />
                <Tooltip labelFormatter={formatChartTime} />
                <Legend />
                <Area yAxisId="right" type="monotone" dataKey="aqiEstimate" fill="#f59e0b" fillOpacity={0.16} stroke="#f59e0b" strokeWidth={2} name="AQI estimate" />
                <Line yAxisId="left" type="monotone" dataKey="predicted_NO2" stroke="#0ea5e9" strokeWidth={3} dot={false} name="Predicted NO2" />
                <Line yAxisId="left" type="monotone" dataKey="predicted_O3" stroke="#10b981" strokeWidth={3} dot={false} name="Predicted O3" />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
};
