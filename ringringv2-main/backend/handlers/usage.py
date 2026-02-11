"""
Usage tracking handlers.
"""

from config import DAILY_ANALYZE_LIMIT, DAILY_CHAT_LIMIT, DAILY_TTS_LIMIT
from utils.aws_clients import get_dynamodb_table
from utils.response import error_response, success_response
from utils.time_utils import get_kst_date, get_now, get_ttl


def _default_limits():
    return {
        'dailyChatCount': DAILY_CHAT_LIMIT,
        'dailyTtsCount': DAILY_TTS_LIMIT,
        'dailyAnalyzeCount': DAILY_ANALYZE_LIMIT
    }


def handle_get_usage(body):
    """Return daily usage counters for user/device."""
    user_id = body.get('userId') or body.get('deviceId')
    if not user_id:
        return error_response('userId or deviceId is required')

    today = get_kst_date()

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'DEVICE#{user_id}', 'SK': f'USAGE#{today}'}
        )
        item = response.get('Item')
        limits = _default_limits()

        usage = {
            'chatCount': int((item or {}).get('chatCount', 0)),
            'ttsCount': int((item or {}).get('ttsCount', 0)),
            'analyzeCount': int((item or {}).get('analyzeCount', 0)),
            'date': today,
            'plan': (item or {}).get('plan', 'free'),
            'limits': limits,
            'resetTime': f'{today}T00:00:00+09:00'
        }

        return success_response(usage)
    except Exception as exc:
        print(f'Get usage error: {exc}')
        return error_response(str(exc), 500)


def handle_increment_usage(body):
    """Atomically increment usage counter by usageType."""
    user_id = body.get('userId') or body.get('deviceId')
    usage_type = body.get('usageType', 'chat')

    if not user_id:
        return error_response('userId or deviceId is required')

    if usage_type not in {'chat', 'tts', 'analyze'}:
        return error_response('usageType must be one of: chat, tts, analyze')

    today = get_kst_date()
    count_field = f'{usage_type}Count'

    try:
        table = get_dynamodb_table()
        response = table.update_item(
            Key={'PK': f'DEVICE#{user_id}', 'SK': f'USAGE#{today}'},
            UpdateExpression=(
                f'SET {count_field} = if_not_exists({count_field}, :zero) + :inc, '
                'updatedAt = :now, #ttl = :ttl'
            ),
            ExpressionAttributeNames={'#ttl': 'ttl'},
            ExpressionAttributeValues={
                ':zero': 0,
                ':inc': 1,
                ':now': get_now(),
                ':ttl': get_ttl()
            },
            ReturnValues='ALL_NEW'
        )

        item = response.get('Attributes', {})

        return success_response({
            'success': True,
            'chatCount': int(item.get('chatCount', 0)),
            'ttsCount': int(item.get('ttsCount', 0)),
            'analyzeCount': int(item.get('analyzeCount', 0)),
            'date': today
        })
    except Exception as exc:
        print(f'Increment usage error: {exc}')
        return error_response(str(exc), 500)
