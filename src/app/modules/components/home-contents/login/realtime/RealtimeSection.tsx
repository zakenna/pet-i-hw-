// src/app/modules/components/home-contents/login/realtime/RealtimeSection.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Monitor, 
  Activity,
  Wifi,
  WifiOff,
  ChevronRight
} from 'lucide-react';
import { RealtimeDashboard } from '../realtime/RealtimeDashboard';

interface Pet {
  id: string;
  name: string;
  type: string;
  profileImage?: string;
}

interface RealtimeSectionProps {
  pets: Pet[];
}

export const RealtimeSection: React.FC<RealtimeSectionProps> = ({ pets }) => {
  const [selectedPet, setSelectedPet] = useState<Pet | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    if (pets.length > 0 && !selectedPet) {
      setSelectedPet(pets[0]);
    }
  }, [pets, selectedPet]);

  if (pets.length === 0) {
    return (
      <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
        <CardContent className="text-center py-8">
          <Monitor className="h-16 w-16 text-orange-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-orange-600 mb-2">
            실시간 모니터링 준비 중
          </h3>
          <p className="text-orange-500 mb-4">
            등록된 반려동물이 없습니다. 먼저 반려동물을 등록해주세요.
          </p>
          <Button className="bg-orange-500 hover:bg-orange-600">
            반려동물 등록하기
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!isExpanded) {
    // 축약된 실시간 요약 뷰
    return (
      <Card className="bg-white/80 backdrop-blur-sm border-orange-100 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-orange-800 flex items-center">
              <Monitor className="h-5 w-5 mr-2" />
              실시간 모니터링
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(true)}
              className="text-orange-600 hover:text-orange-700"
            >
              전체보기
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* 반려동물 선택 */}
            {pets.length > 1 && (
              <div className="flex space-x-2 overflow-x-auto pb-2">
                {pets.map((pet) => (
                  <Button
                    key={pet.id}
                    variant={selectedPet?.id === pet.id ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedPet(pet)}
                    className={selectedPet?.id === pet.id 
                      ? "bg-orange-500 hover:bg-orange-600" 
                      : "border-orange-200 text-orange-700 hover:bg-orange-50"
                    }
                  >
                    {pet.name}
                  </Button>
                ))}
              </div>
            )}

            {/* 실시간 상태 요약 */}
            <RealtimeStatusSummary petId={selectedPet?.id || ''} />
          </div>
        </CardContent>
      </Card>
    );
  }

  // 전체 실시간 대시보드 뷰
  return (
    <div className="space-y-6">
      <Card className="bg-white/80 backdrop-blur-sm border-orange-100">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl text-orange-800">
              🔴 LIVE 실시간 모니터링
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsExpanded(false)}
              className="border-orange-200 text-orange-700"
            >
              축소보기
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {pets.length > 1 ? (
            <Tabs value={selectedPet?.id} onValueChange={(petId) => {
              const pet = pets.find(p => p.id === petId);
              if (pet) setSelectedPet(pet);
            }}>
              <TabsList className="grid w-full grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {pets.map((pet) => (
                  <TabsTrigger key={pet.id} value={pet.id}>
                    {pet.name}
                  </TabsTrigger>
                ))}
              </TabsList>
              {pets.map((pet) => (
                <TabsContent key={pet.id} value={pet.id} className="mt-6">
                  <RealtimeDashboard petId={pet.id} petName={pet.name} />
                </TabsContent>
              ))}
            </Tabs>
          ) : (
            selectedPet && (
              <RealtimeDashboard petId={selectedPet.id} petName={selectedPet.name} />
            )
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// 실시간 상태 요약 컴포넌트
const RealtimeStatusSummary: React.FC<{ petId: string }> = ({ petId }) => {
  const [status, setStatus] = useState({
    connected: false,
    temperature: null as number | null,
    activity: null as string | null,
    battery: null as number | null,
    lastUpdate: null as Date | null,
  });

  useEffect(() => {
    // 실시간 상태 체크
    const checkRealtimeStatus = async () => {
      try {
        const response = await fetch(`/api/sensors?petId=${petId}&limit=1`);
        const data = await response.json();
        
        if (data.success && data.data.length > 0) {
          const latest = data.data[0];
          setStatus({
            connected: true,
            temperature: parseFloat(latest.temperature),
            activity: latest.activityLevel,
            battery: parseFloat(latest.batteryLevel),
            lastUpdate: new Date(latest.timestamp),
          });
        }
      } catch (error) {
        console.error('상태 체크 실패:', error);
        setStatus(prev => ({ ...prev, connected: false }));
      }
    };

    checkRealtimeStatus();
    const interval = setInterval(checkRealtimeStatus, 30000); // 30초마다 체크

    return () => clearInterval(interval);
  }, [petId]);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 연결 상태 */}
      <div className="flex items-center space-x-2">
        {status.connected ? (
          <Wifi className="h-4 w-4 text-green-600" />
        ) : (
          <WifiOff className="h-4 w-4 text-red-600" />
        )}
        <span className={`text-sm font-medium ${status.connected ? 'text-green-600' : 'text-red-600'}`}>
          {status.connected ? '연결됨' : '오프라인'}
        </span>
      </div>

      {/* 온도 */}
      <div className="flex items-center space-x-2">
        <div className="h-4 w-4 rounded-full bg-blue-500"></div>
        <span className="text-sm">
          {status.temperature ? `${status.temperature.toFixed(1)}°C` : '--°C'}
        </span>
      </div>

      {/* 활동 */}
      <div className="flex items-center space-x-2">
        <Activity className="h-4 w-4 text-orange-600" />
        {status.activity ? (
          <Badge variant="outline" className="text-xs">
            {status.activity === 'low' && '낮음'}
            {status.activity === 'medium' && '보통'}
            {status.activity === 'high' && '높음'}
          </Badge>
        ) : (
          <span className="text-sm text-gray-400">--</span>
        )}
      </div>

      {/* 배터리 */}
      <div className="flex items-center space-x-2">
        <div className={`h-4 w-4 rounded ${status.battery && status.battery < 20 ? 'bg-red-500' : 'bg-green-500'}`}></div>
        <span className="text-sm">
          {status.battery ? `${status.battery.toFixed(0)}%` : '--%'}
        </span>
      </div>
    </div>
  );
};

// 기존 LoginPage에서 사용
// src/app/modules/components/home-contents/login/page.tsx에 추가

/*
import { RealtimeSection } from './realtime/RealtimeSection';

// LoginPage 컴포넌트 내부에 추가:
<div className="mb-6 lg:mb-8">
  <RealtimeSection pets={pets} />
</div>
*/