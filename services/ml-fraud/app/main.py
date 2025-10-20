from fastapi import FastAPI
from pydantic import BaseModel
from typing import List
from sklearn.ensemble import IsolationForest
import numpy as np

app = FastAPI(title="Fraud Detection Service", version="0.1.0")

class Txn(BaseModel):
    amount: float

class TxnBatch(BaseModel):
    transactions: List[Txn]

@app.get("/healthz")
async def healthz():
    return {"ok": True, "status": "up"}

@app.post("/detect")
async def detect(payload: TxnBatch):
    amounts = np.array([[t.amount] for t in payload.transactions])
    if len(amounts) < 10:
        # Not enough data, no anomalies
        return {"anomalies": [], "threshold": None}
    model = IsolationForest(contamination=0.05, random_state=42)
    model.fit(amounts)
    preds = model.predict(amounts)
    scores = model.decision_function(amounts)
    anomalies = []
    for i, pred in enumerate(preds):
        if pred == -1:
            anomalies.append({"index": i, "amount": float(amounts[i][0]), "score": float(scores[i])})
    return {"anomalies": anomalies, "threshold": float(np.percentile(scores, 5))}
