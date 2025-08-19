// ====================================================================
// 4. src/app/api/sensors/route.ts - 완벽한 타입 안전성을 가진 센서 API
// ====================================================================

import { NextRequest, NextResponse } from 'next/server';
import { sensorQueries, alertQueries } from '@/app/db/utils';
import { realtimeManager, realtimeUtils, type SensorDataPayload } from '@/lib/realtime';
import type { NewSensorData, NewRealTimeAlert } from '@/app/db/schema';

// API 응답 타입 정의
interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  details?: string;
  message?: string;
}

// POST: 아두이노에서 센서 데이터 수신
export async function POST(request: NextRequest): Promise<NextResponse<ApiResponse>> {
  try {
    console.log('🔍 센서 데이터 수신 시작');

    let body: any;
    try {
      body = await request.json();
    } catch (error) {
      console.log('❌ JSON 파싱 오류:', error);
      return NextResponse.json({
        success: false,
        error: '잘못된 JSON 형식입니다',
      }, { status: 400 });
    }

    console.log('📊 수신된 센서 데이터:', body);

    // 기본 구조 유효성 검증
    if (!realtimeUtils.validateSensorData(body)) {
      console.log('❌ 센서 데이터 구조 검증 실패');
      return NextResponse.json({
        success: false,
        error: '센서 데이터 형식이 올바르지 않습니다',
        details: '필수 필드가 누락되었거나 타입이 올바르지 않습니다',
      }, { status: 400 });
    }

    const sensorData: SensorDataPayload = body;

    // 데이터 범위 유효성 검증
    const validationResult = realtimeUtils.validateDataRanges(sensorData);
    if (!validationResult.isValid) {
      console.log('❌ 센서 데이터 범위 검증 실패:', validationResult.errors);
      return NextResponse.json({
        success: false,
        error: '센서 데이터 값이 유효 범위를 벗어났습니다',
        details: validationResult.errors.join(', '),
      }, { status: 400 });
    }

    // 타임스탬프 검증
    if (!realtimeUtils.validateTimestamp(sensorData.timestamp)) {
      console.log('❌ 타임스탬프 검증 실패:', sensorData.timestamp);
      return NextResponse.json({
        success: false,
        error: '타임스탬프가 유효하지 않거나 너무 오래되었습니다',
      }, { status: 400 });
    }

    // deviceId로 반려동물 찾기
    let petId = sensorData.petId;
    if (!petId) {
      const pet = await sensorQueries.findPetByDeviceId(sensorData.deviceId);
      petId = pet?.id;
    }

    if (!petId) {
      console.log('❌ 해당 디바이스와 연결된 반려동물을 찾을 수 없음:', sensorData.deviceId);
      return NextResponse.json({
        success: false,
        error: '등록되지 않은 디바이스입니다',
        details: `Device ID: ${sensorData.deviceId}`,
      }, { status: 404 });
    }

    // 활동 레벨 계산
    const activityLevel = realtimeUtils.calculateActivityLevel(
      sensorData.accelerometer, 
      sensorData.gyroscope
    );

    // 센서 데이터 저장 준비
    const newSensorData: NewSensorData = {
      petId,
      temperature: sensorData.temperature.toString(),
      humidity: sensorData.humidity.toString(),
      accelerometerX: sensorData.accelerometer.x.toString(),
      accelerometerY: sensorData.accelerometer.y.toString(),
      accelerometerZ: sensorData.accelerometer.z.toString(),
      gyroscopeX: sensorData.gyroscope.x.toString(),
      gyroscopeY: sensorData.gyroscope.y.toString(),
      gyroscopeZ: sensorData.gyroscope.z.toString(),
      stepCount: sensorData.stepCount,
      activityLevel,
      deviceId: sensorData.deviceId,
      batteryLevel: sensorData.batteryLevel.toString(),
      signalStrength: sensorData.signalStrength,
      timestamp: new Date(sensorData.timestamp),
    };

    // 센서 데이터 저장
    const savedSensorData = await sensorQueries.createSensorData(newSensorData);
    console.log('✅ 센서 데이터 저장 완료:', savedSensorData.id);

    // 알림 조건 체크 및 생성
    const alertConditions = realtimeUtils.checkAlertConditions(sensorData);
    let createdAlerts: any[] = [];

    if (alertConditions.length > 0) {
      const alertsToCreate: NewRealTimeAlert[] = alertConditions.map(alert => ({
        ...alert,
        petId,
      }));

      try {
        createdAlerts = await alertQueries.createMultipleAlerts(alertsToCreate);
        console.log(`🚨 ${createdAlerts.length}개의 알림 생성됨`);

        // 알림 실시간 브로드캐스트
        createdAlerts.forEach(alert => {
          realtimeManager.broadcastAlert(petId, alert);
        });
      } catch (alertError) {
        console.error('❌ 알림 생성 오류:', alertError);
        // 알림 생성 실패해도 센서 데이터는 저장되었으므로 계속 진행
      }
    }

    // 센서 데이터 실시간 브로드캐스트
    realtimeManager.broadcastSensorData(petId, savedSensorData);

    // 성공 응답
    const response: ApiResponse = {
      success: true,
      data: {
        sensorData: savedSensorData,
        alerts: createdAlerts,
      },
      message: `센서 데이터가 성공적으로 저장되었습니다${createdAlerts.length > 0 ? ` (${createdAlerts.length}개 알림 생성)` : ''}`,
    };

    console.log('🎉 센서 데이터 처리 완료');
    return NextResponse.json(response, { status: 201 });

  } catch (error) {
    console.error('❌ 센서 데이터 저장 실패:', error);
    
    // 개발 환경에서만 상세 오류 정보 제공
    const isDevelopment = process.env.NODE_ENV === 'development';
    
    const errorResponse: ApiResponse = {
      success: false,
      error: '센서 데이터 저장에 실패했습니다',
      details: isDevelopment && error instanceof Error ? error.message : undefined,
    };

    return NextResponse.json(errorResponse, { status: 500 });
  }
}

// GET: 센서 데이터 조회
export async function GET(request: NextRequest): Promise<NextResponse<ApiResponse>> {
  try {
    const { searchParams } = new URL(request.url);
    const petId = searchParams.get('petId');
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 1000); // 최대 1000개로 제한
    const hours = parseInt(searchParams.get('hours') || '24');

    if (!petId) {
      return NextResponse.json({
        success: false,
        error: 'petId 파라미터가 필요합니다',
      }, { status: 400 });
    }

    // UUID 형식 검증
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(petId)) {
      return NextResponse.json({
        success: false,
        error: '유효하지 않은 petId 형식입니다',
      }, { status: 400 });
    }

    let sensorData;
    
    if (searchParams.has('stats')) {
      // 통계 조회
      sensorData = await sensorQueries.getSensorDataStats(petId, hours);
    } else if (searchParams.has('dateRange')) {
      // 날짜 범위 조회
      const startDate = searchParams.get('startDate');
      const endDate = searchParams.get('endDate');
      
      if (!startDate || !endDate) {
        return NextResponse.json({
          success: false,
          error: 'dateRange 조회 시 startDate와 endDate가 필요합니다',
        }, { status: 400 });
      }

      const start = new Date(startDate);
      const end = new Date(endDate);
      
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return NextResponse.json({
          success: false,
          error: '유효하지 않은 날짜 형식입니다',
        }, { status: 400 });
      }

      sensorData = await sensorQueries.getSensorDataByDateRange(petId, start, end);
    } else {
      // 최신 데이터 조회
      sensorData = await sensorQueries.getLatestSensorData(petId, limit);
    }

    console.log(`📊 Pet ${petId} 센서 데이터 조회 완료: ${Array.isArray(sensorData) ? sensorData.length : 1}건`);

    return NextResponse.json({
      success: true,
      data: sensorData,
    });

  } catch (error) {
    console.error('❌ 센서 데이터 조회 실패:', error);
    
    return NextResponse.json({
      success: false,
      error: '센서 데이터 조회에 실패했습니다',
      details: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

// ====================================================================
// 5. src/app/api/realtime/route.ts - Server-Sent Events 엔드포인트
// ====================================================================

import { NextRequest } from 'next/server';
import { realtimeManager } from '@/lib/realtime';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const petId = searchParams.get('petId');

  // petId 유효성 검증
  if (!petId) {
    return new Response('petId 파라미터가 필요합니다', { 
      status: 400,
      headers: { 'Content-Type': 'text/plain' }
    });
  }

  // UUID 형식 검증
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(petId)) {
    return new Response('유효하지 않은 petId 형식입니다', { 
      status: 400,
      headers: { 'Content-Type': 'text/plain' }
    });
  }

  // Server-Sent Events 스트림 생성
  const stream = new ReadableStream({
    start(controller) {
      // 클라이언트 등록
      const clientId = realtimeManager.addClient(petId, controller);

      console.log(`🔗 새 실시간 연결: ${clientId} (Pet: ${petId})`);

      // 연결 확인 메시지
      const welcomeMessage = `data: ${JSON.stringify({
        type: 'connection',
        message: '실시간 센서 데이터 연결이 성공했습니다',
        petId,
        clientId,
        timestamp: new Date().toISOString(),
        connectionCount: realtimeManager.getClientCount(petId),
      })}\n\n`;

      try {
        controller.enqueue(new TextEncoder().encode(welcomeMessage));
      } catch (error) {
        console.error('❌ 연결 메시지 전송 실패:', error);
        realtimeManager.removeClient(clientId);
        return;
      }

      // 정리 함수 (연결 해제 시 호출)
      return () => {
        console.log(`🔌 실시간 연결 해제: ${clientId}`);
        realtimeManager.removeClient(clientId);
      };
    },

    cancel() {
      // 클라이언트가 연결을 닫았을 때 호출
      console.log(`🚫 클라이언트가 연결을 닫음: Pet ${petId}`);
    }
  });

  // SSE 응답 헤더
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'X-Accel-Buffering': 'no', // Nginx에서 버퍼링 비활성화
    },
  });
}

// OPTIONS 메서드 (CORS 지원)
export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Cache-Control',
      'Access-Control-Max-Age': '86400',
    },
  });
}

// ====================================================================
// 6. src/app/api/realtime/stats/route.ts - 실시간 연결 통계 API
// ====================================================================

export async function GET(): Promise<NextResponse<ApiResponse>> {
  try {
    const stats = realtimeManager.getConnectionStats();
    
    return NextResponse.json({
      success: true,
      data: {
        ...stats,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('❌ 실시간 통계 조회 실패:', error);
    
    return NextResponse.json({
      success: false,
      error: '실시간 통계 조회에 실패했습니다',
    }, { status: 500 });
  }
}