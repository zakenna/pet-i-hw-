// src/app/modules/components/home-contents/login/realtime/RealtimeDashboard.tsx
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Thermometer, 
  Droplets, 
  Activity, 
  Battery,
  AlertTriangle,
  RefreshCw,
  Wifi,
  WifiOff
} from 'lucide-react';

// 타입 정의
interface SensorData {
  id: string;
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
  activityLevel: 'low' | 'medium' | 'high';
  batteryLevel: number;
  signalStrength: number;
  timestamp: string;
}

interface Alert {
  id: string;
  alertType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  timestamp: string;
}

interface RealtimeMessage {
  type: 'connection' | 'sensor_data' | 'alert' | 'health_update' | 'heartbeat';
  petId?: string;
  data?: any;
  alert?: Alert;
  health?: any;
  message?: string;
  timestamp: string;
  clientId?: string;
  connectionCount?: number;
}

interface RealtimeDashboardProps {
  petId: string;
  petName: string;
}

// 커스텀 훅 - 실시간 연결 관리
const useRealtimeConnection = (petId: string) => {
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [connectionCount, setConnectionCount] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const maxRetries = 5;

  const connectToRealtimeStream = useCallback(() => {
    if (eventSourceRef.current?.readyState === EventSource.OPEN) {
      return; // 이미 연결됨
    }

    // 기존 연결 정리
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    setConnectionStatus('connecting');
    
    try {
      const eventSource = new EventSource(`/api/realtime?petId=${encodeURIComponent(petId)}`);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        console.log('🔗 실시간 연결 성공');
        setConnectionStatus('connected');
        setRetryCount(0); // 성공 시 재시도 카운트 리셋
      };

      eventSource.onmessage = (event) => {
        try {
          const data: RealtimeMessage = JSON.parse(event.data);
          setLastUpdate(new Date());
          
          if (data.connectionCount !== undefined) {
            setConnectionCount(data.connectionCount);
          }
          
          return data; // 상위 컴포넌트에서 처리할 수 있도록 반환
        } catch (error) {
          console.error('❌ 실시간 데이터 파싱 오류:', error);
          return null;
        }
      };

      eventSource.onerror = (error) => {
        console.error('❌ 실시간 연결 오류:', error);
        setConnectionStatus('disconnected');
        
        if (eventSource.readyState === EventSource.CLOSED) {
          // 연결이 닫혔으면 재연결 시도
          if (retryCount < maxRetries) {
            const delay = Math.min(1000 * Math.pow(2, retryCount), 30000); // 지수 백오프, 최대 30초
            console.log(`🔄 ${delay}ms 후 재연결 시도 (${retryCount + 1}/${maxRetries})`);
            
            reconnectTimeoutRef.current = setTimeout(() => {
              setRetryCount(prev => prev + 1);
              connectToRealtimeStream();
            }, delay);
          } else {
            console.error('❌ 최대 재연결 시도 횟수 초과');
          }
        }
      };

      return eventSource;
    } catch (error) {
      console.error('❌ EventSource 생성 실패:', error);
      setConnectionStatus('disconnected');
      return null;
    }
  }, [petId, retryCount]);

  const disconnectFromRealtimeStream = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    setConnectionStatus('disconnected');
    setRetryCount(0);
  }, []);

  const forceReconnect = useCallback(() => {
    setRetryCount(0);
    disconnectFromRealtimeStream();
    setTimeout(connectToRealtimeStream, 100);
  }, [disconnectFromRealtimeStream, connectToRealtimeStream]);

  // 컴포넌트 마운트/언마운트 시 연결 관리
  useEffect(() => {
    connectToRealtimeStream();
    
    return () => {
      disconnectFromRealtimeStream();
    };
  }, [connectToRealtimeStream, disconnectFromRealtimeStream]);

  return {
    connectionStatus,
    lastUpdate,
    connectionCount,
    retryCount,
    maxRetries,
    eventSource: eventSourceRef.current,
    connect: connectToRealtimeStream,
    disconnect: disconnectFromRealtimeStream,
    forceReconnect,
  };
};

// 메인 컴포넌트
export const RealtimeDashboard: React.FC<RealtimeDashboardProps> = ({ 
  petId, 
  petName 
}) => {
  const [sensorData, setSensorData] = useState<SensorData | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  
  const {
    connectionStatus,
    lastUpdate,
    connectionCount,
    retryCount,
    maxRetries,
    eventSource,
    forceReconnect
  } = useRealtimeConnection(petId);

  // 실시간 메시지 처리
  useEffect(() => {
    if (!eventSource) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data: RealtimeMessage = JSON.parse(event.data);
        handleRealtimeMessage(data);
      } catch (error) {
        console.error('❌ 메시지 처리 오류:', error);
      }
    };

    eventSource.addEventListener('message', handleMessage);

    return () => {
      eventSource.removeEventListener('message', handleMessage);
    };
  }, [eventSource]);

  const handleRealtimeMessage = useCallback((data: RealtimeMessage) => {
    switch (data.type) {
      case 'connection':
        console.log('✅ 실시간 연결 확인:', data.message);
        break;

      case 'sensor_data':
        if (data.data) {
          setSensorData({
            id: data.data.id,
            temperature: parseFloat(data.data.temperature) || 0,
            humidity: parseFloat(data.data.humidity) || 0,
            accelerometer: {
              x: parseFloat(data.data.accelerometerX) || 0,
              y: parseFloat(data.data.accelerometerY) || 0,
              z: parseFloat(data.data.accelerometerZ) || 0,
            },
            gyroscope: {
              x: parseFloat(data.data.gyroscopeX) || 0,
              y: parseFloat(data.data.gyroscopeY) || 0,
              z: parseFloat(data.data.gyroscopeZ) || 0,
            },
            stepCount: data.data.stepCount || 0,
            activityLevel: data.data.activityLevel || 'low',
            batteryLevel: parseFloat(data.data.batteryLevel) || 0,
            signalStrength: data.data.signalStrength || -100,
            timestamp: data.data.timestamp || new Date().toISOString(),
          });
        }
        break;

      case 'alert':
        if (data.alert) {
          setAlerts(prev => {
            const newAlerts = [data.alert!, ...prev];
            return newAlerts.slice(0, 10); // 최대 10개 유지
          });
        }
        break;

      case 'heartbeat':
        // 연결 상태 확인용 - 별도 처리 불필요
        break;

      default:
        console.log('🔄 알 수 없는 메시지 타입:', data.type);
    }
  }, []);

  // 유틸리티 함수들
  const getActivityLevelColor = (level: string): string => {
    switch (level) {
      case 'low': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'high': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getAlertSeverityColor = (severity: string): string => {
    switch (severity) {
      case 'low': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'high': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'critical': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getConnectionStatusColor = (): string => {
    switch (connectionStatus) {
      case 'connected': return 'text-green-600';
      case 'connecting': return 'text-yellow-600';
      case 'disconnected': return 'text-red-600';
    }
  };

  const getConnectionStatusIcon = () => {
    switch (connectionStatus) {
      case 'connected': return <Wifi className="h-4 w-4" />;
      case 'connecting': return <RefreshCw className="h-4 w-4 animate-spin" />;
      case 'disconnected': return <WifiOff className="h-4 w-4" />;
    }
  };

  const formatTemperature = (temp: number): string => {
    return `${temp.toFixed(1)}°C`;
  };

  const formatHumidity = (humidity: number): string => {
    return `${humidity.toFixed(1)}%`;
  };

  const formatBatteryLevel = (level: number): string => {
    return `${Math.round(level)}%`;
  };

  const formatSignalStrength = (strength: number): string => {
    return `${strength}dBm`;
  };

  const getTemperatureStatus = (temp: number): string => {
    if (temp > 30) return '뜨거움';
    if (temp > 25) return '따뜻함';
    if (temp > 15) return '적절함';
    if (temp > 10) return '쌀쌀함';
    return '추움';
  };

  const getHumidityStatus = (humidity: number): string => {
    if (humidity > 70) return '높음';
    if (humidity > 40) return '적절함';
    return '낮음';
  };

  const getBatteryStatus = (level: number): { status: string; color: string } => {
    if (level > 80) return { status: '충분', color: 'text-green-600' };
    if (level > 50) return { status: '보통', color: 'text-yellow-600' };
    if (level > 20) return { status: '부족', color: 'text-orange-600' };
    return { status: '위험', color: 'text-red-600' };
  };

  return (
    <div className="space-y-6">
      {/* 연결 상태 헤더 */}
      <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl text-orange-800">
              🐾 {petName} - 실시간 모니터링
            </CardTitle>
            <div className="flex items-center space-x-3">
              <div className={`flex items-center space-x-2 ${getConnectionStatusColor()}`}>
                {getConnectionStatusIcon()}
                <span className="text-sm font-medium">
                  {connectionStatus === 'connected' && `연결됨 (${connectionCount})`}
                  {connectionStatus === 'connecting' && '연결 중...'}
                  {connectionStatus === 'disconnected' && 
                    `연결 끊김 ${retryCount > 0 ? `(${retryCount}/${maxRetries} 재시도)` : ''}`
                  }
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={forceReconnect}
                disabled={connectionStatus === 'connecting'}
                className="border-orange-200"
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${connectionStatus === 'connecting' ? 'animate-spin' : ''}`} />
                재연결
              </Button>
            </div>
          </div>
          {lastUpdate && (
            <p className="text-sm text-orange-600">
              마지막 업데이트: {lastUpdate.toLocaleTimeString('ko-KR')}
            </p>
          )}
        </CardHeader>
      </Card>

      {/* 센서 데이터 그리드 */}
      {sensorData ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 온도 */}
          <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center text-orange-800 text-sm">
                <Thermometer className="h-4 w-4 mr-2" />
                온도
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-900">
                {formatTemperature(sensorData.temperature)}
              </div>
              <div className="text-xs text-orange-600 mt-1">
                {getTemperatureStatus(sensorData.temperature)}
              </div>
            </CardContent>
          </Card>

          {/* 습도 */}
          <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center text-orange-800 text-sm">
                <Droplets className="h-4 w-4 mr-2" />
                습도
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-900">
                {formatHumidity(sensorData.humidity)}
              </div>
              <div className="text-xs text-blue-600 mt-1">
                {getHumidityStatus(sensorData.humidity)}
              </div>
            </CardContent>
          </Card>

          {/* 활동 수준 */}
          <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center text-orange-800 text-sm">
                <Activity className="h-4 w-4 mr-2" />
                활동 수준
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Badge className={getActivityLevelColor(sensorData.activityLevel)}>
                {sensorData.activityLevel === 'low' && '낮음'}
                {sensorData.activityLevel === 'medium' && '보통'}
                {sensorData.activityLevel === 'high' && '높음'}
              </Badge>
              <div className="text-lg font-semibold mt-2">
                {sensorData.stepCount.toLocaleString()} 걸음
              </div>
            </CardContent>
          </Card>

          {/* 디바이스 상태 */}
          <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center text-orange-800 text-sm">
                <Battery className="h-4 w-4 mr-2" />
                디바이스
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>배터리</span>
                  <span className={`font-semibold ${getBatteryStatus(sensorData.batteryLevel).color}`}>
                    {formatBatteryLevel(sensorData.batteryLevel)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span>신호</span>
                  <span className="font-semibold">
                    {formatSignalStrength(sensorData.signalStrength)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
          <CardContent className="text-center py-8">
            <div className="text-orange-600 mb-2">
              {connectionStatus === 'connected' 
                ? '센서 데이터를 기다리는 중...' 
                : '연결을 기다리는 중...'
              }
            </div>
            <div className="animate-pulse w-16 h-16 bg-orange-100 rounded-full mx-auto"></div>
          </CardContent>
        </Card>
      )}

      {/* 실시간 알림 */}
      {alerts.length > 0 && (
        <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
          <CardHeader>
            <CardTitle className="flex items-center text-orange-800">
              <AlertTriangle className="h-5 w-5 mr-2" />
              실시간 알림 ({alerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-start space-x-3 p-3 bg-orange-50 rounded-lg border border-orange-100"
                >
                  <AlertTriangle className="h-4 w-4 text-orange-600 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <Badge className={getAlertSeverityColor(alert.severity)}>
                        {alert.severity === 'low' && '낮음'}
                        {alert.severity === 'medium' && '보통'}
                        {alert.severity === 'high' && '높음'}
                        {alert.severity === 'critical' && '위험'}
                      </Badge>
                      <span className="text-xs text-orange-500 flex-shrink-0">
                        {new Date(alert.timestamp).toLocaleTimeString('ko-KR')}
                      </span>
                    </div>
                    <p className="text-sm text-orange-800 break-words">{alert.message}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};