from fastapi import FastAPI
from pydantic import BaseModel
from typing import List
import pandas as pd
from statsmodels.tsa.arima.model import ARIMA

app = FastAPI(title="Forecast Service", version="0.1.0")

class SeriesPoint(BaseModel):
    date: str
    amount: float

class SeriesPayload(BaseModel):
    series: List[SeriesPoint]
    steps: int = 30

@app.get("/healthz")
async def healthz():
    return {"ok": True, "status": "up"}

@app.post("/forecast/cashflow")
async def forecast(payload: SeriesPayload):
    if len(payload.series) < 8:
        return {"forecast": []}
    df = pd.DataFrame([{"ds": p.date, "y": p.amount} for p in payload.series])
    df["ds"] = pd.to_datetime(df["ds"])  # type: ignore
    df = df.set_index("ds").asfreq("D").fillna(0)
    model = ARIMA(df["y"], order=(2,1,2))
    res = model.fit()
    fc = res.forecast(steps=payload.steps)
    out = [{"date": str(idx.date()), "amount": float(val)} for idx, val in fc.items()]
    return {"forecast": out}
