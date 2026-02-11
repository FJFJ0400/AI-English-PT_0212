"""
입력 검증 유틸리티
Input validation utility functions
"""

from .response import error_response


def validate_required(body, *fields):
    """
    필수 필드 검증
    누락된 필드가 있으면 에러 응답 반환, 없으면 None
    """
    missing = [f for f in fields if not body.get(f)]
    if missing:
        return error_response(
            f'{", ".join(missing)} {"is" if len(missing) == 1 else "are"} required'
        )
    return None


def get_user_id(body):
    """
    userId 또는 deviceId를 가져옴 (Cognito userId 우선)
    Returns userId from body, falling back to deviceId
    """
    return body.get('userId') or body.get('deviceId')


def validate_user_id(body):
    """
    userId/deviceId 검증
    없으면 에러 응답 반환
    """
    user_id = get_user_id(body)
    if not user_id:
        return None, error_response('userId or deviceId is required')
    return user_id, None
