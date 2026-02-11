"""
TTS/STT ?몃뱾??Text-to-Speech and Speech-to-Text handlers
"""

import json
import base64
import time
import hashlib
import hmac
import urllib.request
import uuid
from datetime import datetime
from urllib.parse import quote

import boto3
from config import MAX_AUDIO_BYTES, MAX_TEXT_CHARS, S3_BUCKET
from utils.aws_clients import (
    get_dynamodb_table, get_polly, get_transcribe, get_s3,
    get_elevenlabs_api_key
)
from utils.cache import make_cache_key, get_tts_cache
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl
from utils.validation import estimate_base64_size, validate_required


def _latency_ms(started_at):
    return int((time.perf_counter() - started_at) * 1000)


def handle_stt(body):
    """?뚯꽦?믫뀓?ㅽ듃 蹂??(AWS Transcribe)"""
    audio_base64 = body.get('audio', '')
    language = body.get('language', 'en-US')

    if not audio_base64:
        return error_response('No audio data provided')
    if estimate_base64_size(audio_base64) > MAX_AUDIO_BYTES:
        return error_response(f'audio is too large (max {MAX_AUDIO_BYTES} bytes)')

    try:
        audio_data = base64.b64decode(audio_base64)
        job_name = f"stt-{int(time.time() * 1000)}"
        s3_key = f"audio/{job_name}.webm"

        s3 = get_s3()
        transcribe = get_transcribe()

        s3.put_object(Bucket=S3_BUCKET, Key=s3_key, Body=audio_data, ContentType='audio/webm')

        transcribe.start_transcription_job(
            TranscriptionJobName=job_name,
            Media={'MediaFileUri': f's3://{S3_BUCKET}/{s3_key}'},
            MediaFormat='webm',
            LanguageCode=language,
            Settings={'ShowSpeakerLabels': False, 'ChannelIdentification': False}
        )

        for _ in range(30):
            status = transcribe.get_transcription_job(TranscriptionJobName=job_name)
            job_status = status['TranscriptionJob']['TranscriptionJobStatus']

            if job_status == 'COMPLETED':
                transcript_uri = status['TranscriptionJob']['Transcript']['TranscriptFileUri']
                with urllib.request.urlopen(transcript_uri) as response:
                    transcript_data = json.loads(response.read().decode())

                transcript_text = transcript_data['results']['transcripts'][0]['transcript']
                s3.delete_object(Bucket=S3_BUCKET, Key=s3_key)
                transcribe.delete_transcription_job(TranscriptionJobName=job_name)

                return success_response({'transcript': transcript_text, 'success': True})
            elif job_status == 'FAILED':
                raise Exception('Transcription failed')

            time.sleep(1)

        raise Exception('Transcription timeout')

    except Exception as e:
        print(f"STT error: {str(e)}")
        return error_response(str(e), 500)


def handle_tts(body):
    """Text-to-speech with ElevenLabs (Polly fallback) + warm-cache."""
    started_at = time.perf_counter()
    text = body.get('text', '').strip()
    settings = body.get('settings', {})
    accent = settings.get('accent', 'us')
    gender = settings.get('gender', 'female')
    conversation_style = settings.get('conversationStyle', 'teacher')

    if not text:
        return error_response('No text provided')
    if len(text) > MAX_TEXT_CHARS:
        return error_response(f'text is too long (max {MAX_TEXT_CHARS} chars)')

    voice_map = {
        ('us', 'female'): 'EXAVITQu4vr4xnSDxMaL',
        ('us', 'male'): 'pNInz6obpgDQGcFmaJgB',
        ('uk', 'female'): 'XB0fDUnXU5powFXDhCwa',
        ('uk', 'male'): 'TX3LPaxmHKxFdv7VOQHJ',
        ('au', 'female'): 'EXAVITQu4vr4xnSDxMaL',
        ('au', 'male'): 'pNInz6obpgDQGcFmaJgB',
        ('in', 'female'): 'EXAVITQu4vr4xnSDxMaL',
        ('in', 'male'): 'pNInz6obpgDQGcFmaJgB',
    }

    if conversation_style == 'lover':
        voice_id = '21m00Tcm4TlvDq8ikWAM' if gender == 'female' else 'ErXwobaYiN019PkySvjV'
    else:
        voice_id = voice_map.get((accent, gender), 'EXAVITQu4vr4xnSDxMaL')

    cache_key = make_cache_key('tts', {
        'text': text,
        'accent': accent,
        'gender': gender,
        'conversationStyle': conversation_style,
        'voiceId': voice_id
    })
    cached_payload = get_tts_cache().get(cache_key)
    if cached_payload:
        return success_response({
            **cached_payload,
            'cached': True,
            'latencyMs': _latency_ms(started_at)
        })

    try:
        api_key = get_elevenlabs_api_key()
        if not api_key:
            raise Exception('ElevenLabs API key not found')

        url = f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128'
        headers = {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': api_key
        }
        data = json.dumps({
            'text': text,
            'model_id': 'eleven_multilingual_v2'
        }).encode('utf-8')

        req = urllib.request.Request(url, data=data, headers=headers, method='POST')
        with urllib.request.urlopen(req, timeout=30) as response:
            audio_data = response.read()
            audio_base64 = base64.b64encode(audio_data).decode('utf-8')

        response_payload = {
            'audio': audio_base64,
            'contentType': 'audio/mpeg',
            'voice': voice_id,
            'engine': 'elevenlabs'
        }
        get_tts_cache().set(cache_key, response_payload)
        return success_response({
            **response_payload,
            'cached': False,
            'latencyMs': _latency_ms(started_at)
        })
    except Exception as e:
        print(f'ElevenLabs TTS error: {str(e)}, falling back to Polly')
        try:
            polly = get_polly()
            polly_voice_map = {
                ('us', 'female'): ('Joanna', 'neural'), ('us', 'male'): ('Matthew', 'neural'),
                ('uk', 'female'): ('Amy', 'neural'), ('uk', 'male'): ('Brian', 'neural'),
                ('au', 'female'): ('Nicole', 'standard'), ('au', 'male'): ('Russell', 'standard'),
                ('in', 'female'): ('Aditi', 'standard'), ('in', 'male'): ('Aditi', 'standard'),
            }
            polly_voice_id, engine = polly_voice_map.get((accent, gender), ('Joanna', 'neural'))
            response = polly.synthesize_speech(Text=text, OutputFormat='mp3', VoiceId=polly_voice_id, Engine=engine)
            audio_base64 = base64.b64encode(response['AudioStream'].read()).decode('utf-8')
            response_payload = {
                'audio': audio_base64,
                'contentType': 'audio/mpeg',
                'voice': polly_voice_id,
                'engine': 'polly-fallback'
            }
            get_tts_cache().set(cache_key, response_payload)
            return success_response({
                **response_payload,
                'cached': False,
                'latencyMs': _latency_ms(started_at)
            })
        except Exception as polly_error:
            print(f'Polly fallback error: {str(polly_error)}')
            return error_response(str(e), 500)


def handle_get_transcribe_url(body):
    """AWS Transcribe Streaming??Presigned WebSocket URL ?앹꽦"""
    language = body.get('language', 'en-US')
    sample_rate = body.get('sampleRate', 16000)

    try:
        session = boto3.Session()
        credentials = session.get_credentials()
        access_key = credentials.access_key
        secret_key = credentials.secret_key
        session_token = credentials.token

        region = 'us-east-1'
        service = 'transcribe'
        host = f'transcribestreaming.{region}.amazonaws.com'
        endpoint = f'{host}:8443'

        t = datetime.utcnow()
        amz_date = t.strftime('%Y%m%dT%H%M%SZ')
        date_stamp = t.strftime('%Y%m%d')

        credential_scope = f'{date_stamp}/{region}/{service}/aws4_request'
        algorithm = 'AWS4-HMAC-SHA256'

        all_params = {
            'X-Amz-Algorithm': algorithm,
            'X-Amz-Credential': f'{access_key}/{credential_scope}',
            'X-Amz-Date': amz_date,
            'X-Amz-Expires': '300',
            'X-Amz-SignedHeaders': 'host',
            'language-code': language,
            'media-encoding': 'pcm',
            'sample-rate': str(sample_rate),
        }

        if session_token:
            all_params['X-Amz-Security-Token'] = session_token

        canonical_querystring = '&'.join([
            f'{quote(k, safe="")}={quote(str(v), safe="")}'
            for k, v in sorted(all_params.items())
        ])

        canonical_headers = f'host:{endpoint}\n'
        signed_headers = 'host'
        payload_hash = hashlib.sha256(b'').hexdigest()

        canonical_request = '\n'.join([
            'GET',
            '/stream-transcription-websocket',
            canonical_querystring,
            canonical_headers,
            signed_headers,
            payload_hash
        ])

        string_to_sign = '\n'.join([
            algorithm,
            amz_date,
            credential_scope,
            hashlib.sha256(canonical_request.encode('utf-8')).hexdigest()
        ])

        def sign(key, msg):
            return hmac.new(key, msg.encode('utf-8'), hashlib.sha256).digest()

        k_date = sign(('AWS4' + secret_key).encode('utf-8'), date_stamp)
        k_region = sign(k_date, region)
        k_service = sign(k_region, service)
        k_signing = sign(k_service, 'aws4_request')

        signature = hmac.new(k_signing, string_to_sign.encode('utf-8'), hashlib.sha256).hexdigest()

        signed_url = (
            f'wss://{endpoint}/stream-transcription-websocket'
            f'?{canonical_querystring}'
            f'&X-Amz-Signature={signature}'
        )

        return success_response({
            'url': signed_url,
            'region': region,
            'language': language,
            'sampleRate': sample_rate,
            'expiresIn': 300
        })

    except Exception as e:
        print(f"Get transcribe URL error: {str(e)}")
        return error_response(str(e), 500)


def handle_clone_voice(body):
    """Upload user voice sample to ElevenLabs and create a cloned voice."""
    validation_error = validate_required(body, 'userId', 'audio', 'voiceName')
    if validation_error:
        return validation_error

    user_id = body.get('userId')
    audio_base64 = body.get('audio', '')
    voice_name = body.get('voiceName', 'Custom Voice')
    if not isinstance(voice_name, str) or len(voice_name.strip()) == 0:
        return error_response('voiceName must be a non-empty string')
    if len(voice_name) > 64:
        return error_response('voiceName is too long (max 64 chars)')

    estimated_size = estimate_base64_size(audio_base64)
    if estimated_size > MAX_AUDIO_BYTES:
        return error_response(f'audio is too large (max {MAX_AUDIO_BYTES} bytes)')

    try:
        api_key = get_elevenlabs_api_key()
        if not api_key:
            raise Exception("ElevenLabs API key not found")

        if ',' in audio_base64:
            audio_base64 = audio_base64.split(',')[1]

        audio_data = base64.b64decode(audio_base64)

        print(f"[CloneVoice] Audio size: {len(audio_data)} bytes, user: {user_id[:8]}")

        now = get_now()
        s3_key = f"voice-samples/{user_id}/{int(time.time() * 1000)}.webm"

        get_s3().put_object(
            Bucket=S3_BUCKET,
            Key=s3_key,
            Body=audio_data,
            ContentType='audio/webm'
        )

        boundary = f'----WebKitFormBoundary{uuid.uuid4().hex[:16]}'
        unique_voice_name = f'{voice_name}_{user_id[:8]}_{int(time.time())}'

        body_parts = []
        body_parts.append(f'--{boundary}')
        body_parts.append('Content-Disposition: form-data; name="name"')
        body_parts.append('')
        body_parts.append(unique_voice_name)
        body_parts.append(f'--{boundary}')
        body_parts.append('Content-Disposition: form-data; name="files"; filename="voice_sample.mp3"')
        body_parts.append('Content-Type: audio/mpeg')
        body_parts.append('')

        text_part = '\r\n'.join(body_parts) + '\r\n'
        end_part = f'\r\n--{boundary}--\r\n'
        full_body = text_part.encode('utf-8') + audio_data + end_part.encode('utf-8')

        url = "https://api.elevenlabs.io/v1/voices/add"
        headers = {
            "Accept": "application/json",
            "xi-api-key": api_key,
            "Content-Type": f"multipart/form-data; boundary={boundary}"
        }

        req = urllib.request.Request(url, data=full_body, headers=headers, method='POST')

        with urllib.request.urlopen(req, timeout=60) as response:
            result = json.loads(response.read().decode('utf-8'))
            voice_id = result.get('voice_id')

        print(f"[CloneVoice] Success! Voice ID: {voice_id}")

        if not voice_id:
            raise Exception("Failed to create voice clone")

        get_dynamodb_table().put_item(Item={
            'PK': f'USER#{user_id}',
            'SK': 'CUSTOM_VOICE',
            'type': 'CUSTOM_VOICE',
            'userId': user_id,
            'voiceId': voice_id,
            'voiceName': voice_name,
            's3Key': s3_key,
            'createdAt': now,
            'updatedAt': now,
            'ttl': get_ttl()
        })

        return success_response({
            'success': True,
            'voiceId': voice_id,
            'voiceName': voice_name,
            'createdAt': now
        })

    except urllib.request.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ''
        print(f"Clone voice HTTP error: {e.code} - {error_body}")
        return error_response(f"ElevenLabs API error: {error_body}", 500)
    except Exception as e:
        print(f"Clone voice error: {str(e)}")
        return error_response(str(e), 500)


def handle_tts_custom_voice(body):
    """Generate custom voice TTS (ElevenLabs) with warm-cache."""
    started_at = time.perf_counter()
    text = body.get('text', '').strip()
    voice_id = body.get('voiceId', '')

    if not text:
        return error_response('No text provided')
    if len(text) > MAX_TEXT_CHARS:
        return error_response(f'text is too long (max {MAX_TEXT_CHARS} chars)')
    if not voice_id:
        return error_response('No voice ID provided')

    cache_key = make_cache_key('tts_custom_voice', {
        'text': text,
        'voiceId': voice_id
    })
    cached_payload = get_tts_cache().get(cache_key)
    if cached_payload:
        return success_response({
            **cached_payload,
            'cached': True,
            'latencyMs': _latency_ms(started_at)
        })

    try:
        api_key = get_elevenlabs_api_key()
        if not api_key:
            raise Exception('ElevenLabs API key not found')

        url = f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128'
        headers = {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': api_key
        }
        data = json.dumps({
            'text': text,
            'model_id': 'eleven_multilingual_v2',
            'voice_settings': {
                'stability': 0.5,
                'similarity_boost': 0.8,
                'style': 0.5,
                'use_speaker_boost': True
            }
        }).encode('utf-8')

        req = urllib.request.Request(url, data=data, headers=headers, method='POST')

        with urllib.request.urlopen(req, timeout=30) as response:
            audio_data = response.read()
            audio_base64 = base64.b64encode(audio_data).decode('utf-8')

        response_payload = {
            'audio': audio_base64,
            'contentType': 'audio/mpeg',
            'voiceId': voice_id,
            'engine': 'elevenlabs-custom'
        }
        get_tts_cache().set(cache_key, response_payload)
        return success_response({
            **response_payload,
            'cached': False,
            'latencyMs': _latency_ms(started_at)
        })

    except Exception as e:
        print(f'Custom voice TTS error: {str(e)}')
        return error_response(str(e), 500)
