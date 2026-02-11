"""
사용량 핸들러
Usage tracking handlers
"""

from utils.aws_clients import get_dynamodb_table
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl, get_kst_date


def handle_get_usage(body):
    """사용자 사용량 조회"""
    user_id = body.get('userId') or body.get('deviceId')
    if not user_id:
        return error_response('userId or deviceId is required')

    today = get_kst_date()

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'DEVICE#{user_id}', 'SK': f'USAGE#{today}'}
        )
        item = response.get('Item')

        # 기본 사용량 및 제한
        default_limits = {
            'dailyChatCount': 50,
            'dailyTtsCount': 100,
            'dailyAnalyzeCount': 10
        }

        if item:
            usage = {
                'chatCount': int(item.get('chatCount', 0)),
                'ttsCount': int(item.get('ttsCount', 0)),
                'analyzeCount': int(item.get('analyzeCount', 0)),
                'date': today,
                'plan': item.get('plan', 'free'),
                'limits': default_limits,
                'resetTime': f'{today}T00:00:00+09:00'
            }
        else:
            usage = {
                'chatCount': 0,
                'ttsCount': 0,
                'analyzeCount': 0,
                'date': today,
                'plan': 'free',
                'limits': default_limits,
                'resetTime': f'{today}T00:00:00+09:00'
            }

        return success_response(usage)
    except Exception as e:
        print(f"Get usage error: {str(e)}")
        return error_response(str(e), 500)


def handle_increment_usage(body):
    """사용량 증가"""
    user_id = body.get('userId') or body.get('deviceId')
    usage_type = body.get('usageType', 'chat')

    if not user_id:
        return error_response('userId or deviceId is required')

    today = get_kst_date()
    count_field = f'{usage_type}Count'

    try:
        table = get_dynamodb_table()

        # Atomic increment
        response = table.update_item(
            Key={'PK': f'DEVICE#{user_id}', 'SK': f'USAGE#{today}'},
            UpdateExpression=f'SET {count_field} = if_not_exists({count_field}, :zero) + :inc, updatedAt = :now, #ttl = :ttl',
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
    except Exception as e:
        print(f"Increment usage error: {str(e)}")
        return error_response(str(e), 500)
