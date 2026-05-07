import os
from datetime import datetime
from typing import List

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

router = APIRouter()

try:
    current_dir = os.path.dirname(os.path.abspath(__file__))
    backend_dir = os.path.dirname(current_dir)
    csv_path = os.path.join(backend_dir, 'future_predictions_2026.csv')

    df = pd.read_csv(csv_path)
    df['time'] = pd.to_datetime(df[['year', 'month', 'day', 'hour']])
    df = df.rename(
        columns={
            'NO2_target_predicted': 'predicted_NO2',
            'O3_target_predicted': 'predicted_O3',
            'NO2_target': 'predicted_NO2',
            'O3_target': 'predicted_O3',
        }
    )
except Exception as exc:
    print('Error loading dataset:', exc)
    df = pd.DataFrame()


@router.get('/forecast/bounds')
async def get_forecast_bounds():
    try:
        if df.empty:
            return {'min_date': None, 'max_date': None}

        return {
            'min_date': df['time'].min().strftime('%Y-%m-%d'),
            'max_date': df['time'].max().strftime('%Y-%m-%d'),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get('/forecast')
async def get_forecast_data(
    start_date: str = Query(...),
    end_date: str = Query(...),
    sites: List[int] = Query(...),
    granularity: str = Query('1h'),
):
    try:
        start = datetime.strptime(start_date.strip(), '%Y-%m-%d')
        end = datetime.strptime(end_date.strip(), '%Y-%m-%d').replace(
            hour=23, minute=59, second=59
        )

        if df.empty:
            return []

        filtered = df[(df['time'] >= start) & (df['time'] <= end)].copy()
        if filtered.empty:
            return []

        aggregated = filtered.sort_values('time')
        result = []

        for _, row in aggregated.iterrows():
            result.append(
                {
                    'time': row['time'].isoformat(),
                    'predicted_NO2': float(row['predicted_NO2']) if not pd.isna(row['predicted_NO2']) else None,
                    'predicted_O3': float(row['predicted_O3']) if not pd.isna(row['predicted_O3']) else None,
                }
            )

        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get('/forecast/records')
async def get_forecast_records():
    try:
        if df.empty:
            return []

        ordered = df.sort_values('time')
        records = []

        for _, row in ordered.iterrows():
            records.append(
                {
                    'time': row['time'].isoformat(),
                    'year': int(row['year']),
                    'month': int(row['month']),
                    'day': int(row['day']),
                    'hour': int(row['hour']),
                    'O3_forecast': float(row['O3_forecast']) if not pd.isna(row['O3_forecast']) else None,
                    'NO2_forecast': float(row['NO2_forecast']) if not pd.isna(row['NO2_forecast']) else None,
                    'T_forecast': float(row['T_forecast']) if not pd.isna(row['T_forecast']) else None,
                    'q_forecast': float(row['q_forecast']) if not pd.isna(row['q_forecast']) else None,
                    'u_forecast': float(row['u_forecast']) if not pd.isna(row['u_forecast']) else None,
                    'v_forecast': float(row['v_forecast']) if not pd.isna(row['v_forecast']) else None,
                    'w_forecast': float(row['w_forecast']) if not pd.isna(row['w_forecast']) else None,
                    'predicted_O3': float(row['predicted_O3']) if not pd.isna(row['predicted_O3']) else None,
                    'predicted_NO2': float(row['predicted_NO2']) if not pd.isna(row['predicted_NO2']) else None,
                }
            )

        return records
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
