from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional

app = FastAPI(title="ML Classifier Service", version="0.1.0")

class DocPayload(BaseModel):
    text: str

class TxnPayload(BaseModel):
    description: str
    amount: float

@app.get("/healthz")
async def healthz():
    return {"ok": True, "status": "up"}

@app.post("/classify/document")
async def classify_document(payload: DocPayload):
    t = payload.text.lower()
    if any(k in t for k in ["invoice", "bill to", "due date"]):
        return {"type": "invoice", "confidence": 0.8}
    if any(k in t for k in ["receipt", "total", "tax"]):
        return {"type": "receipt", "confidence": 0.75}
    if any(k in t for k in ["agreement", "contract", "party"]):
        return {"type": "contract", "confidence": 0.7}
    return {"type": "unknown", "confidence": 0.4}

@app.post("/classify/vendor")
async def vendor_tag(payload: DocPayload):
    t = payload.text.lower()
    vendors = ["amazon", "ikea", "uber", "lyft", "lidl", "walmart", "costco"]
    for v in vendors:
        if v in t:
            return {"vendor": v.capitalize(), "confidence": 0.85}
    return {"vendor": None, "confidence": 0.2}

@app.post("/predict/category")
async def predict_category(txn: TxnPayload):
    desc = txn.description.lower()
    if any(k in desc for k in ["uber", "lyft", "fuel", "gas"]):
        return {"category": "transportation", "confidence": 0.8}
    if any(k in desc for k in ["amazon", "office", "paper", "ink"]):
        return {"category": "office_supplies", "confidence": 0.75}
    if any(k in desc for k in ["restaurant", "dining", "coffee", "lidl", "grocer", "walmart"]):
        return {"category": "food_dining", "confidence": 0.7}
    return {"category": "other", "confidence": 0.4}
