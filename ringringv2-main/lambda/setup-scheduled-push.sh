#!/bin/bash
# ============================================
# 예약 전화 푸시 알림 Lambda 배포 스크립트
# ============================================
#
# 이 스크립트는 다음을 설정합니다:
# 1. DynamoDB 테이블 생성 (GSI 포함)
# 2. Lambda 함수 생성/업데이트
# 3. EventBridge 규칙 생성 (1분마다 실행)
#
# 사전 요구사항:
# - AWS CLI 설치 및 구성
# - Node.js 18+ 설치
# - firebase-admin 패키지 설치

set -e

# ============================================
# 설정
# ============================================

REGION="us-east-1"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
LAMBDA_FUNCTION_NAME="ai-english-scheduled-call-push"
LAMBDA_ROLE_NAME="ai-english-scheduled-call-push-role"
SCHEDULES_TABLE="ai-english-call-schedules"
FCM_TOKENS_TABLE="ai-english-fcm-tokens"
EVENTBRIDGE_RULE_NAME="ai-english-call-push-every-minute"

# Firebase 설정 (환경변수로 제공)
FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-ai-english-call}"
FIREBASE_CLIENT_EMAIL="${FIREBASE_CLIENT_EMAIL:-}"
FIREBASE_PRIVATE_KEY="${FIREBASE_PRIVATE_KEY:-}"

echo "============================================"
echo "예약 전화 푸시 알림 Lambda 배포"
echo "============================================"
echo "Region: $REGION"
echo "Account: $ACCOUNT_ID"
echo ""

# ============================================
# 1. DynamoDB 테이블 생성
# ============================================

echo "1. DynamoDB 테이블 생성..."

# SchedulesTable 생성 (userId: PK, scheduledAt: SK)
echo "   - ${SCHEDULES_TABLE} 테이블 생성 중..."
aws dynamodb create-table \
  --table-name "$SCHEDULES_TABLE" \
  --attribute-definitions \
    AttributeName=userId,AttributeType=S \
    AttributeName=scheduledAt,AttributeType=S \
    AttributeName=status,AttributeType=S \
  --key-schema \
    AttributeName=userId,KeyType=HASH \
    AttributeName=scheduledAt,KeyType=RANGE \
  --global-secondary-indexes \
    "[{\"IndexName\":\"status-scheduledAt-index\",\"KeySchema\":[{\"AttributeName\":\"status\",\"KeyType\":\"HASH\"},{\"AttributeName\":\"scheduledAt\",\"KeyType\":\"RANGE\"}],\"Projection\":{\"ProjectionType\":\"ALL\"},\"ProvisionedThroughput\":{\"ReadCapacityUnits\":5,\"WriteCapacityUnits\":5}}]" \
  --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5 \
  --region "$REGION" 2>/dev/null || echo "   (테이블이 이미 존재합니다)"

# FCM Tokens Table 생성 (deviceId: PK)
echo "   - ${FCM_TOKENS_TABLE} 테이블 생성 중..."
aws dynamodb create-table \
  --table-name "$FCM_TOKENS_TABLE" \
  --attribute-definitions \
    AttributeName=deviceId,AttributeType=S \
    AttributeName=userId,AttributeType=S \
  --key-schema \
    AttributeName=deviceId,KeyType=HASH \
  --global-secondary-indexes \
    "[{\"IndexName\":\"userId-index\",\"KeySchema\":[{\"AttributeName\":\"userId\",\"KeyType\":\"HASH\"}],\"Projection\":{\"ProjectionType\":\"ALL\"},\"ProvisionedThroughput\":{\"ReadCapacityUnits\":5,\"WriteCapacityUnits\":5}}]" \
  --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5 \
  --region "$REGION" 2>/dev/null || echo "   (테이블이 이미 존재합니다)"

echo "   완료!"
echo ""

# ============================================
# 2. IAM 역할 생성
# ============================================

echo "2. IAM 역할 생성..."

# Trust Policy
TRUST_POLICY='{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}'

aws iam create-role \
  --role-name "$LAMBDA_ROLE_NAME" \
  --assume-role-policy-document "$TRUST_POLICY" 2>/dev/null || echo "   (역할이 이미 존재합니다)"

# 정책 연결
POLICY_ARN="arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
aws iam attach-role-policy \
  --role-name "$LAMBDA_ROLE_NAME" \
  --policy-arn "$POLICY_ARN" 2>/dev/null || true

# DynamoDB 접근 정책
DYNAMODB_POLICY='{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:GetItem",
        "dynamodb:UpdateItem"
      ],
      "Resource": [
        "arn:aws:dynamodb:'$REGION':'$ACCOUNT_ID':table/'$SCHEDULES_TABLE'",
        "arn:aws:dynamodb:'$REGION':'$ACCOUNT_ID':table/'$SCHEDULES_TABLE'/index/*",
        "arn:aws:dynamodb:'$REGION':'$ACCOUNT_ID':table/'$FCM_TOKENS_TABLE'",
        "arn:aws:dynamodb:'$REGION':'$ACCOUNT_ID':table/'$FCM_TOKENS_TABLE'/index/*"
      ]
    }
  ]
}'

aws iam put-role-policy \
  --role-name "$LAMBDA_ROLE_NAME" \
  --policy-name "DynamoDBAccess" \
  --policy-document "$DYNAMODB_POLICY"

echo "   완료!"
echo ""

# ============================================
# 3. Lambda 배포 패키지 생성
# ============================================

echo "3. Lambda 배포 패키지 생성..."

LAMBDA_DIR="$(dirname "$0")"
BUILD_DIR="$LAMBDA_DIR/build-scheduled-push"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

# 핸들러 복사
cp "$LAMBDA_DIR/scheduledCallPushHandler.js" "$BUILD_DIR/index.js"

# package.json 생성
cat > "$BUILD_DIR/package.json" << 'EOF'
{
  "name": "scheduled-call-push",
  "version": "1.0.0",
  "dependencies": {
    "@aws-sdk/client-dynamodb": "^3.0.0",
    "@aws-sdk/lib-dynamodb": "^3.0.0",
    "firebase-admin": "^12.0.0"
  }
}
EOF

# 의존성 설치
cd "$BUILD_DIR"
npm install --production
cd -

# ZIP 파일 생성
cd "$BUILD_DIR"
zip -r ../scheduled-call-push.zip .
cd -

echo "   완료: $LAMBDA_DIR/scheduled-call-push.zip"
echo ""

# ============================================
# 4. Lambda 함수 생성/업데이트
# ============================================

echo "4. Lambda 함수 배포..."

# 역할 ARN
ROLE_ARN="arn:aws:iam::${ACCOUNT_ID}:role/${LAMBDA_ROLE_NAME}"

# Lambda 생성 또는 업데이트
if aws lambda get-function --function-name "$LAMBDA_FUNCTION_NAME" --region "$REGION" 2>/dev/null; then
  echo "   기존 함수 업데이트..."
  aws lambda update-function-code \
    --function-name "$LAMBDA_FUNCTION_NAME" \
    --zip-file "fileb://$LAMBDA_DIR/scheduled-call-push.zip" \
    --region "$REGION"
else
  echo "   새 함수 생성..."
  # 역할 전파 대기
  sleep 10

  aws lambda create-function \
    --function-name "$LAMBDA_FUNCTION_NAME" \
    --runtime "nodejs18.x" \
    --handler "index.handler" \
    --role "$ROLE_ARN" \
    --zip-file "fileb://$LAMBDA_DIR/scheduled-call-push.zip" \
    --timeout 60 \
    --memory-size 256 \
    --environment "Variables={SCHEDULES_TABLE=$SCHEDULES_TABLE,FCM_TOKENS_TABLE=$FCM_TOKENS_TABLE,FIREBASE_PROJECT_ID=$FIREBASE_PROJECT_ID,FIREBASE_CLIENT_EMAIL=$FIREBASE_CLIENT_EMAIL,FIREBASE_PRIVATE_KEY=$FIREBASE_PRIVATE_KEY}" \
    --region "$REGION"
fi

echo "   완료!"
echo ""

# ============================================
# 5. EventBridge 규칙 생성 (1분마다)
# ============================================

echo "5. EventBridge 규칙 생성..."

# 규칙 생성 (1분마다)
aws events put-rule \
  --name "$EVENTBRIDGE_RULE_NAME" \
  --schedule-expression "rate(1 minute)" \
  --state ENABLED \
  --description "AI 영어 전화 예약 푸시 알림 (매 1분)" \
  --region "$REGION"

# Lambda 권한 추가
aws lambda add-permission \
  --function-name "$LAMBDA_FUNCTION_NAME" \
  --statement-id "EventBridgeInvoke" \
  --action "lambda:InvokeFunction" \
  --principal "events.amazonaws.com" \
  --source-arn "arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/${EVENTBRIDGE_RULE_NAME}" \
  --region "$REGION" 2>/dev/null || echo "   (권한이 이미 존재합니다)"

# 타겟 추가
LAMBDA_ARN="arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:${LAMBDA_FUNCTION_NAME}"
aws events put-targets \
  --rule "$EVENTBRIDGE_RULE_NAME" \
  --targets "Id=1,Arn=$LAMBDA_ARN" \
  --region "$REGION"

echo "   완료!"
echo ""

# ============================================
# 정리
# ============================================

rm -rf "$BUILD_DIR"

echo "============================================"
echo "배포 완료!"
echo "============================================"
echo ""
echo "Lambda 함수: $LAMBDA_FUNCTION_NAME"
echo "EventBridge 규칙: $EVENTBRIDGE_RULE_NAME (1분마다 실행)"
echo ""
echo "DynamoDB 테이블:"
echo "  - $SCHEDULES_TABLE (전화 예약)"
echo "  - $FCM_TOKENS_TABLE (FCM 토큰)"
echo ""
echo "환경변수 설정 필요:"
echo "  FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY"
echo ""
echo "Lambda 환경변수 업데이트:"
echo "  aws lambda update-function-configuration \\"
echo "    --function-name $LAMBDA_FUNCTION_NAME \\"
echo "    --environment 'Variables={...}'"
echo ""
