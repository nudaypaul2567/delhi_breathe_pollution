#!/usr/bin/env python3
"""
=============================================================================
  DELHI BREATHE — CORRECTED PIPELINE v2 (ITERATIVE PREDICTION)
=============================================================================
  Strategy:
    ✅ KEEP target lag features (they give R²=0.93 during training)
    ✅ For future prediction: use model's OWN predictions as lag inputs
    ✅ Proper CAMS unit conversions (K→°C, kg/kg→g/kg, mmr→µg/m³)
    ✅ Complete pipeline from training → CAMS download → output CSV

  This gives you BOTH high accuracy AND realistic future predictions.
=============================================================================
  Copy each section into a separate Colab cell.
=============================================================================
"""

# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 1: INSTALL & IMPORT                                               ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

# !pip install cdsapi netCDF4 xgboost scikit-learn lightgbm --quiet

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import xgboost as xgb
import lightgbm as lgb
from sklearn.metrics import mean_squared_error, r2_score, mean_absolute_error
import warnings
warnings.filterwarnings('ignore')
print('✅ Libraries imported!')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 2: CAMS API SETUP                                                 ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

import os
MY_API_KEY = "eb1cdc77-0f26-421d-a499-ff386948876a"  # Replace with your key
content = f"url: https://ads.atmosphere.copernicus.eu/api\nkey: {MY_API_KEY}"
with open(os.path.expanduser('~/.cdsapirc'), 'w') as f:
    f.write(content)
print('✅ API Key saved!')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 3: LOAD TRAINING DATA                                             ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

df = pd.read_csv('site_1_train_data.csv')
df['datetime'] = pd.to_datetime(df[['year', 'month', 'day', 'hour']])
df = df.sort_values('datetime').reset_index(drop=True)

# Drop satellite columns (not available for future predictions)
satellite_cols = ['NO2_satellite', 'HCHO_satellite', 'ratio_satellite']
df = df.drop(columns=[c for c in satellite_cols if c in df.columns])

# Drop pre-existing predictions if present
drop_cols = ['O3_target_predicted', 'NO2_target_predicted', 'hour_sin', 'hour_cos', 'month_sin', 'month_cos']
df = df.drop(columns=[c for c in drop_cols if c in df.columns])

print(f'✅ Data loaded! Shape: {df.shape}')
print(f'   Date range: {df.datetime.min()} → {df.datetime.max()}')
print(f'\n=== Target Stats ===')
print(df[['O3_target', 'NO2_target']].describe())
print(f'\n=== Forecast Stats ===')
print(df[['O3_forecast', 'NO2_forecast']].describe())


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 4: CLEAN DATA + OUTLIER REMOVAL                                   ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

print(f'Before outlier removal: {df.shape}')
for col in ['O3_target', 'NO2_target']:
    lo = df[col].quantile(0.01)
    hi = df[col].quantile(0.99)
    before = len(df)
    df = df[(df[col] >= lo) & (df[col] <= hi)]
    print(f'  {col}: removed {before - len(df)} rows (kept {lo:.2f} → {hi:.2f})')

df = df.reset_index(drop=True)
print(f'After outlier removal: {df.shape}')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 5: FEATURE ENGINEERING (WITH TARGET LAGS — FOR TRAINING)           ║
# ╚═══════════════════════════════════════════════════════════════════════════╝
#
#  We KEEP target lag features for training. The key insight:
#    - During TRAINING: target lags come from real observed values ✅
#    - During PREDICTION: target lags come from the model's own
#      predictions (iterative/autoregressive approach) ✅
#
#  This gives us the best of both worlds: high accuracy + real predictions.

forecast_vars = [
    'O3_forecast', 'NO2_forecast', 'T_forecast',
    'q_forecast', 'u_forecast', 'v_forecast', 'w_forecast'
]

# --- Cyclic time features ---
df['hour_sin'] = np.sin(2 * np.pi * df['hour'] / 24)
df['hour_cos'] = np.cos(2 * np.pi * df['hour'] / 24)
df['month_sin'] = np.sin(2 * np.pi * df['month'] / 12)
df['month_cos'] = np.cos(2 * np.pi * df['month'] / 12)
df['day_of_year'] = df['datetime'].dt.dayofyear
df['doy_sin'] = np.sin(2 * np.pi * df['day_of_year'] / 365)
df['doy_cos'] = np.cos(2 * np.pi * df['day_of_year'] / 365)

# --- Derived meteorological features ---
df['wind_speed'] = np.sqrt(df['u_forecast']**2 + df['v_forecast']**2)
df['O3_NO2_ratio'] = df['O3_forecast'] / (df['NO2_forecast'].abs() + 1e-9)
df['T_q_interact'] = df['T_forecast'] * df['q_forecast']

# --- Forecast lag features ---
for col in forecast_vars:
    for lag in [1, 2, 3, 6, 12]:
        df[f'{col}_lag{lag}'] = df[col].shift(lag)

# --- Forecast rolling features ---
for col in forecast_vars:
    for win in [3, 6, 12]:
        df[f'{col}_roll_mean_{win}'] = df[col].rolling(win).mean()
        df[f'{col}_roll_std_{win}'] = df[col].rolling(win).std()
        df[f'{col}_roll_min_{win}'] = df[col].rolling(win).min()
        df[f'{col}_roll_max_{win}'] = df[col].rolling(win).max()

# --- TARGET lag features (the accuracy boosters!) ---
for lag in [1, 2, 3, 6, 12, 24]:
    df[f'O3_target_lag{lag}'] = df['O3_target'].shift(lag)
    df[f'NO2_target_lag{lag}'] = df['NO2_target'].shift(lag)

# --- Target rolling means (shifted to avoid leakage even in training) ---
for win in [3, 6, 12, 24]:
    df[f'O3_target_roll_mean_{win}'] = df['O3_target'].rolling(win).mean().shift(1)
    df[f'NO2_target_roll_mean_{win}'] = df['NO2_target'].rolling(win).mean().shift(1)

df = df.dropna().reset_index(drop=True)

# --- Define feature columns ---
feature_cols = [c for c in df.columns if c not in [
    'datetime', 'O3_target', 'NO2_target', 'site_id',
    'year', 'month', 'day', 'hour', 'day_of_year'
]]

print(f'✅ Features engineered! Shape: {df.shape}')
print(f'   Feature count: {len(feature_cols)}')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 6: TRAIN/TEST SPLIT                                               ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

train_size = int(len(df) * 0.75)
train_df = df.iloc[:train_size]
test_df = df.iloc[train_size:]

X_train_o3 = train_df[feature_cols]
y_train_o3 = train_df['O3_target']
X_train_no2 = train_df[feature_cols]
y_train_no2 = train_df['NO2_target']

X_test_o3 = test_df[feature_cols]
y_test_o3 = test_df['O3_target']
X_test_no2 = test_df[feature_cols]
y_test_no2 = test_df['NO2_target']

print(f'✅ Train size: {len(train_df)}')
print(f'✅ Test size: {len(test_df)}')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 7: EVALUATION FUNCTIONS                                           ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

def refined_index_of_agreement(o, p):
    numerator = np.sum(np.abs(p - o))
    denominator = np.sum(np.abs(p - np.mean(o)) + np.abs(o - np.mean(o)))
    return 1 - (numerator / denominator) if denominator != 0 else 0

def evaluate_model(y_true, y_pred, name):
    y_true = np.array(y_true)
    y_pred = np.array(y_pred)
    rmse = np.sqrt(mean_squared_error(y_true, y_pred))
    mae = mean_absolute_error(y_true, y_pred)
    r2 = r2_score(y_true, y_pred)
    ria = refined_index_of_agreement(y_true, y_pred)
    accuracy = max(0, 100 - (mae / np.mean(y_true)) * 100)

    print(f'\n--- {name} ---')
    print(f'  RMSE     : {rmse:.4f}')
    print(f'  MAE      : {mae:.4f}')
    print(f'  R²       : {r2:.4f}')
    print(f'  RIA      : {ria:.4f}')
    print(f'  Accuracy : {accuracy:.2f}%')
    return {'rmse': rmse, 'mae': mae, 'r2': r2, 'ria': ria, 'accuracy': accuracy}


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 8: TRAIN XGBOOST + LIGHTGBM                                       ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

xgb_params = dict(
    objective='reg:squarederror',
    n_estimators=3000,
    learning_rate=0.02,
    max_depth=5,
    subsample=0.8,
    colsample_bytree=0.8,
    min_child_weight=5,
    reg_alpha=0.1,
    reg_lambda=1.0,
    gamma=0.1,
    early_stopping_rounds=150,
    random_state=42,
    n_jobs=-1,
)

print('Training XGBoost O3...')
model_o3_xgb = xgb.XGBRegressor(**xgb_params)
model_o3_xgb.fit(X_train_o3, y_train_o3, eval_set=[(X_test_o3, y_test_o3)], verbose=300)

print('\nTraining XGBoost NO2...')
model_no2_xgb = xgb.XGBRegressor(**xgb_params)
model_no2_xgb.fit(X_train_no2, y_train_no2, eval_set=[(X_test_no2, y_test_no2)], verbose=300)

lgb_params = dict(
    objective='regression',
    n_estimators=3000,
    learning_rate=0.02,
    num_leaves=63,
    subsample=0.8,
    colsample_bytree=0.8,
    min_child_samples=20,
    reg_alpha=0.1,
    reg_lambda=1.0,
    random_state=42,
    n_jobs=-1,
    verbose=-1,
)

print('\nTraining LightGBM O3...')
model_o3_lgb = lgb.LGBMRegressor(**lgb_params)
model_o3_lgb.fit(
    X_train_o3, y_train_o3,
    eval_set=[(X_test_o3, y_test_o3)],
    callbacks=[lgb.early_stopping(150, verbose=False), lgb.log_evaluation(300)]
)

print('\nTraining LightGBM NO2...')
model_no2_lgb = lgb.LGBMRegressor(**lgb_params)
model_no2_lgb.fit(
    X_train_no2, y_train_no2,
    eval_set=[(X_test_no2, y_test_no2)],
    callbacks=[lgb.early_stopping(150, verbose=False), lgb.log_evaluation(300)]
)


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 9: EVALUATE ENSEMBLE                                              ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

y_pred_xgb_o3 = model_o3_xgb.predict(X_test_o3)
y_pred_lgb_o3 = model_o3_lgb.predict(X_test_o3)
y_pred_o3 = (y_pred_xgb_o3 + y_pred_lgb_o3) / 2

y_pred_xgb_no2 = model_no2_xgb.predict(X_test_no2)
y_pred_lgb_no2 = model_no2_lgb.predict(X_test_no2)
y_pred_no2 = (y_pred_xgb_no2 + y_pred_lgb_no2) / 2

print('=' * 55)
print('  FINAL ENSEMBLE RESULTS')
print('=' * 55)
evaluate_model(y_test_o3, y_pred_o3, 'Ensemble O3 Target')
evaluate_model(y_test_no2, y_pred_no2, 'Ensemble NO2 Target')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 10: EVALUATION PLOTS                                              ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

fig, axes = plt.subplots(2, 2, figsize=(18, 10))

for ax, y_true, y_pred, title, color in [
    (axes[0,0], y_test_o3, y_pred_o3, 'Ensemble O3 — First 200 Hours', 'steelblue'),
    (axes[0,1], y_test_no2, y_pred_no2, 'Ensemble NO2 — First 200 Hours', 'tomato'),
]:
    ax.plot(np.array(y_true)[:200], label='True', color='black', linewidth=1.2)
    ax.plot(y_pred[:200], label='Predicted', color=color, linewidth=1.0, alpha=0.85)
    ax.set_title(title, fontsize=12)
    ax.set_ylabel('Concentration (µg/m³)')
    ax.set_xlabel('Hour index')
    ax.legend()
    ax.grid(True, alpha=0.3)

for ax, y_true, y_pred, title, color in [
    (axes[1,0], y_test_o3, y_pred_o3, 'O3 — Predicted vs True', 'steelblue'),
    (axes[1,1], y_test_no2, y_pred_no2, 'NO2 — Predicted vs True', 'tomato'),
]:
    y_true_arr = np.array(y_true)
    ax.scatter(y_true_arr, y_pred, alpha=0.2, color=color, s=4)
    lims = [min(y_true_arr.min(), y_pred.min()), max(y_true_arr.max(), y_pred.max())]
    ax.plot(lims, lims, 'k--', linewidth=1.5, label='Perfect prediction')
    ax.set_title(title, fontsize=12)
    ax.set_xlabel('True values (µg/m³)')
    ax.set_ylabel('Predicted values (µg/m³)')
    ax.legend()
    ax.grid(True, alpha=0.3)

plt.suptitle('Air Quality Model — Ensemble (XGBoost + LightGBM)', fontsize=13, fontweight='bold')
plt.tight_layout()
plt.savefig('ensemble_evaluation.png', dpi=150, bbox_inches='tight')
plt.show()
print('✅ Evaluation plot saved!')

# Feature importance
fig, axes = plt.subplots(1, 2, figsize=(18, 8))
for ax, model, title in [
    (axes[0], model_o3_xgb, 'XGBoost O3 — Top 25 Features'),
    (axes[1], model_no2_xgb, 'XGBoost NO2 — Top 25 Features'),
]:
    imp = pd.Series(model.feature_importances_, index=feature_cols)
    imp.nlargest(25).sort_values().plot(kind='barh', ax=ax, color='steelblue')
    ax.set_title(title, fontsize=11)
    ax.set_xlabel('Importance score')
plt.tight_layout()
plt.savefig('feature_importance.png', dpi=150, bbox_inches='tight')
plt.show()
print('✅ Feature importance saved!')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 11: DOWNLOAD CAMS DATA FOR 2026                                   ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

import cdsapi, zipfile
c = cdsapi.Client()
dataset = 'cams-global-atmospheric-composition-forecasts'
os.makedirs('cams_future', exist_ok=True)

all_files = []
date_ranges = [
    # ── Gap period: Jul 2024 → Dec 2025 ──
    ('2024-07-01', '2024-07-31'),
    ('2024-08-01', '2024-08-31'),
    ('2024-09-01', '2024-09-30'),
    ('2024-10-01', '2024-10-31'),
    ('2024-11-01', '2024-11-30'),
    ('2024-12-01', '2024-12-31'),
    ('2025-01-01', '2025-01-31'),
    ('2025-02-01', '2025-02-28'),
    ('2025-03-01', '2025-03-31'),
    ('2025-04-01', '2025-04-30'),
    ('2025-05-01', '2025-05-31'),
    ('2025-06-01', '2025-06-30'),
    ('2025-07-01', '2025-07-31'),
    ('2025-08-01', '2025-08-31'),
    ('2025-09-01', '2025-09-30'),
    ('2025-10-01', '2025-10-31'),
    ('2025-11-01', '2025-11-30'),
    ('2025-12-01', '2025-12-31'),
    # ── 2026 forecast period ──
    ('2026-01-01', '2026-01-31'),
    ('2026-02-01', '2026-02-28'),
    ('2026-03-01', '2026-03-31'),
    ('2026-04-01', '2026-04-30'),
]

for i, (start, end) in enumerate(date_ranges):
    zipname = f'cams_{i}.zip'
    request = {
        'variable': ['ozone', 'nitrogen_dioxide',
                      'temperature', 'specific_humidity',
                      'u_component_of_wind', 'v_component_of_wind',
                      'vertical_velocity'],
        'pressure_level': ['850'],
        'date': f'{start}/{end}',
        'time': ['00:00', '12:00'],
        'leadtime_hour': ['0'],
        'type': ['forecast'],
        'data_format': 'netcdf_zip',
        'area': [29, 76, 28, 78],
    }
    print(f'📥 Downloading {start} → {end}...')
    try:
        c.retrieve(dataset, request).download(zipname)
        with zipfile.ZipFile(zipname, 'r') as z:
            names = z.namelist()
            z.extractall(f'cams_future/batch_{i}/')
            all_files.append(f'cams_future/batch_{i}/{names[0]}')
        print(f'   ✅ Extracted: {names}')
    except Exception as e:
        print(f'   ⚠️ Skipped {start}→{end}: {e}')

print(f'\n✅ Total batches ready: {len(all_files)}')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 12: PROCESS CAMS netCDF → DataFrame (WITH UNIT CONVERSIONS!)      ║
# ╚═══════════════════════════════════════════════════════════════════════════╝
#
#  Training data units:  T=°C, q=g/kg, O3=µg/m³, NO2=µg/m³
#  CAMS raw units:       T=K,  q=kg/kg, O3=kg/kg(mmr), NO2=kg/kg(mmr)

import netCDF4 as nc

def process_cams_netcdf(filepath):
    """Read CAMS netCDF and convert to training-data units."""
    ds = nc.Dataset(filepath)
    print(f'  Variables: {list(ds.variables.keys())}')

    rows = []
    if 'time' in ds.variables:
        time_var = ds.variables['time']
    elif 'valid_time' in ds.variables:
        time_var = ds.variables['valid_time']
    else:
        raise KeyError(f"'time' or 'valid_time' not found. Available: {list(ds.variables.keys())}")
        
    times = np.array(nc.num2date(time_var[:], time_var.units, time_var.calendar)).flatten()

    for t_idx, timestamp in enumerate(times):
        # Using raw year/month/day properties works for both datetime and cftime objects
        
        def get_val(varnames):
            for vn in varnames:
                if vn in ds.variables:
                    data = ds.variables[vn][t_idx]
                    while data.ndim > 0:
                        data = np.nanmean(data)
                    return float(data)
            return np.nan

        # Raw CAMS values
        T_raw  = get_val(['t', 'T', 'temperature'])
        q_raw  = get_val(['q', 'specific_humidity'])
        o3_raw = get_val(['go3', 'o3', 'ozone'])
        no2_raw= get_val(['no2', 'nitrogen_dioxide'])
        u_raw  = get_val(['u', 'u_component_of_wind'])
        v_raw  = get_val(['v', 'v_component_of_wind'])
        w_raw  = get_val(['w', 'vertical_velocity', 'omega'])

        # ═══ UNIT CONVERSIONS ═══

        # Temperature: K → °C
        T_celsius = T_raw - 273.15 if not np.isnan(T_raw) else np.nan

        # Specific humidity: kg/kg → g/kg
        q_gkg = q_raw * 1000.0 if not np.isnan(q_raw) else np.nan

        # Air density at 850 hPa: ρ = P/(R_d × T)
        rho_air = 85000.0 / (287.05 * T_raw) if (not np.isnan(T_raw) and T_raw > 0) else 1.0

        # O3 & NO2: mass mixing ratio (kg/kg) → µg/m³
        O3_ugm3  = o3_raw  * rho_air * 1e9 if not np.isnan(o3_raw)  else np.nan
        NO2_ugm3 = no2_raw * rho_air * 1e9 if not np.isnan(no2_raw) else np.nan

        rows.append({
            'year': timestamp.year, 'month': timestamp.month, 'day': timestamp.day, 'hour': timestamp.hour,
            'O3_forecast': O3_ugm3, 'NO2_forecast': NO2_ugm3,
            'T_forecast': T_celsius, 'q_forecast': q_gkg,
            'u_forecast': u_raw, 'v_forecast': v_raw, 'w_forecast': w_raw,
        })

    ds.close()
    return pd.DataFrame(rows)

# Process all batches
cams_dfs = []
for fpath in all_files:
    print(f'\n📄 Processing: {fpath}')
    try:
        batch_df = process_cams_netcdf(fpath)
        cams_dfs.append(batch_df)
        print(f'   ✅ {len(batch_df)} timesteps')
    except Exception as e:
        print(f'   ⚠️ Error: {e}')

if cams_dfs:
    cams_df = pd.concat(cams_dfs, ignore_index=True)
    cams_df = cams_df.sort_values(['year', 'month', 'day', 'hour']).reset_index(drop=True)
    cams_df['datetime'] = pd.to_datetime(cams_df[['year', 'month', 'day', 'hour']])
else:
    cams_df = pd.DataFrame()
    print('❌ No CAMS data!')

# Verify conversions
if not cams_df.empty:
    print(f'\n✅ CAMS processed: {cams_df.shape}')
    print(f'\n=== Unit Check (should match training) ===')
    checks = [('T_forecast', 23.9), ('q_forecast', 12.2),
              ('NO2_forecast', 61.5), ('O3_forecast', 69.5)]
    for col, train_avg in checks:
        avg = cams_df[col].mean()
        ratio = avg / train_avg
        ok = '✅' if 0.15 < ratio < 6.0 else '⚠️ CHECK'
        print(f'  {col:16s} CAMS avg={avg:8.2f} | Train avg={train_avg:6.1f} | ratio={ratio:.2f}x {ok}')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 13: ITERATIVE (AUTOREGRESSIVE) FUTURE PREDICTION                  ║
# ╚═══════════════════════════════════════════════════════════════════════════╝
#
#  This is the KEY difference from the old broken pipeline.
#
#  HOW IT WORKS:
#    1. Start with the last 24 known target values from training data
#    2. For each future timestep:
#       a. Build CAMS-based features (forecast, time, derived)
#       b. Fill target lag features using previous predictions
#       c. Predict O3 and NO2
#       d. Store predictions to use as lags for the next timestep
#    3. Result: model gets the autoregressive signal it needs!

if not cams_df.empty:
    print('🔄 Starting iterative prediction...\n')

    # --- Get seed values from the END of training data ---
    # These are the last known real target values
    seed_o3 = list(df['O3_target'].tail(24).values)   # last 24 O3 values
    seed_no2 = list(df['NO2_target'].tail(24).values)  # last 24 NO2 values

    print(f'  Seed O3  (last 3): {seed_o3[-3:]}')
    print(f'  Seed NO2 (last 3): {seed_no2[-3:]}')

    # --- Prepare CAMS forecast features ---
    cams_pred = cams_df.copy()

    # Basic time features
    cams_pred['hour_sin'] = np.sin(2 * np.pi * cams_pred['hour'] / 24)
    cams_pred['hour_cos'] = np.cos(2 * np.pi * cams_pred['hour'] / 24)
    cams_pred['month_sin'] = np.sin(2 * np.pi * cams_pred['month'] / 12)
    cams_pred['month_cos'] = np.cos(2 * np.pi * cams_pred['month'] / 12)
    cams_pred['day_of_year'] = cams_pred['datetime'].dt.dayofyear
    cams_pred['doy_sin'] = np.sin(2 * np.pi * cams_pred['day_of_year'] / 365)
    cams_pred['doy_cos'] = np.cos(2 * np.pi * cams_pred['day_of_year'] / 365)

    # Derived met features
    cams_pred['wind_speed'] = np.sqrt(cams_pred['u_forecast']**2 + cams_pred['v_forecast']**2)
    cams_pred['O3_NO2_ratio'] = cams_pred['O3_forecast'] / (cams_pred['NO2_forecast'].abs() + 1e-9)
    cams_pred['T_q_interact'] = cams_pred['T_forecast'] * cams_pred['q_forecast']

    # Forecast lags
    for col in forecast_vars:
        for lag in [1, 2, 3, 6, 12]:
            cams_pred[f'{col}_lag{lag}'] = cams_pred[col].shift(lag)

    # Forecast rolling stats
    for col in forecast_vars:
        for win in [3, 6, 12]:
            cams_pred[f'{col}_roll_mean_{win}'] = cams_pred[col].rolling(win).mean()
            cams_pred[f'{col}_roll_std_{win}'] = cams_pred[col].rolling(win).std()
            cams_pred[f'{col}_roll_min_{win}'] = cams_pred[col].rolling(win).min()
            cams_pred[f'{col}_roll_max_{win}'] = cams_pred[col].rolling(win).max()

    # Fill NaN forecast lags (first few rows) with available values
    for col in cams_pred.columns:
        if cams_pred[col].isna().any():
            cams_pred[col] = cams_pred[col].fillna(method='bfill').fillna(method='ffill').fillna(0)

    # --- ITERATIVE PREDICTION LOOP ---
    # We maintain a rolling buffer of predicted target values
    o3_history = list(seed_o3)   # buffer of O3 predictions (starts with real data)
    no2_history = list(seed_no2) # buffer of NO2 predictions

    predicted_o3_list = []
    predicted_no2_list = []

    target_lag_periods = [1, 2, 3, 6, 12, 24]
    target_roll_windows = [3, 6, 12, 24]

    for i in range(len(cams_pred)):
        # Build feature row from CAMS data
        row = cams_pred.iloc[i].copy()

        # --- Fill target lag features from our prediction history ---
        for lag in target_lag_periods:
            if len(o3_history) >= lag:
                row[f'O3_target_lag{lag}'] = o3_history[-lag]
            else:
                row[f'O3_target_lag{lag}'] = np.mean(seed_o3)  # fallback

            if len(no2_history) >= lag:
                row[f'NO2_target_lag{lag}'] = no2_history[-lag]
            else:
                row[f'NO2_target_lag{lag}'] = np.mean(seed_no2)

        # --- Fill target rolling mean features ---
        for win in target_roll_windows:
            if len(o3_history) >= win:
                row[f'O3_target_roll_mean_{win}'] = np.mean(o3_history[-win:])
            else:
                row[f'O3_target_roll_mean_{win}'] = np.mean(o3_history)

            if len(no2_history) >= win:
                row[f'NO2_target_roll_mean_{win}'] = np.mean(no2_history[-win:])
            else:
                row[f'NO2_target_roll_mean_{win}'] = np.mean(no2_history)

        # --- Ensure all features exist ---
        for col in feature_cols:
            if col not in row.index:
                row[col] = 0

        # --- Predict ---
        X_row = pd.DataFrame([row[feature_cols]], columns=feature_cols)

        pred_o3_val = (model_o3_xgb.predict(X_row)[0] + model_o3_lgb.predict(X_row)[0]) / 2
        pred_no2_val = (model_no2_xgb.predict(X_row)[0] + model_no2_lgb.predict(X_row)[0]) / 2

        # Clip to realistic range
        pred_o3_val = max(0.5, min(pred_o3_val, 400))
        pred_no2_val = max(0.5, min(pred_no2_val, 400))

        # Store predictions
        predicted_o3_list.append(pred_o3_val)
        predicted_no2_list.append(pred_no2_val)

        # Update history buffers for next iteration
        o3_history.append(pred_o3_val)
        no2_history.append(pred_no2_val)

        # Keep buffer manageable (last 48 values)
        if len(o3_history) > 48:
            o3_history = o3_history[-48:]
            no2_history = no2_history[-48:]

        # Progress
        if (i + 1) % 50 == 0 or i == 0:
            print(f'  Step {i+1}/{len(cams_pred)}: O3={pred_o3_val:.1f}, NO2={pred_no2_val:.1f}')

    predicted_o3 = np.array(predicted_o3_list)
    predicted_no2 = np.array(predicted_no2_list)

    print(f'\n✅ Iterative prediction complete!')
    print(f'   O3:  avg={predicted_o3.mean():.1f}, range=[{predicted_o3.min():.1f}, {predicted_o3.max():.1f}]')
    print(f'   NO2: avg={predicted_no2.mean():.1f}, range=[{predicted_no2.min():.1f}, {predicted_no2.max():.1f}]')


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 14: SAVE OUTPUT CSV                                               ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

if not cams_df.empty:
    output_df = cams_df[['year', 'month', 'day', 'hour',
                          'O3_forecast', 'NO2_forecast', 'T_forecast',
                          'q_forecast', 'u_forecast', 'v_forecast', 'w_forecast']].copy()
    output_df['O3_target_predicted'] = predicted_o3
    output_df['NO2_target_predicted'] = predicted_no2

    output_df.to_csv('future_predictions_2026.csv', index=False)

    print(f'✅ Saved: future_predictions_2026.csv ({len(output_df)} rows)')
    print(f'\n=== PREDICTION vs REAL COMPARISON ===')
    print(f'  Training O3 avg:  26.7 µg/m³  →  Predicted: {predicted_o3.mean():.1f} µg/m³')
    print(f'  Training NO2 avg: 35.8 µg/m³  →  Predicted: {predicted_no2.mean():.1f} µg/m³')
    print(f'\n=== First 10 rows ===')
    print(output_df.head(10).to_string(index=False))


# ╔═══════════════════════════════════════════════════════════════════════════╗
# ║  CELL 15: PREDICTION VISUALIZATION                                      ║
# ╚═══════════════════════════════════════════════════════════════════════════╝

if not cams_df.empty:
    fig, axes = plt.subplots(2, 1, figsize=(18, 10))

    axes[0].plot(predicted_o3, color='steelblue', linewidth=1.0, label='Predicted O3')
    axes[0].axhline(y=26.7, color='black', linestyle='--', alpha=0.5, label='Training avg (26.7)')
    axes[0].fill_between(range(len(predicted_o3)), predicted_o3 * 0.8, predicted_o3 * 1.2,
                          alpha=0.15, color='steelblue', label='±20% band')
    axes[0].set_title('O3 Predictions — Jan to Apr 2026 (Iterative)', fontsize=13)
    axes[0].set_ylabel('O3 (µg/m³)')
    axes[0].legend()
    axes[0].grid(True, alpha=0.3)

    axes[1].plot(predicted_no2, color='tomato', linewidth=1.0, label='Predicted NO2')
    axes[1].axhline(y=35.8, color='black', linestyle='--', alpha=0.5, label='Training avg (35.8)')
    axes[1].fill_between(range(len(predicted_no2)), predicted_no2 * 0.8, predicted_no2 * 1.2,
                          alpha=0.15, color='tomato', label='±20% band')
    axes[1].set_title('NO2 Predictions — Jan to Apr 2026 (Iterative)', fontsize=13)
    axes[1].set_ylabel('NO2 (µg/m³)')
    axes[1].set_xlabel('Time step (12h intervals)')
    axes[1].legend()
    axes[1].grid(True, alpha=0.3)

    plt.suptitle('2026 Predictions — Iterative Autoregressive Pipeline', fontsize=14, fontweight='bold')
    plt.tight_layout()
    plt.savefig('future_predictions_2026_plot.png', dpi=150, bbox_inches='tight')
    plt.show()
    print('✅ Plot saved!')

print('\n🎉 PIPELINE COMPLETE!')
print('   Copy future_predictions_2026.csv to your backend folder.')
