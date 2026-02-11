"""
시간 관련 유틸리티
Time-related utility functions
"""

from datetime import datetime, timedelta, timezone
from config import TTL_DAYS

# 한국 표준시 (KST)
KST = timezone(timedelta(hours=9))


def get_now():
    """현재 한국시간(KST)을 ISO 포맷으로 반환"""
    return datetime.now(KST).isoformat()


def get_ttl(days=None):
    """TTL 타임스탬프 계산 (기본 90일 후)"""
    if days is None:
        days = TTL_DAYS
    return int((datetime.utcnow() + timedelta(days=days)).timestamp())


def get_kst_date():
    """오늘 날짜 (KST) 반환 - YYYY-MM-DD 형식"""
    return datetime.now(KST).strftime('%Y-%m-%d')


def get_kst_datetime():
    """현재 시간 (KST) datetime 객체 반환"""
    return datetime.now(KST)
