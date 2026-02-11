"""
커스텀 튜터 핸들러
Custom tutor management handlers
"""

from config import S3_BUCKET
from utils.aws_clients import get_dynamodb_table, get_s3
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl


def handle_save_custom_tutor(body):
    """커스텀 튜터 정보를 DynamoDB에 저장"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    tutor_data = body.get('tutor', {})

    try:
        now = get_now()

        get_dynamodb_table().put_item(Item={
            'PK': f'DEVICE#{device_id}',
            'SK': 'CUSTOM_TUTOR',
            'type': 'CUSTOM_TUTOR',
            'deviceId': device_id,
            'tutorName': tutor_data.get('name', '나만의 튜터'),
            'imageUrl': tutor_data.get('image', ''),
            'conversationStyle': tutor_data.get('conversationStyle', 'teacher'),
            'accent': tutor_data.get('accent', 'us'),
            'gender': tutor_data.get('gender', 'female'),
            'tags': tutor_data.get('tags', []),
            'voiceId': tutor_data.get('voiceId'),
            'updatedAt': now,
            'createdAt': now,
            'ttl': get_ttl()
        })

        return success_response({
            'success': True,
            'tutor': {
                'name': tutor_data.get('name'),
                'imageUrl': tutor_data.get('image'),
                'updatedAt': now
            }
        })
    except Exception as e:
        print(f"Save custom tutor error: {str(e)}")
        return error_response(str(e), 500)


def handle_get_custom_tutor(body):
    """커스텀 튜터 정보를 DynamoDB에서 조회"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'DEVICE#{device_id}', 'SK': 'CUSTOM_TUTOR'}
        )
        item = response.get('Item')

        if item:
            image_url = item.get('imageUrl', '')

            # S3 URL에서 presigned URL 생성
            if image_url and S3_BUCKET in image_url:
                try:
                    s3_key = image_url.split(f'{S3_BUCKET}.s3.amazonaws.com/')[1]
                    image_url = get_s3().generate_presigned_url(
                        'get_object',
                        Params={'Bucket': S3_BUCKET, 'Key': s3_key},
                        ExpiresIn=3600
                    )
                except Exception as presign_error:
                    print(f"Presign URL error: {str(presign_error)}")

            return success_response({
                'success': True,
                'tutor': {
                    'id': 'custom-tutor',
                    'name': item.get('tutorName', '나만의 튜터'),
                    'image': image_url,
                    'conversationStyle': item.get('conversationStyle', 'teacher'),
                    'accent': item.get('accent', 'us'),
                    'gender': item.get('gender', 'female'),
                    'genderLabel': '여성' if item.get('gender', 'female') == 'female' else '남성',
                    'tags': item.get('tags', []),
                    'voiceId': item.get('voiceId'),
                    'hasCustomVoice': bool(item.get('voiceId')),
                    'isCustom': True,
                    'updatedAt': item.get('updatedAt')
                }
            })
        return success_response({
            'success': True,
            'tutor': None,
            'message': 'No custom tutor found'
        })
    except Exception as e:
        print(f"Get custom tutor error: {str(e)}")
        return error_response(str(e), 500)


def handle_delete_custom_tutor(body):
    """커스텀 튜터 정보 및 S3 이미지 삭제"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    try:
        table = get_dynamodb_table()
        s3 = get_s3()

        response = table.get_item(
            Key={'PK': f'DEVICE#{device_id}', 'SK': 'CUSTOM_TUTOR'}
        )
        item = response.get('Item')

        if item:
            # S3 이미지 삭제
            image_url = item.get('imageUrl', '')
            if image_url and S3_BUCKET in image_url:
                try:
                    s3_key = image_url.split(f'{S3_BUCKET}.s3.amazonaws.com/')[1]
                    if '?' in s3_key:
                        s3_key = s3_key.split('?')[0]
                    s3.delete_object(Bucket=S3_BUCKET, Key=s3_key)
                except Exception as s3_error:
                    print(f"S3 delete warning: {str(s3_error)}")

            # DynamoDB에서 삭제
            table.delete_item(
                Key={'PK': f'DEVICE#{device_id}', 'SK': 'CUSTOM_TUTOR'}
            )

            return success_response({'success': True, 'deleted': True})

        return success_response({
            'success': True,
            'deleted': False,
            'message': 'No custom tutor found'
        })
    except Exception as e:
        print(f"Delete custom tutor error: {str(e)}")
        return error_response(str(e), 500)
