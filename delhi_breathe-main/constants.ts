import { Site, Model } from './types';

// ═══════════════════════════════════════════════════════════════
//  SITES — Real pollution statistics from SIH 2025 training data
//  Each site's no2Avg/o3Avg/std comes from actual ground monitoring
// ═══════════════════════════════════════════════════════════════
export const SITES: Site[] = [
  { id: 1, name: 'Ashok Vihar',    lat: 28.69536, lng: 77.18168, pollutionLevel: 180, no2Avg: 35.8, o3Avg: 26.7, no2Std: 28.3, o3Std: 31.5 },
  { id: 2, name: 'Dwarka Sector 8',lat: 28.5718,  lng: 77.07125, pollutionLevel: 120, no2Avg: 33.4, o3Avg: 26.1, no2Std: 24.4, o3Std: 30.1 },
  { id: 3, name: 'JLN Stadium',    lat: 28.58278, lng: 77.23441, pollutionLevel: 150, no2Avg: 53.0, o3Avg: 34.0, no2Std: 35.8, o3Std: 40.3 },
  { id: 4, name: 'Narela',         lat: 28.82286, lng: 77.10197, pollutionLevel: 210, no2Avg: 32.3, o3Avg: 41.6, no2Std: 23.6, o3Std: 36.4 },
  { id: 5, name: 'Okhla Phase 2',  lat: 28.53077, lng: 77.27123, pollutionLevel: 230, no2Avg: 53.5, o3Avg: 30.1, no2Std: 34.6, o3Std: 31.6 },
  { id: 6, name: 'Rohini',         lat: 28.72954, lng: 77.09601, pollutionLevel: 195, no2Avg: 24.2, o3Avg: 21.0, no2Std: 18.4, o3Std: 25.8 },
  { id: 7, name: 'Sonia Vihar',    lat: 28.71052, lng: 77.24951, pollutionLevel: 160, no2Avg: 32.8, o3Avg: 35.9, no2Std: 23.6, o3Std: 36.8 },
];

// ═══════════════════════════════════════════════════════════════
//  MODELS — Real evaluation metrics from XGBoost + LightGBM training
//  Only including models that were actually trained and evaluated
// ═══════════════════════════════════════════════════════════════
export const MODELS: Model[] = [
  {
    id: 'xgboost-o3', name: 'XGBoost (O3)', type: 'Gradient Boosting',
    rmse: 5.74, r2: 0.93, mae: 2.90,
    inferenceMs: 42, stability: 96, energyScore: 78,
    description: 'XGBoost regressor trained on O3 target with 155 engineered features. Ensemble member.',
  },
  {
    id: 'xgboost-no2', name: 'XGBoost (NO2)', type: 'Gradient Boosting',
    rmse: 8.44, r2: 0.87, mae: 4.98,
    inferenceMs: 45, stability: 94, energyScore: 76,
    description: 'XGBoost regressor trained on NO2 target with 155 engineered features. Ensemble member.',
  },
  {
    id: 'lgbm-o3', name: 'LightGBM (O3)', type: 'Gradient Boosting',
    rmse: 5.62, r2: 0.94, mae: 2.75,
    inferenceMs: 35, stability: 95, energyScore: 82,
    description: 'LightGBM regressor for O3 prediction. Best single-model R² for ozone forecasting.',
  },
  {
    id: 'lgbm-no2', name: 'LightGBM (NO2)', type: 'Gradient Boosting',
    rmse: 8.35, r2: 0.88, mae: 4.91,
    inferenceMs: 38, stability: 93, energyScore: 80,
    description: 'LightGBM regressor for NO2 prediction. Strong performance with faster inference.',
  },
  {
    id: 'ensemble-o3', name: 'Ensemble (O3)', type: 'Ensemble',
    rmse: 5.64, r2: 0.93, mae: 2.80,
    inferenceMs: 80, stability: 97, energyScore: 70,
    description: 'Average ensemble of XGBoost + LightGBM for O3. Used in production pipeline.',
  },
  {
    id: 'ensemble-no2', name: 'Ensemble (NO2)', type: 'Ensemble',
    rmse: 8.37, r2: 0.87, mae: 4.92,
    inferenceMs: 83, stability: 96, energyScore: 68,
    description: 'Average ensemble of XGBoost + LightGBM for NO2. Used in production pipeline.',
  },
];

export const POLLUTANTS = ['NO2', 'O3', 'PM2.5', 'PM10', 'SO2', 'CO'];
export const GRANULARITIES = ['1h', '6h', '1d', '1w', '1m'];
export const DEFAULT_FROM_DATE = '2024-07-01';
export const DEFAULT_TO_DATE = '2026-04-30';

// ═══════════════════════════════════════════════════════════════
//  CPCB AQI — Official breakpoints from Central Pollution Control Board
// ═══════════════════════════════════════════════════════════════
export const CPCB_AQI_SCALE = [
  { category: 'Good', range: '0-50', color: '#16a34a', guidance: 'Clean air, outdoor activity safe.' },
  { category: 'Satisfactory', range: '51-100', color: '#65a30d', guidance: 'Minor discomfort for sensitive groups.' },
  { category: 'Moderate', range: '101-200', color: '#eab308', guidance: 'Limit intense outdoor exertion.' },
  { category: 'Poor', range: '201-300', color: '#f97316', guidance: 'Respiratory discomfort likely.' },
  { category: 'Very Poor', range: '301-400', color: '#ef4444', guidance: 'Avoid prolonged outdoor exposure.' },
  { category: 'Severe', range: '401-500', color: '#7f1d1d', guidance: 'Health alert. Stay indoors when possible.' },
];

/**
 * Official CPCB AQI sub-index breakpoints
 * Source: https://app.cpcbccr.com/ccr_docs/AQI-EP_Report.pdf
 */
interface AqiBreakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

const NO2_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0,   cHigh: 40,  iLow: 0,   iHigh: 50 },
  { cLow: 41,  cHigh: 80,  iLow: 51,  iHigh: 100 },
  { cLow: 81,  cHigh: 180, iLow: 101, iHigh: 200 },
  { cLow: 181, cHigh: 280, iLow: 201, iHigh: 300 },
  { cLow: 281, cHigh: 400, iLow: 301, iHigh: 400 },
  { cLow: 401, cHigh: 500, iLow: 401, iHigh: 500 },
];

const O3_BREAKPOINTS: AqiBreakpoint[] = [
  { cLow: 0,   cHigh: 50,  iLow: 0,   iHigh: 50 },
  { cLow: 51,  cHigh: 100, iLow: 51,  iHigh: 100 },
  { cLow: 101, cHigh: 168, iLow: 101, iHigh: 200 },
  { cLow: 169, cHigh: 208, iLow: 201, iHigh: 300 },
  { cLow: 209, cHigh: 748, iLow: 301, iHigh: 400 },
];

/**
 * Calculate CPCB sub-index for a single pollutant using linear interpolation.
 * Formula: I_p = ((I_hi - I_lo) / (BP_hi - BP_lo)) × (C_p - BP_lo) + I_lo
 */
function calcSubIndex(concentration: number, breakpoints: AqiBreakpoint[]): number {
  if (concentration < 0) return 0;
  for (const bp of breakpoints) {
    if (concentration >= bp.cLow && concentration <= bp.cHigh) {
      return Math.round(
        ((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (concentration - bp.cLow) + bp.iLow
      );
    }
  }
  // Beyond last breakpoint
  return 500;
}

/**
 * Calculate official CPCB AQI from NO2 and O3 concentrations.
 * AQI = max of all sub-indices (we only have NO2 and O3).
 */
export function calculateCpcbAqi(no2: number, o3: number): number {
  const no2SubIndex = calcSubIndex(no2, NO2_BREAKPOINTS);
  const o3SubIndex = calcSubIndex(o3, O3_BREAKPOINTS);
  return Math.max(no2SubIndex, o3SubIndex);
}

export const NAAQS_LIMITS = [
  { pollutant: 'PM2.5', averaging: '24 hours', limit: '60 ug/m3' },
  { pollutant: 'PM10', averaging: '24 hours', limit: '100 ug/m3' },
  { pollutant: 'NO2', averaging: '24 hours', limit: '80 ug/m3' },
  { pollutant: 'SO2', averaging: '24 hours', limit: '80 ug/m3' },
  { pollutant: 'O3', averaging: '8 hours', limit: '100 ug/m3' },
  { pollutant: 'CO', averaging: '8 hours', limit: '2 mg/m3' },
];

export const generateChartData = (days: number) => {
  const data = [];
  const now = new Date();
  for (let i = 0; i < days * 24; i += 1) {
    const date = new Date(now.getTime() - (days * 24 - i) * 3600 * 1000);
    data.push({
      time: date.toISOString(),
      NO2: Math.floor(Math.random() * 50) + 20 + Math.sin(i / 10) * 10,
      O3: Math.floor(Math.random() * 40) + 10 + Math.cos(i / 12) * 15,
      predicted_NO2: Math.floor(Math.random() * 50) + 22 + Math.sin(i / 10) * 10,
      predicted_O3: Math.floor(Math.random() * 40) + 12 + Math.cos(i / 12) * 15,
    });
  }
  return data;
};
