import time
import warnings
from typing import List, Dict
import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
from utils.config import (
    MODEL_PATH, DEVICE, TORCH_THREADS, LABEL_COLUMNS, 
    DEFAULT_BATCH_SIZE, MAX_SEQUENCE_LENGTH
)

warnings.filterwarnings("ignore")

class MLService:
    """머신러닝 모델 서비스"""
    
    def __init__(self):
        self.model = None
        self.tokenizer = None
        self.device = None
        self._is_loaded = False
    
    def load_model(self, model_path: str = MODEL_PATH):
        """모델 로딩 및 CPU 최적화"""
        print(f"모델 로딩 중: {model_path}")
        
        try:
            # 토크나이저 로딩
            self.tokenizer = AutoTokenizer.from_pretrained(model_path)
            
            # 모델 로딩
            self.model = AutoModelForSequenceClassification.from_pretrained(model_path)
            
            # CPU 최적화 설정
            self.device = torch.device(DEVICE)
            self.model = self.model.to(self.device)
            self.model.eval()
            
            # CPU 스레드 최적화
            torch.set_num_threads(TORCH_THREADS)
            
            self._is_loaded = True
            print(f"모델 로딩 완료 ({self.device})")
            print(f"라벨: {LABEL_COLUMNS}")
            
        except Exception as e:
            print(f"모델 로딩 실패: {e}")
            raise e
    
    def is_loaded(self) -> bool:
        """모델 로딩 상태 확인"""
        return self._is_loaded and self.model is not None and self.tokenizer is not None
    
    def predict_batch(self, texts: List[str], batch_size: int = DEFAULT_BATCH_SIZE, 
                        threshold: float = 0.5) -> List[Dict]:
        """효율적인 배치 예측"""
        
        if not self.is_loaded():
            raise RuntimeError("Model not loaded")
        
        if not texts:
            return []
        
        results = []
        
        for i in range(0, len(texts), batch_size):
            batch_texts = texts[i:i+batch_size]
            
            # 배치 토크나이징
            inputs = self.tokenizer(
                batch_texts,
                truncation=True,
                padding=True,
                max_length=MAX_SEQUENCE_LENGTH,
                return_tensors='pt'
            )
            
            inputs = {k: v.to(self.device) for k, v in inputs.items()}
            
            # 예측
            with torch.no_grad():
                outputs = self.model(**inputs)
                probs = torch.sigmoid(outputs.logits)
                predictions = (probs > threshold).cpu().numpy()
                probs_numpy = probs.cpu().numpy()
            
            # 배치 결과 처리
            for j, text in enumerate(batch_texts):
                pred_labels = [LABEL_COLUMNS[k] for k in range(len(LABEL_COLUMNS)) 
                                if predictions[j][k]]
                confidence = {LABEL_COLUMNS[k]: float(probs_numpy[j][k]) 
                                for k in range(len(LABEL_COLUMNS))}
                
                results.append({
                    'text': text,
                    'predicted_labels': pred_labels,
                    'confidence': confidence
                })
        
        return results
    
    def predict_single(self, text: str, threshold: float = 0.5) -> Dict:
        """단일 텍스트 예측"""
        results = self.predict_batch([text], batch_size=1, threshold=threshold)
        return results[0] if results else {}
    
    def get_device_info(self) -> Dict:
        """디바이스 정보 반환"""
        return {
            "device": str(self.device) if self.device else "not_loaded",
            "is_loaded": self.is_loaded(),
            "available_labels": LABEL_COLUMNS
        }

# 전역 서비스 인스턴스
ml_service = MLService()