# Delhi Breathe — Air Quality Forecasting Platform

> Full-stack air quality monitoring and forecasting platform for Delhi, built for **Smart India Hackathon (SIH) 2025**. Predicts NO2 and O3 concentrations using an ensemble of XGBoost + LightGBM models trained on CPCB ground monitoring data and CAMS atmospheric forecasts.

---

## End-to-End Architecture

```mermaid
flowchart TD
    A["🛰️ CAMS API\n(Copernicus Weather Data)"] -->|Download| B["📦 Raw NetCDF Files\n(Temperature, Humidity, Wind,\nO3, NO2 forecasts)"]
    
    C["📊 Training Data\n(site_1_train_data.csv)\nJul 2019 → Jun 2024"] -->|Train| D["🤖 ML Models\nXGBoost + LightGBM\n(O3 & NO2 each)"]
    
    B -->|"Unit Conversion\nK→°C, kg/kg→µg/m³"| E["🔧 Processed CAMS\nDataFrame"]
    
    D -->|Ensemble Average| F["🔄 Iterative Prediction\n(Autoregressive Loop)"]
    E -->|Weather Features| F
    
    F -->|Output| G["📄 future_predictions_2026.csv\nJul 2024 → Apr 2026\n~1,340 rows"]
    
    G -->|Served by| H["⚡ FastAPI Backend\n(localhost:8000)"]
    
    H -->|REST API| I["💻 React Dashboard\n(localhost:5173)"]
```

---

## Pipeline Stages (Step by Step)

### Stage 1: Training Data (Already Done ✅)

```
backend/Data_SIH_2025/site_1_train_data.csv
```

| Property | Value |
|---|---|
| **Source** | CPCB ground monitoring stations + CAMS weather reanalysis |
| **Period** | Jul 2019 → Jun 2024 (~5 years) |
| **Rows** | ~25,000 hourly observations |
| **Features** | O3_forecast, NO2_forecast, T, humidity, wind (16 cols) |
| **Targets** | O3_target, NO2_target (actual ground measurements) |
| **Stations** | 7 CPCB sites across Delhi |

---

### Stage 2: Model Training (Colab — `corrected_pipeline.py` Cells 1–9)

```mermaid
flowchart LR
    A["Raw Data\n25K rows"] -->|"Clean + Outliers"| B["Feature Engineering\n~155 features"]
    B -->|"75/25 Split"| C["Train Set"]
    B -->|"75/25 Split"| D["Test Set"]
    C --> E["XGBoost O3\nR²=0.93"]
    C --> F["XGBoost NO2\nR²=0.87"]
    C --> G["LightGBM O3\nR²=0.94"]
    C --> H["LightGBM NO2\nR²=0.88"]
    E & G -->|Average| I["Ensemble O3"]
    F & H -->|Average| J["Ensemble NO2"]
```

**155 engineered features:**

- ⏰ **Cyclic time** — hour_sin/cos, month_sin/cos, day_of_year
- 🌡️ **Derived met** — wind_speed, O3/NO2 ratio, T×humidity interaction
- 📈 **Forecast lags** — lag 1,2,3,6,12 for all 7 weather variables
- 📊 **Forecast rolling stats** — mean, std, min, max over 3,6,12 windows
- 🎯 **Target lags** — lag 1,2,3,6,12,24 for O3 & NO2 (key accuracy boosters)
- 🎯 **Target rolling means** — 3,6,12,24 windows

**Model Performance:**

| Model | Target | R² | RMSE | MAE |
|---|---|---|---|---|
| XGBoost | O3 | **0.93** | 5.74 | 2.90 |
| XGBoost | NO2 | **0.87** | 8.44 | 4.98 |
| LightGBM | O3 | **0.94** | 5.62 | 2.75 |
| LightGBM | NO2 | **0.88** | 8.35 | 4.91 |
| **Ensemble** | **O3** | **0.93** | **5.64** | **2.80** |
| **Ensemble** | **NO2** | **0.87** | **8.37** | **4.92** |

---

### Stage 3: CAMS Weather Download (Colab — Cell 11)

```
CAMS API → 22 monthly batches → NetCDF files
```

| Period | Purpose | Batches |
|---|---|---|
| Jul 2024 → Dec 2025 | Fill historical gap | 18 |
| Jan 2026 → Apr 2026 | Future forecast | 4 |

**Variables downloaded:** O3, NO2, Temperature, Specific Humidity, U-wind, V-wind, Vertical Velocity (850 hPa, Delhi region)

**Unit conversions applied (Cell 12):**
- Temperature: Kelvin → °C
- Humidity: kg/kg → g/kg
- O3 & NO2: mass mixing ratio (kg/kg) → µg/m³

---

### Stage 4: Iterative Autoregressive Prediction (Colab — Cell 13)

This is the **key innovation** — the model's own predictions feed back as lag inputs:

```mermaid
flowchart LR
    S["Seed: Last 24\ntraining values"] -->|predict| L1["t=1"]
    L1 -->|"prediction feeds\nback as lag"| L2["t=2"]
    L2 -->|"prediction feeds\nback as lag"| L3["t=3"]
    L3 -->|"..."| LN["t=1340"]
```

```
For each timestep (t):
  1. Take CAMS weather features at time t
  2. Fill target lag features from PREVIOUS predictions
  3. Run through ensemble (XGBoost + LightGBM) / 2
  4. Store prediction → feeds back as lag for t+1
```

> **Why this matters:** The model was trained WITH target lag features (giving R²=0.93). Without feeding predictions back as lags, the model would have no signal and accuracy would drop to ~0.5.

---

### Stage 5: Output CSV (Cell 14)

```
future_predictions_2026.csv → copy to backend/
```

| Column | Description |
|---|---|
| year, month, day, hour | Timestamp |
| O3_forecast, NO2_forecast | CAMS weather input |
| T_forecast, q_forecast | Temperature (°C), Humidity (g/kg) |
| u/v/w_forecast | Wind components (m/s) |
| **O3_target_predicted** | **ML prediction for O3 (µg/m³)** |
| **NO2_target_predicted** | **ML prediction for NO2 (µg/m³)** |

---

### Stage 6: FastAPI Backend

```mermaid
flowchart TD
    CSV["future_predictions_2026.csv"] -->|"Loaded at startup"| DF["Pandas DataFrame"]
    DF --> R1["GET /api/v1/forecast/bounds\n→ min_date, max_date"]
    DF --> R2["GET /api/v1/forecast\n→ filtered by date range"]
    DF --> R3["GET /api/v1/forecast/records\n→ all records"]
    UP["POST /api/v1/features/upload"] --> AN["Feature Analysis"]
```

| File | Purpose |
|---|---|
| `main.py` | FastAPI app, CORS config, router mounting |
| `routers/forecast.py` | Loads CSV, serves forecast endpoints |
| `routers/features.py` | Dataset upload & feature analysis |

---

### Stage 7: React Dashboard

```mermaid
flowchart TD
    A["App.tsx\n(Tab Navigation)"] --> D["Dashboard.tsx\n(Main View)"]
    A --> M["Models Tab"]
    A --> F["Features Tab"]
    A --> AI["AI Analysis Tab"]
    
    D -->|"fetchForecastBounds()"| B1["Set date range\nmin/max constraints"]
    D -->|"fetchForecastData()"| B2["Load predictions\nfor selected dates"]
    
    B2 --> C1["📊 Stat Cards\nNO2 avg, O3 avg, AQI, Points"]
    B2 --> C2["📈 NO2 Trend Chart"]
    B2 --> C3["📈 O3 Trend Chart"]
    B2 --> C4["📈 Combined AQI Chart"]
    B2 --> C5["🗺️ Station Map\n(7 Delhi stations)"]
    B2 --> C6["📋 Station Status Cards"]
    B2 --> C7["🔮 Forecast Outlook\n(next prediction)"]
```

**Key features:**

- **📊 Operations Overview** — Live clock, date range controls with data bounds enforcement
- **📈 Stat Cards** — NO2 average, O3 average, CPCB AQI estimate, data point count
- **🔮 Forecast Outlook** — Next prediction with trend indicators (Rising/Falling) and health advisory
- **🗺️ Interactive Station Map** — 7 Delhi stations with animated markers, hover details
- **📋 Station Status** — Per-station AQI scaled using real historical pollution ratios
- **📈 Trend Charts** — NO2, O3, and combined dual-axis AQI time series (Recharts)
- **🧠 AI Analysis** — Gemini-powered insights and conversational interface

**Station scaling logic:**
> Backend sends ONE global prediction → Frontend multiplies by each station's real historical `no2Avg/o3Avg` ratio from constants → Each station shows location-specific values

**AQI Calculation:**
> Official CPCB breakpoint formula: `AQI = max(NO2_subindex, O3_subindex)` with linear interpolation between breakpoints

---

## Project Structure

```
delhi_breathe_updated/
│
├── corrected_pipeline.py              # ML pipeline (run on Google Colab)
├── README.md                          # Project documentation
│
├── backend/                           # ⚡ FastAPI Backend
│   ├── main.py                        #    App entry, CORS, routers
│   ├── requirements.txt               #    Python dependencies
│   ├── future_predictions_2026.csv    #    Active prediction dataset
│   ├── routers/
│   │   ├── forecast.py                #    /forecast endpoints
│   │   └── features.py                #    /features endpoints
│   └── Data_SIH_2025/                 #    Training datasets (7 sites)
│       ├── site_1_train_data.csv      #    Ashok Vihar
│       ├── site_2_train_data.csv      #    Dwarka Sector 8
│       ├── site_3_train_data.csv      #    JLN Stadium
│       ├── site_4_train_data.csv      #    Narela
│       ├── site_5_train_data.csv      #    Okhla Phase 2
│       ├── site_6_train_data.csv      #    Rohini
│       ├── site_7_train_data.csv      #    Sonia Vihar
│       └── lat_lon_sites.txt          #    Station coordinates
│
├── delhi_breathe-main/                # 💻 React/TypeScript Frontend
│   ├── index.html                     #    Entry HTML
│   ├── App.tsx                        #    Root component, navigation
│   ├── constants.ts                   #    Station configs, AQI breakpoints
│   ├── types.ts                       #    TypeScript interfaces
│   ├── components/
│   │   └── Dashboard.tsx              #    Main dashboard view
│   ├── services/
│   │   └── api.ts                     #    Backend API client
│   └── utils/                         #    Utility functions
│
└── predictions/                       # 📁 Historical prediction archives
    ├── air_quality_predictions_final_v1/
    │   ├── train_pred.csv             #    171K rows, all 7 sites
    │   └── unseen_filled/             #    Filled unseen predictions
    └── unseen_output_blh/             #    BLH-based outputs
```

---

## Monitoring Stations

| ID | Station | Coordinates | NO2 Avg (µg/m³) | O3 Avg (µg/m³) |
|---|---|---|---|---|
| 1 | Ashok Vihar | 28.695°N, 77.182°E | 35.8 | 26.7 |
| 2 | Dwarka Sector 8 | 28.572°N, 77.071°E | 33.4 | 26.1 |
| 3 | JLN Stadium | 28.583°N, 77.234°E | 53.0 | 34.0 |
| 4 | Narela | 28.823°N, 77.102°E | 32.3 | 41.6 |
| 5 | Okhla Phase 2 | 28.531°N, 77.271°E | 53.5 | 30.1 |
| 6 | Rohini | 28.730°N, 77.096°E | 24.2 | 21.0 |
| 7 | Sonia Vihar | 28.711°N, 77.250°E | 32.8 | 35.9 |

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **ML Pipeline** | Python, XGBoost, LightGBM, scikit-learn, Pandas, NumPy, Matplotlib |
| **Data Source** | CAMS API (Copernicus), CPCB Ground Monitoring, cdsapi, netCDF4 |
| **Backend** | FastAPI, Uvicorn, Pandas, Python 3.8+ |
| **Frontend** | React 19, TypeScript, Vite |
| **Charts** | Recharts (LineChart, ComposedChart, Area) |
| **Styling** | Tailwind CSS |
| **Icons** | Lucide React |
| **AI** | Google Gemini API |

---

## AQI Scale (CPCB Standard)

| Category | AQI Range | Color | Health Guidance |
|---|---|---|---|
| Good | 0–50 | 🟢 Green | Clean air, outdoor activity safe |
| Satisfactory | 51–100 | 🟡 Lime | Minor discomfort for sensitive groups |
| Moderate | 101–200 | 🟠 Yellow | Limit intense outdoor exertion |
| Poor | 201–300 | 🔴 Orange | Respiratory discomfort likely |
| Very Poor | 301–400 | 🔴 Red | Avoid prolonged outdoor exposure |
| Severe | 401–500 | ⚫ Maroon | Health alert. Stay indoors |

---

## Quick Start

### 1. Generate Predictions (One-time, Google Colab)

```bash
# Upload to Colab:
#   corrected_pipeline.py
#   backend/Data_SIH_2025/site_1_train_data.csv
#
# Run all cells (each ╔═══ section = one Colab cell)
# Download: future_predictions_2026.csv
# Copy to: backend/future_predictions_2026.csv
```

### 2. Start Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
# → http://localhost:8000
# → http://localhost:8000/docs (Swagger UI)
```

### 3. Start Frontend

```bash
cd delhi_breathe-main
npm install
npm run dev
# → http://localhost:5173
```

---

## Data Flow Summary

```mermaid
flowchart LR
    A["🛰️ CAMS\nWeather API"] --> B["🤖 ML Pipeline\n(Colab)"]
    B --> C["📄 CSV\nPredictions"]
    C --> D["⚡ FastAPI\nBackend"]
    D --> E["💻 React\nDashboard"]
```

```
CAMS Weather API (real atmospheric data)
        ↓
  corrected_pipeline.py (XGBoost + LightGBM ensemble on Colab)
        ↓
  future_predictions_2026.csv (Jul 2024 → Apr 2026, ~1,340 rows)
        ↓
  FastAPI backend (serves via REST API on localhost:8000)
        ↓
  React Dashboard (interactive visualization on localhost:5173)
```

---

## License

Developed for **Smart India Hackathon (SIH) 2025**. All rights reserved.
