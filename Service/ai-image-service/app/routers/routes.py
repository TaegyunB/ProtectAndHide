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
    client_id: Optional[str] = Form(None),  # 프론트가 보낸 ID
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

    # ID 에코 (없으면 filename으로 폴백)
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
    # 레거시 지원(옵션): files + ids 조합도 그대로 유지
    files: Optional[List[UploadFile]] = File(None),
    ids: Optional[List[str]] = Form(None),
):
    allowed_mime = request.app.state.ALLOWED_MIME
    img_size     = request.app.state.IMG_SIZE

    xs, id_list, filename_list = [], [], []

    # 1) ✅ 새 방식: "폼의 key가 곧 ID", value는 파일 (동적 key)
    form = await request.form()
    for key, val in form.multi_items():
        # 업로드 파일만 취급
        if hasattr(val, "filename") and hasattr(val, "content_type"):
            rid = str(key)  # key 자체를 ID로 사용
            f: UploadFile = val

            if f.content_type not in allowed_mime:
                raise HTTPException(status_code=415, detail=f"Unsupported media type: {f.content_type}")

            raw = await f.read()
            try:
                x = load_and_preprocess(raw, img_size)
            except Exception as e:
                raise HTTPException(status_code=415, detail=f"Invalid image file: {f.filename}: {e}")

            xs.append(x)
            id_list.append(rid)
            filename_list.append(f.filename)

    # 2) 레거시 백업 경로: files + ids (동적 key로 아무것도 못 받았을 때만)
    if not xs and files:
        if ids is not None and len(ids) != len(files):
            raise HTTPException(status_code=422, detail=f"'ids' count ({len(ids)}) must match 'files' count ({len(files)})")

        for i, f in enumerate(files):
            if f.content_type not in allowed_mime:
                raise HTTPException(status_code=415, detail=f"Unsupported media type: {f.content_type}")
            raw = await f.read()
            try:
                x = load_and_preprocess(raw, img_size)
            except Exception as e:
                raise HTTPException(status_code=415, detail=f"Invalid image file: {f.filename}: {e}")
            xs.append(x)
            rid = ids[i] if ids is not None else f.filename  # 폴백
            id_list.append(rid)
            filename_list.append(f.filename)

    if not xs:
        raise HTTPException(status_code=422, detail="No image files found in form-data.")

    # ID 중복 방지
    if len(set(id_list)) != len(id_list):
        raise HTTPException(status_code=422, detail="Duplicate IDs (form keys) are not allowed.")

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

    # 위험/안전 통계 집계
    risk_set = {c for c in class_names if c.lower() != "normal"}

    results = []
    by_id = {}
    processed_cnt = 0
    skipped_cnt = 0

    for i in range(probs.shape[0]):
        pick = apply_threshold_policy(probs[i], class_names, class_thresh)
        item = {
            "id": id_list[i],               # ← 프론트가 준 key 그대로
            "filename": filename_list[i],   # 참고용
            "label": pick["label"],
            "prob": float(pick["prob"]),
        }
        results.append(item)
        by_id[id_list[i]] = {
            "filename": filename_list[i],
            "label": item["label"],
            "prob": item["prob"],
        }
        if item["label"] in risk_set:
            processed_cnt += 1     # 가릴 이미지 개수
        else:
            skipped_cnt += 1       # 안 가리는 이미지 개수

    return {
        "results": results,        # [{ id, filename, label, prob }, ...]
        "imageCount": {                # 요약 카운트
            "processedImages": processed_cnt,
            "skippedImages": skipped_cnt
        }
    }