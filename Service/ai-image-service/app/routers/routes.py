# app/routers/predict.py
# ---------------------------------------------------------------------
# 추론 라우터:
#  - GET /health: 헬스체크
#  - POST /predict: 단일 이미지 추론 (client_id 에코 지원)
#  - POST /predict/batch: 다중 이미지 추론 (ids 에코 지원; files와 동일 순서)
# ---------------------------------------------------------------------
from __future__ import annotations

from typing import List, Optional
import numpy as np
from fastapi import APIRouter, UploadFile, File, Form, Request, HTTPException

from app.utils.preprocess import load_and_preprocess
from app.utils.predict import softmax_np, apply_threshold_policy

router = APIRouter()

# 헬스 체크
@router.get("/health")
def health():
    return {"status": "ok"}

# 단일 이미지
@router.post("/predict")
async def predict(
    request: Request,
    file: UploadFile = File(...),
    client_id: Optional[str] = Form(None),  # ✅ 프론트가 보낸 ID(선택)
):
    allowed_mime = request.app.state.ALLOWED_MIME
    img_size     = request.app.state.IMG_SIZE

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

    logits = model.predict(x, verbose=0)  # (1,C) 또는 (1,*,C)

    # (1,C)로 정리
    if logits.ndim == 3 and 1 in logits.shape[1:]:
        squeeze_axes = tuple(i for i, s in enumerate(logits.shape[1:], start=1) if s == 1)
        logits = np.squeeze(logits, axis=squeeze_axes)
    elif logits.ndim != 2:
        raise HTTPException(status_code=500, detail=f"Unexpected logits shape: {logits.shape}")

    probs = softmax_np(logits.astype(float)).squeeze()  # (C,)

    pick = apply_threshold_policy(probs, class_names, class_thresh)

    # ✅ ID 에코 (없으면 filename으로 폴백)
    rid = client_id if client_id else file.filename

    return {
        "id": rid,
        "filename": file.filename,   # 참고용으로 계속 내려줌(옵션)
        "label": pick["label"],
        "prob": float(pick["prob"]),
    }

# 다중 이미지
@router.post("/predict/batch")
async def predict_batch(
    request: Request,
    files: List[UploadFile] = File(...),
    ids: Optional[List[str]] = Form(None),  # ✅ files와 같은 순서로 반복해서 보냄
):
    allowed_mime = request.app.state.ALLOWED_MIME
    img_size     = request.app.state.IMG_SIZE

    if not files:
        raise HTTPException(status_code=422, detail="No files given")

    # ✅ ids 유효성 확인(개수/정렬)
    if ids is not None and len(ids) != len(files):
        raise HTTPException(status_code=422, detail=f"'ids' count ({len(ids)}) must match 'files' count ({len(files)})")

    # MIME 체크
    for f in files:
        if f.content_type not in allowed_mime:
            raise HTTPException(status_code=415, detail=f"Unsupported media type: {f.content_type}")

    # 로드
    xs, meta = [], []
    for idx, f in enumerate(files):
        raw = await f.read()
        try:
            x = load_and_preprocess(raw, img_size)  # (1,H,W,3)
        except Exception as e:
            raise HTTPException(status_code=415, detail=f"Invalid image file: {f.filename}: {e}")
        xs.append(x)

        # ✅ 요청에서 받은 id를 저장(없으면 filename 폴백)
        rid = ids[idx] if ids is not None else f.filename
        meta.append({"id": rid, "filename": f.filename})

    X = np.concatenate(xs, axis=0)  # (B,H,W,3)

    model        = request.app.state.MODEL
    class_names  = request.app.state.CLASS_NAMES
    class_thresh = request.app.state.CLASS_THRESH

    logits = model.predict(X, verbose=0)  # (B,C) 또는 (B,*,C)
    if logits.ndim == 3 and 1 in logits.shape[1:]:
        squeeze_axes = tuple(i for i, s in enumerate(logits.shape[1:], start=1) if s == 1)
        logits = np.squeeze(logits, axis=squeeze_axes)
    elif logits.ndim != 2:
        raise HTTPException(status_code=500, detail=f"Unexpected logits shape: {logits.shape}")

    probs = softmax_np(logits.astype(float))  # (B,C)

    results = []
    for i in range(probs.shape[0]):
        pick = apply_threshold_policy(probs[i], class_names, class_thresh)
        results.append({
            "id": meta[i]["id"],            # ✅ 프론트가 준 ID 그대로 반환
            "filename": meta[i]["filename"],# 참고용
            "label": pick["label"],
            "prob": float(pick["prob"]),
        })

    return {"results": results}
