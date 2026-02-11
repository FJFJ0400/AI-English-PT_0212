"""
Server-side daily usage guard for cost control.
"""

from botocore.exceptions import ClientError

from config import DAILY_ANALYZE_LIMIT, DAILY_CHAT_LIMIT, DAILY_TTS_LIMIT
from utils.aws_clients import get_dynamodb_table
from utils.response import error_response
from utils.time_utils import get_kst_date, get_now, get_ttl
from utils.validation import get_user_id


ACTION_USAGE_TYPE = {
    'chat': 'chat',
    'generate_hints': 'chat',
    'translate': 'chat',
    'tts': 'tts',
    'tts_custom_voice': 'tts',
    'analyze': 'analyze',
    'extract_user_info': 'analyze',
    'generate_session_summary': 'analyze'
}

USAGE_LIMITS = {
    'chat': DAILY_CHAT_LIMIT,
    'tts': DAILY_TTS_LIMIT,
    'analyze': DAILY_ANALYZE_LIMIT
}


def enforce_usage_quota(action, body):
    """
    Atomically reserve one usage unit for cost-sensitive actions.
    Returns an error response when quota is exceeded or on DB failures.
    """
    usage_type = ACTION_USAGE_TYPE.get(action)
    if not usage_type:
        return None

    user_id = get_user_id(body)
    if not user_id:
        # Anonymous users are handled by rate-limit only.
        return None

    limit = USAGE_LIMITS.get(usage_type)
    if limit is None:
        return None

    table = get_dynamodb_table()
    today = get_kst_date()
    count_field = f'{usage_type}Count'

    try:
        table.update_item(
            Key={'PK': f'DEVICE#{user_id}', 'SK': f'USAGE#{today}'},
            UpdateExpression=(
                f'SET {count_field} = if_not_exists({count_field}, :zero) + :inc, '
                'updatedAt = :now, #ttl = :ttl'
            ),
            ConditionExpression=(
                f'attribute_not_exists({count_field}) OR {count_field} < :limit'
            ),
            ExpressionAttributeNames={'#ttl': 'ttl'},
            ExpressionAttributeValues={
                ':zero': 0,
                ':inc': 1,
                ':limit': limit,
                ':now': get_now(),
                ':ttl': get_ttl()
            },
            ReturnValues='NONE'
        )
        return None

    except ClientError as exc:
        code = exc.response.get('Error', {}).get('Code')
        if code == 'ConditionalCheckFailedException':
            return error_response(
                f'Daily {usage_type} limit exceeded',
                429,
                extra={
                    'usageType': usage_type,
                    'dailyLimit': limit
                }
            )

        print(f'[UsageGuard] DynamoDB error: {exc}')
        return error_response('Usage guard failure', 500)

    except Exception as exc:
        print(f'[UsageGuard] Unexpected error: {exc}')
        return error_response('Usage guard failure', 500)
