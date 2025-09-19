# app/routers/predict.py
# ---------------------------------------------------------------------
# 추론 라우터:
#  - GET /health: 헬스체크
#  - POST /predict: 단일 이미지 추론
#  - POST /predict/batch: 다중 이미지 배치 추론
#  * 모델/라벨/임계값/설정값은 app.state에서 가져와 재사용(메모리/지연 최적화)
# ---------------------------------------------------------------------
from __future__ import annotations

from typing import List
import numpy as np
from fastapi import APIRouter, UploadFile, File, Request, HTTPException

from app.utils.preprocess import load_and_preprocess
from app.utils.predict import softmax_np, apply_threshold_policy

router = APIRouter()

@router.get("/health")
def health():
    """간단한 헬스체크 엔드포인트."""
    return {"status": "ok"}

@router.post("/predict")
async def predict(request: Request, file: UploadFile = File(...)):
    allowed_mime = request.app.state.ALLOWED_MIME
    img_size     = request.app.state.IMG_SIZE
    # topk_k       = request.app.state.TOPK

    if file.content_type not in allowed_mime:
        raise HTTPException(status_code=415, detail=f"Unsupported media type: {file.content_type}")

    raw = await file.read()
    try:
        x = load_and_preprocess(raw, img_size)  # (1,H,W,3)
    except Exception as e:
        raise HTTPException(status_code=415, detail=f"Invalid image file: {e}")

    model        = request.app.state.MODEL
    class_names  = request.app.state.CLASS_NAMES
    class_thresh = request.app.state.CLASS_THRESH
    # model_ver    = request.app.state.MODEL_VERSION

    logits = model.predict(x, verbose=0)  # 기대: (1,C) 또는 (1,*,C)

    # (1,C)로 정리: 크기 1인 축만 제거. 공간축이 남으면 에러로 드러내기
    if logits.ndim == 3 and 1 in logits.shape[1:]:
        squeeze_axes = tuple(i for i, s in enumerate(logits.shape[1:], start=1) if s == 1)
        logits = np.squeeze(logits, axis=squeeze_axes)
    elif logits.ndim != 2:
        raise HTTPException(status_code=500, detail=f"Unexpected logits shape: {logits.shape}")

    logits = logits.astype(float).squeeze()       # (C,)
    probs  = softmax_np(logits[None, ...]).squeeze()  # (C,)

    # idx_top = np.argsort(-probs)[:topk_k]
    # topk = [{"label": class_names[i], "prob": float(probs[i])} for i in idx_top]

    pick = apply_threshold_policy(probs, class_names, class_thresh)

    return {
        "filename": file.filename,
        "label": pick["label"],
        "prob": float(pick["prob"]),
        # "topk": topk,
        # "model_version": model_ver,
    }

@router.post("/predict/batch")
async def predict_batch(request: Request, files: List[UploadFile] = File(...)):
    allowed_mime = request.app.state.ALLOWED_MIME
    img_size     = request.app.state.IMG_SIZE
    # topk_k       = request.app.state.TOPK

    if not files:
        raise HTTPException(status_code=422, detail="No files given")
    for f in files:
        if f.content_type not in allowed_mime:
            raise HTTPException(status_code=415, detail=f"Unsupported media type: {f.content_type}")

    xs, names = [], []
    for f in files:
        raw = await f.read()
        try:
            x = load_and_preprocess(raw, img_size)  # (1,H,W,3)
        except Exception as e:
            raise HTTPException(status_code=415, detail=f"Invalid image file: {f.filename}: {e}")
        xs.append(x)
        names.append(f.filename)
    X = np.concatenate(xs, axis=0)  # (B,H,W,3)

    model        = request.app.state.MODEL
    class_names  = request.app.state.CLASS_NAMES
    class_thresh = request.app.state.CLASS_THRESH
    # model_ver    = request.app.state.MODEL_VERSION

    logits = model.predict(X, verbose=0)  # 기대: (B,C) 또는 (B,*,C)
    if logits.ndim == 3 and 1 in logits.shape[1:]:
        squeeze_axes = tuple(i for i, s in enumerate(logits.shape[1:], start=1) if s == 1)
        logits = np.squeeze(logits, axis=squeeze_axes)
    elif logits.ndim != 2:
        raise HTTPException(status_code=500, detail=f"Unexpected logits shape: {logits.shape}")

    logits = logits.astype(float)        # (B,C)
    probs  = softmax_np(logits)          # (B,C)

    results = []
    for i in range(probs.shape[0]):
        p = probs[i]
        # idx_top = np.argsort(-p)[:topk_k]
        # topk = [{"label": class_names[j], "prob": float(p[j])} for j in idx_top]
        pick = apply_threshold_policy(p, class_names, class_thresh)
        results.append({
            "filename": names[i],
            "label": pick["label"],
            "prob": float(pick["prob"]),
            # "topk": topk,
            # "model_version": model_ver,
        })

    return {"results": results}
