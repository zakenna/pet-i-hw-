// ====================================================================
// 3. src/lib/realtime.ts - 완벽한 타입 안전성을 가진 실시간 매니저
// ====================================================================

import type { SensorData, RealTimeAlert } from '@/app/db/schema';

// 실시간 메시지 타입 정의
export interface RealtimeMessage {
  type: 'connection' | 'sensor_data' | 'alert' | 'health_update' | 'heartbeat';
  petId?: string;
  data?: any;
  alert?: RealTimeAlert;
  health?: any;
  message?: string;
  timestamp: string;
}

// 센서 데이터 전송 인터페이스
export interface SensorDataPayload {
  deviceId: string;
  petId?: string;
  temperature: number;
  humidity: number;
  accelerometer: {
    x: number;
    y: number;
    z: number;
  };
  gyroscope: {
    x: number;
    y: number;
    z: number;
  };
  stepCount: number;
  batteryLevel: number;
  signalStrength: number;
  timestamp: string;
}

// 클라이언트 연결 정보
interface ClientConnection {
  id: string;
  petId: string;
  controller: ReadableStreamDefaultController<Uint8Array>;
  connectedAt: Date;
  lastHeartbeat: Date;
}

// 전역 클라이언트 연결 관리
class RealtimeConnectionManager {
  private clients: Map<string, ClientConnection> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.startHeartbeat();
  }

  // 클라이언트 연결 추가
  addClient(petId: string, controller: ReadableStreamDefaultController<Uint8Array>): string {
    const clientId = `${petId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    this.clients.set(clientId, {
      id: clientId,
      petId,
      controller,
      connectedAt: new Date(),
      lastHeartbeat: new Date(),
    });

    console.log(`🔗 새 클라이언트 연결: ${clientId} (Pet: ${petId})`);
    console.log(`📊 총 연결된 클라이언트: ${this.clients.size}`);

    return clientId;
  }

  // 클라이언트 연결 제거
  removeClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      try {
        client.controller.close();
      } catch (error) {
        // 이미 닫혀있을 수 있음
      }
      this.clients.delete(clientId);
      console.log(`🔌 클라이언트 연결 해제: ${clientId}`);
      console.log(`📊 남은 연결된 클라이언트: ${this.clients.size}`);
    }
  }

  // 특정 펫의 클라이언트들에게 브로드캐스트
  broadcastToPet(petId: string, message: RealtimeMessage): void {
    const petClients = Array.from(this.clients.values()).filter(client => client.petId === petId);
    
    if (petClients.length === 0) {
      console.log(`📭 Pet ${petId}에 연결된 클라이언트가 없음`);
      return;
    }

    const messageData = this.formatSSEMessage(message);
    let successCount = 0;

    petClients.forEach(client => {
      try {
        client.controller.enqueue(messageData);
        client.lastHeartbeat = new Date();
        successCount++;
      } catch (error) {
        console.error(`❌ 클라이언트 ${client.id}에게 전송 실패:`, error);
        this.removeClient(client.id);
      }
    });

    console.log(`📡 Pet ${petId}에 브로드캐스트 완료: ${successCount}/${petClients.length} 클라이언트`);
  }

  // 모든 클라이언트에게 브로드캐스트
  broadcastToAll(message: RealtimeMessage): void {
    const messageData = this.formatSSEMessage(message);
    let successCount = 0;

    this.clients.forEach((client, clientId) => {
      try {
        client.controller.enqueue(messageData);
        client.lastHeartbeat = new Date();
        successCount++;
      } catch (error) {
        console.error(`❌ 클라이언트 ${clientId}에게 전송 실패:`, error);
        this.removeClient(clientId);
      }
    });

    console.log(`📡 전체 브로드캐스트 완료: ${successCount}/${this.clients.size} 클라이언트`);
  }

  // SSE 메시지 포맷팅
  private formatSSEMessage(message: RealtimeMessage): Uint8Array {
    const messageString = `data: ${JSON.stringify(message)}\n\n`;
    return new TextEncoder().encode(messageString);
  }

  // 하트비트 시작
  private startHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    this.heartbeatInterval = setInterval(() => {
      const now = new Date();
      const heartbeatMessage: RealtimeMessage = {
        type: 'heartbeat',
        timestamp: now.toISOString(),
      };

      // 30초 이상 응답 없는 클라이언트 제거
      const staleClients: string[] = [];
      this.clients.forEach((client, clientId) => {
        const timeSinceLastHeartbeat = now.getTime() - client.lastHeartbeat.getTime();
        if (timeSinceLastHeartbeat > 60000) { // 60초
          staleClients.push(clientId);
        }
      });

      staleClients.forEach(clientId => {
        console.log(`💀 비활성 클라이언트 제거: ${clientId}`);
        this.removeClient(clientId);
      });

      // 활성 클라이언트들에게 하트비트 전송
      if (this.clients.size > 0) {
        this.broadcastToAll(heartbeatMessage);
      }
    }, 30000); // 30초마다
  }

  // 연결 상태 정보
  getConnectionStats() {
    const stats = {
      totalClients: this.clients.size,
      clientsByPet: {} as Record<string, number>,
      oldestConnection: null as Date | null,
      newestConnection: null as Date | null,
    };

    this.clients.forEach(client => {
      // 펫별 클라이언트 수
      stats.clientsByPet[client.petId] = (stats.clientsByPet[client.petId] || 0) + 1;

      // 가장 오래된/최신 연결
      if (!stats.oldestConnection || client.connectedAt < stats.oldestConnection) {
        stats.oldestConnection = client.connectedAt;
      }
      if (!stats.newestConnection || client.connectedAt > stats.newestConnection) {
        stats.newestConnection = client.connectedAt;
      }
    });

    return stats;
  }

  // 정리
  cleanup(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    this.clients.forEach((client, clientId) => {
      this.removeClient(clientId);
    });

    this.clients.clear();
  }
}

// 전역 인스턴스
const connectionManager = new RealtimeConnectionManager();

// 실시간 매니저 클래스
export class RealtimeManager {
  private static instance: RealtimeManager;

  static getInstance(): RealtimeManager {
    if (!RealtimeManager.instance) {
      RealtimeManager.instance = new RealtimeManager();
    }
    return RealtimeManager.instance;
  }

  // 클라이언트 연결 관리
  addClient(petId: string, controller: ReadableStreamDefaultController<Uint8Array>): string {
    return connectionManager.addClient(petId, controller);
  }

  removeClient(clientId: string): void {
    connectionManager.removeClient(clientId);
  }

  // 센서 데이터 브로드캐스트
  broadcastSensorData(petId: string, data: SensorData): void {
    const message: RealtimeMessage = {
      type: 'sensor_data',
      petId,
      data,
      timestamp: new Date().toISOString(),
    };

    connectionManager.broadcastToPet(petId, message);
  }

  // 알림 브로드캐스트
  broadcastAlert(petId: string, alert: RealTimeAlert): void {
    const message: RealtimeMessage = {
      type: 'alert',
      petId,
      alert,
      timestamp: new Date().toISOString(),
    };

    connectionManager.broadcastToPet(petId, message);
  }

  // 건강 업데이트 브로드캐스트
  broadcastHealthUpdate(petId: string, health: any): void {
    const message: RealtimeMessage = {
      type: 'health_update',
      petId,
      health,
      timestamp: new Date().toISOString(),
    };

    connectionManager.broadcastToPet(petId, message);
  }

  // 연결 상태 정보
  getConnectionStats() {
    return connectionManager.getConnectionStats();
  }

  // 특정 펫의 연결된 클라이언트 수
  getClientCount(petId?: string): number {
    if (petId) {
      const stats = connectionManager.getConnectionStats();
      return stats.clientsByPet[petId] || 0;
    }
    return connectionManager.getConnectionStats().totalClients;
  }
}

// 유틸리티 함수들
export const realtimeUtils = {
  // 활동 레벨 계산
  calculateActivityLevel(accelerometer: { x: number; y: number; z: number }, gyroscope: { x: number; y: number; z: number }): 'low' | 'medium' | 'high' {
    const acceleration = Math.sqrt(
      accelerometer.x ** 2 + accelerometer.y ** 2 + accelerometer.z ** 2
    );
    const rotation = Math.sqrt(
      gyroscope.x ** 2 + gyroscope.y ** 2 + gyroscope.z ** 2
    );

    const totalActivity = acceleration + rotation;

    if (totalActivity < 2) return 'low';
    if (totalActivity < 5) return 'medium';
    return 'high';
  },

  // 알림 생성 조건 체크
  checkAlertConditions(sensorData: SensorDataPayload): Array<Omit<RealTimeAlert, 'id' | 'petId' | 'createdAt'>> {
    const alerts: Array<Omit<RealTimeAlert, 'id' | 'petId' | 'createdAt'>> = [];

    // 온도 알림
    if (sensorData.temperature > 30 || sensorData.temperature < 10) {
      alerts.push({
        alertType: 'temperature',
        severity: sensorData.temperature > 35 || sensorData.temperature < 5 ? 'critical' : 'high',
        message: `비정상적인 온도가 감지되었습니다: ${sensorData.temperature.toFixed(1)}°C`,
        triggeredValue: sensorData.temperature.toString(),
        isResolved: false,
        resolvedAt: null,
      });
    }

    // 습도 알림
    if (sensorData.humidity > 80 || sensorData.humidity < 20) {
      alerts.push({
        alertType: 'device',
        severity: sensorData.humidity > 90 || sensorData.humidity < 10 ? 'high' : 'medium',
        message: `비정상적인 습도가 감지되었습니다: ${sensorData.humidity.toFixed(1)}%`,
        triggeredValue: sensorData.humidity.toString(),
        isResolved: false,
        resolvedAt: null,
      });
    }

    // 배터리 알림
    if (sensorData.batteryLevel < 20) {
      alerts.push({
        alertType: 'battery',
        severity: sensorData.batteryLevel < 10 ? 'critical' : sensorData.batteryLevel < 5 ? 'high' : 'medium',
        message: `디바이스 배터리가 부족합니다: ${sensorData.batteryLevel.toFixed(0)}%`,
        triggeredValue: sensorData.batteryLevel.toString(),
        isResolved: false,
        resolvedAt: null,
      });
    }

    // 활동량 기반 알림 (높은 활동 지속시)
    const activityLevel = this.calculateActivityLevel(sensorData.accelerometer, sensorData.gyroscope);
    if (activityLevel === 'high') {
      // 실제 구현에서는 시간 기반 로직 추가 필요
      alerts.push({
        alertType: 'activity',
        severity: 'medium',
        message: `높은 활동량이 감지되었습니다. 반려동물의 상태를 확인해주세요.`,
        triggeredValue: activityLevel,
        isResolved: false,
        resolvedAt: null,
      });
    }

    // 신호 강도 알림
    if (sensorData.signalStrength < -80) {
      alerts.push({
        alertType: 'device',
        severity: sensorData.signalStrength < -90 ? 'high' : 'medium',
        message: `디바이스 신호가 약합니다: ${sensorData.signalStrength}dBm`,
        triggeredValue: sensorData.signalStrength.toString(),
        isResolved: false,
        resolvedAt: null,
      });
    }

    return alerts;
  },

  // 센서 데이터 유효성 검증
  validateSensorData(data: any): data is SensorDataPayload {
    return (
      typeof data === 'object' &&
      typeof data.deviceId === 'string' &&
      typeof data.temperature === 'number' &&
      typeof data.humidity === 'number' &&
      typeof data.accelerometer === 'object' &&
      typeof data.accelerometer.x === 'number' &&
      typeof data.accelerometer.y === 'number' &&
      typeof data.accelerometer.z === 'number' &&
      typeof data.gyroscope === 'object' &&
      typeof data.gyroscope.x === 'number' &&
      typeof data.gyroscope.y === 'number' &&
      typeof data.gyroscope.z === 'number' &&
      typeof data.stepCount === 'number' &&
      typeof data.batteryLevel === 'number' &&
      typeof data.signalStrength === 'number' &&
      typeof data.timestamp === 'string'
    );
  },

  // 데이터 범위 검증
  validateDataRanges(data: SensorDataPayload): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    // 온도 범위 (-40°C ~ 60°C)
    if (data.temperature < -40 || data.temperature > 60) {
      errors.push(`온도 값이 범위를 벗어남: ${data.temperature}°C`);
    }

    // 습도 범위 (0% ~ 100%)
    if (data.humidity < 0 || data.humidity > 100) {
      errors.push(`습도 값이 범위를 벗어남: ${data.humidity}%`);
    }

    // 배터리 레벨 (0% ~ 100%)
    if (data.batteryLevel < 0 || data.batteryLevel > 100) {
      errors.push(`배터리 레벨이 범위를 벗어남: ${data.batteryLevel}%`);
    }

    // 걸음 수 (음수 불가)
    if (data.stepCount < 0) {
      errors.push(`걸음 수가 음수: ${data.stepCount}`);
    }

    // 신호 강도 (-120dBm ~ 0dBm)
    if (data.signalStrength < -120 || data.signalStrength > 0) {
      errors.push(`신호 강도가 범위를 벗어남: ${data.signalStrength}dBm`);
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  },

  // ISO 타임스탬프 검증
  validateTimestamp(timestamp: string): boolean {
    const date = new Date(timestamp);
    return !isNaN(date.getTime()) && Math.abs(Date.now() - date.getTime()) < 300000; // 5분 이내
  },
};

// 전역 실시간 매니저 인스턴스 생성
export const realtimeManager = RealtimeManager.getInstance();

// Process 종료 시 정리
if (typeof process !== 'undefined') {
  process.on('SIGTERM', () => {
    console.log('🧹 실시간 연결 정리 중...');
    connectionManager.cleanup();
  });

  process.on('SIGINT', () => {
    console.log('🧹 실시간 연결 정리 중...');
    connectionManager.cleanup();
  });
}