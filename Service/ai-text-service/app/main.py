# File: Service/ai-text-service/app/main.py

"""
FastAPI 기반 다중 라벨 텍스트 필터링 서버
"""

import time
from typing import List, Dict
from fastapi import FastAPI, HTTPException
from services.ml_service import ml_service
from models.schemas import (
    PageRequest, FilterResult, FilteredText, FilteredElement,
    PredictionResponse, BatchPredictionResponse
)
from utils.config import LABEL_DESCRIPTIONS
from contextlib import asynccontextmanager

# FastAPI 앱 초기화
app = FastAPI(
    title="Text Filter API",
    description="다중 라벨 텍스트 분류 기반 필터링 시스템",
    version="1.0.0"
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    """애플리케이션 생명주기 관리"""
    # 시작 시 실행
    ml_service.load_model()
    yield
    # 종료 시 실행 (필요한 경우)
    # cleanup 코드

@app.get("/")
async def root():
    """헬스 체크"""
    device_info = ml_service.get_device_info()
    return {
        "status": "healthy",
        "model_loaded": device_info["is_loaded"],
        **device_info
    }

@app.get("/health")
async def health_check():
    """상세 헬스 체크"""
    if not ml_service.is_loaded():
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    device_info = ml_service.get_device_info()
    return {
        "status": "healthy",
        "model_status": "loaded",
        **device_info
    }

@app.post("/predict", response_model=PredictionResponse)
async def predict_single(text: str, threshold: float = 0.5):
    """단일 텍스트 예측"""
    if not ml_service.is_loaded():
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    start_time = time.time()
    result = ml_service.predict_single(text, threshold)
    processing_time = time.time() - start_time
    
    return PredictionResponse(
        text=text,
        predicted_labels=result["predicted_labels"],
        confidence=result["confidence"],
        processing_time=processing_time
    )

@app.post("/filter_page", response_model=FilterResult)
async def filter_page(request: PageRequest, threshold: float = 0.5):
    """페이지 텍스트 필터링"""
    if not ml_service.is_loaded():
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    start_time = time.time()
    
    try:
        # 필터링할 카테고리 추출
        filter_categories = [cat for cat, enabled in request.textFilterCategory.items() if enabled]
        
        if not filter_categories:
            return FilterResult(
                pageUrl=request.pageUrl,
                filteredElements=[],
                processingTime=time.time() - start_time,
                totalTexts=0
            )
        
        # 모든 텍스트 수집
        all_texts = []
        text_refs = []
        
        for element in request.textElements:
            for text_obj in element.texts:
                all_texts.append(text_obj.text)
                text_refs.append(text_obj)
        
        if not all_texts:
            return FilterResult(
                pageUrl=request.pageUrl,
                filteredElements=[],
                processingTime=time.time() - start_time,
                totalTexts=0
            )
        
        # 배치 예측
        predictions = ml_service.predict_batch(all_texts, threshold=threshold)
        
        # 결과를 원본 객체에 저장
        for i, prediction in enumerate(predictions):
            text_refs[i].labels = prediction['predicted_labels']
        
        # 필터링된 결과 생성
        filtered_elements = []
        for element in request.textElements:
            filtered_texts = []
            
            for text_obj in element.texts:
                if text_obj.labels and any(label in filter_categories for label in text_obj.labels):
                    # 해당 텍스트의 예측 결과 찾기
                    prediction_idx = text_refs.index(text_obj)
                    confidence = predictions[prediction_idx]['confidence']
                    
                    filtered_texts.append(FilteredText(
                        text=text_obj.text,
                        sIdx=text_obj.sIdx,
                        eIdx=text_obj.eIdx,
                        detectedLabels=text_obj.labels,
                        confidence=confidence
                    ))
            
            if filtered_texts:
                filtered_elements.append(FilteredElement(
                    elementId=element.elementId,
                    filteredTexts=filtered_texts
                ))
        
        processing_time = time.time() - start_time
        
        return FilterResult(
            pageUrl=request.pageUrl,
            filteredElements=filtered_elements,
            processingTime=processing_time,
            totalTexts=len(all_texts)
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Processing error: {str(e)}")

@app.post("/batch_predict", response_model=BatchPredictionResponse)
async def batch_predict(texts: List[str], threshold: float = 0.5):
    """배치 텍스트 예측"""
    if not ml_service.is_loaded():
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    start_time = time.time()
    results = ml_service.predict_batch(texts, threshold=threshold)
    processing_time = time.time() - start_time
    
    return BatchPredictionResponse(
        results=results,
        processing_time=processing_time,
        total_texts=len(texts),
        avg_time_per_text=processing_time / len(texts) if texts else 0
    )

@app.get("/labels")
async def get_labels():
    """사용 가능한 라벨 목록"""
    return {
        "labels": ml_service.get_device_info()["available_labels"],
        "descriptions": LABEL_DESCRIPTIONS
    }