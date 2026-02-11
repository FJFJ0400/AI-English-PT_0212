"""
펫 캐릭터 핸들러
Pet character management handlers
"""

import base64
import time

from config import MAX_IMAGE_BYTES, S3_BUCKET
from utils.aws_clients import get_dynamodb_table, get_s3
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl
from utils.validation import estimate_base64_size


def handle_upload_pet_image(body):
    """펫 이미지를 S3에 업로드하고 URL 반환"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id or not body.get('image'):
        return error_response('userId/deviceId and image are required')

    image_base64 = body.get('image', '')
    if estimate_base64_size(image_base64) > MAX_IMAGE_BYTES:
        return error_response(f'image is too large (max {MAX_IMAGE_BYTES} bytes)')

    try:
        # Base64 이미지 디코딩
        if ',' in image_base64:
            image_base64 = image_base64.split(',')[1]

        image_data = base64.b64decode(image_base64)

        # S3에 업로드
        now = get_now()
        s3_key = f"pets/{device_id}/{int(time.time() * 1000)}.jpg"

        get_s3().put_object(
            Bucket=S3_BUCKET,
            Key=s3_key,
            Body=image_data,
            ContentType='image/jpeg'
        )

        image_url = f"https://{S3_BUCKET}.s3.amazonaws.com/{s3_key}"

        return success_response({
            'success': True,
            'imageUrl': image_url,
            's3Key': s3_key,
            'uploadedAt': now
        })
    except Exception as e:
        print(f"Upload pet image error: {str(e)}")
        return error_response(str(e), 500)


def handle_save_pet(body):
    """펫 정보를 DynamoDB에 저장"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    pet_name = body.get('petName', '나의 반려동물')
    image_url = body.get('imageUrl', '')

    try:
        now = get_now()

        get_dynamodb_table().put_item(Item={
            'PK': f'DEVICE#{device_id}',
            'SK': 'PET',
            'type': 'PET_CHARACTER',
            'deviceId': device_id,
            'petName': pet_name,
            'imageUrl': image_url,
            'updatedAt': now,
            'createdAt': now,
            'ttl': get_ttl()
        })

        return success_response({
            'success': True,
            'pet': {
                'name': pet_name,
                'imageUrl': image_url,
                'updatedAt': now
            }
        })
    except Exception as e:
        print(f"Save pet error: {str(e)}")
        return error_response(str(e), 500)


def handle_get_pet(body):
    """펫 정보를 DynamoDB에서 조회 (presigned URL 생성)"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'DEVICE#{device_id}', 'SK': 'PET'}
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
                'pet': {
                    'name': item.get('petName', '나의 반려동물'),
                    'imageUrl': image_url,
                    'updatedAt': item.get('updatedAt')
                }
            })
        return success_response({
            'success': True,
            'pet': None,
            'message': 'No pet found for this device'
        })
    except Exception as e:
        print(f"Get pet error: {str(e)}")
        return error_response(str(e), 500)


def handle_delete_pet(body):
    """펫 정보와 S3 이미지 삭제"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    try:
        table = get_dynamodb_table()
        s3 = get_s3()

        response = table.get_item(
            Key={'PK': f'DEVICE#{device_id}', 'SK': 'PET'}
        )
        item = response.get('Item')

        if item:
            # S3 이미지 삭제
            image_url = item.get('imageUrl', '')
            if image_url and S3_BUCKET in image_url:
                try:
                    s3_key = image_url.split(f'{S3_BUCKET}.s3.amazonaws.com/')[1]
                    s3.delete_object(Bucket=S3_BUCKET, Key=s3_key)
                except Exception as s3_error:
                    print(f"S3 delete warning: {str(s3_error)}")

            # DynamoDB에서 삭제
            table.delete_item(
                Key={'PK': f'DEVICE#{device_id}', 'SK': 'PET'}
            )

            return success_response({'success': True, 'deleted': True})

        return success_response({
            'success': True,
            'deleted': False,
            'message': 'No pet found'
        })
    except Exception as e:
        print(f"Delete pet error: {str(e)}")
        return error_response(str(e), 500)
