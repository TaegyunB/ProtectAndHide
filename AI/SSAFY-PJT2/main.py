import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "chrome-extension://*",  # 모든 크롬 익스텐션 허용
        "http://localhost:3000", # 개발 서버
        "https://yourdomain.com" # 프로덕션 도메인
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)