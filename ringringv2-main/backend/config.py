"""
설정 및 상수 정의
Configuration and constants for the backend
"""

# AWS 리전
AWS_REGION = 'us-east-1'

# S3 버킷
S3_BUCKET = 'eng-learning-audio'

# DynamoDB 테이블
DYNAMODB_TABLE = 'eng-learning-conversations'

# TTL (데이터 보관 기간)
TTL_DAYS = 90

# Claude 모델 설정
CLAUDE_MODEL = 'anthropic.claude-3-haiku-20240307-v1:0'

# CORS 헤더
CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

# TTS 음성 설정
POLLY_VOICES = {
    'us': {'male': 'Matthew', 'female': 'Joanna'},
    'uk': {'male': 'Brian', 'female': 'Amy'},
    'au': {'male': 'Russell', 'female': 'Nicole'},
    'in': {'male': 'Aditi', 'female': 'Aditi'}
}

# 기본 음성 속도
DEFAULT_SPEECH_RATE = 'medium'

# Cache settings (process-local warm Lambda optimization)
TTS_CACHE_TTL_SECONDS = 60 * 60
HINT_CACHE_TTL_SECONDS = 5 * 60
SUMMARY_CACHE_TTL_SECONDS = 30 * 60
CACHE_MAX_ITEMS = 64

# Session summary generation
SUMMARY_MIN_TURNS = 4
