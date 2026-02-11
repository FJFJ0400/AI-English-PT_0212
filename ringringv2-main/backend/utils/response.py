"""
API 응답 헬퍼 함수
API response helper functions
"""

import json
from config import CORS_HEADERS


def make_response(status_code, body):
    """표준 API 응답 생성"""
    return {
        'statusCode': status_code,
        'headers': CORS_HEADERS,
        'body': json.dumps(body) if body else ''
    }


def success_response(data):
    """성공 응답 (200)"""
    return make_response(200, data)


def error_response(message, status_code=400):
    """에러 응답"""
    return make_response(status_code, {'error': message})
