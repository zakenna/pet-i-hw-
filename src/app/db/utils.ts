// ====================================================================
// 2. src/app/db/utils.ts - 완벽한 타입 안전성 및 오류 처리
// ====================================================================

import { eq, desc, and, gte, lte, sql } from 'drizzle-orm';
import { db } from './index';
import { 
  users, 
  pets, 
  activityRecords, 
  healthRecords, 
  locationRecords, 
  voiceCommands, 
  notifications,
  sensorData,
  realTimeAlerts,
  type User,
  type Pet,
  type SensorData,
  type NewSensorData,
  type RealTimeAlert,
  type NewRealTimeAlert
} from './schema';

// 기존 사용자 관련 함수들 (변경 없음)
export const userQueries = {
  async findOrCreateUser(clerkId: string, userData: {
    email: string;
    firstName?: string;
    lastName?: string;
    profileImage?: string;
  }): Promise<User> {
    try {
      const existingUser = await db.query.users.findFirst({
        where: eq(users.clerkId, clerkId),
      });

      if (existingUser) {
        return existingUser;
      }

      const [newUser] = await db.insert(users).values({
        clerkId,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        profileImage: userData.profileImage,
      }).returning();

      return newUser;
    } catch (error) {
      console.error('findOrCreateUser 오류:', error);
      throw new Error('사용자 조회/생성에 실패했습니다');
    }
  },

  async updateUser(clerkId: string, userData: Partial<typeof users.$inferInsert>): Promise<User> {
    try {
      const [updatedUser] = await db
        .update(users)
        .set({ ...userData, updatedAt: new Date() })
        .where(eq(users.clerkId, clerkId))
        .returning();

      if (!updatedUser) {
        throw new Error('사용자를 찾을 수 없습니다');
      }

      return updatedUser;
    } catch (error) {
      console.error('updateUser 오류:', error);
      throw new Error('사용자 정보 업데이트에 실패했습니다');
    }
  },

  async getUserPets(clerkId: string): Promise<Pet[]> {
    try {
      const user = await db.query.users.findFirst({
        where: eq(users.clerkId, clerkId),
        with: {
          pets: {
            where: eq(pets.isActive, true),
            orderBy: [desc(pets.createdAt)],
          },
        },
      });

      return user?.pets || [];
    } catch (error) {
      console.error('getUserPets 오류:', error);
      throw new Error('반려동물 목록 조회에 실패했습니다');
    }
  },
};

// 기존 반려동물 관련 함수들 (변경 없음)
export const petQueries = {
  async createPet(userId: string, petData: Omit<typeof pets.$inferInsert, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<Pet> {
    try {
      const [newPet] = await db.insert(pets).values({
        userId,
        ...petData,
      }).returning();

      return newPet;
    } catch (error) {
      console.error('createPet 오류:', error);
      throw new Error('반려동물 등록에 실패했습니다');
    }
  },

  async getPetWithDetails(petId: string) {
    try {
      return await db.query.pets.findFirst({
        where: eq(pets.id, petId),
        with: {
          voiceCommands: {
            where: eq(voiceCommands.isActive, true),
          },
          healthRecords: {
            orderBy: [desc(healthRecords.recordDate)],
            limit: 10,
          },
          activityRecords: {
            orderBy: [desc(activityRecords.date)],
            limit: 30,
          },
          locationRecords: {
            orderBy: [desc(locationRecords.recordedAt)],
            limit: 50,
          },
          sensorData: {
            orderBy: [desc(sensorData.timestamp)],
            limit: 100,
          },
          realTimeAlerts: {
            where: eq(realTimeAlerts.isResolved, false),
            orderBy: [desc(realTimeAlerts.createdAt)],
          },
        },
      });
    } catch (error) {
      console.error('getPetWithDetails 오류:', error);
      throw new Error('반려동물 상세 정보 조회에 실패했습니다');
    }
  },

  async updatePet(petId: string, petData: Partial<typeof pets.$inferInsert>): Promise<Pet> {
    try {
      const [updatedPet] = await db
        .update(pets)
        .set({ ...petData, updatedAt: new Date() })
        .where(eq(pets.id, petId))
        .returning();

      if (!updatedPet) {
        throw new Error('반려동물을 찾을 수 없습니다');
      }

      return updatedPet;
    } catch (error) {
      console.error('updatePet 오류:', error);
      throw new Error('반려동물 정보 업데이트에 실패했습니다');
    }
  },
};

// 🆕 센서 데이터 관련 함수들
export const sensorQueries = {
  async createSensorData(sensorDataInput: NewSensorData): Promise<SensorData> {
    try {
      const [newSensorData] = await db.insert(sensorData).values(sensorDataInput).returning();
      return newSensorData;
    } catch (error) {
      console.error('createSensorData 오류:', error);
      throw new Error('센서 데이터 저장에 실패했습니다');
    }
  },

  async getLatestSensorData(petId: string, limit: number = 1): Promise<SensorData[]> {
    try {
      return await db.query.sensorData.findMany({
        where: eq(sensorData.petId, petId),
        orderBy: [desc(sensorData.timestamp)],
        limit,
      });
    } catch (error) {
      console.error('getLatestSensorData 오류:', error);
      throw new Error('최신 센서 데이터 조회에 실패했습니다');
    }
  },

  async getSensorDataByDateRange(
    petId: string, 
    startDate: Date, 
    endDate: Date
  ): Promise<SensorData[]> {
    try {
      return await db.query.sensorData.findMany({
        where: and(
          eq(sensorData.petId, petId),
          gte(sensorData.timestamp, startDate),
          lte(sensorData.timestamp, endDate)
        ),
        orderBy: [desc(sensorData.timestamp)],
      });
    } catch (error) {
      console.error('getSensorDataByDateRange 오류:', error);
      throw new Error('기간별 센서 데이터 조회에 실패했습니다');
    }
  },

  async getSensorDataStats(petId: string, hours: number = 24) {
    try {
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      
      const stats = await db
        .select({
          avgTemperature: sql<number>`AVG(CAST(${sensorData.temperature} AS DECIMAL))`,
          avgHumidity: sql<number>`AVG(CAST(${sensorData.humidity} AS DECIMAL))`,
          totalSteps: sql<number>`MAX(${sensorData.stepCount}) - MIN(${sensorData.stepCount})`,
          dataPoints: sql<number>`COUNT(*)`,
        })
        .from(sensorData)
        .where(and(
          eq(sensorData.petId, petId),
          gte(sensorData.timestamp, since)
        ));

      return stats[0] || {
        avgTemperature: 0,
        avgHumidity: 0,
        totalSteps: 0,
        dataPoints: 0,
      };
    } catch (error) {
      console.error('getSensorDataStats 오류:', error);
      throw new Error('센서 데이터 통계 조회에 실패했습니다');
    }
  },

  async findPetByDeviceId(deviceId: string): Promise<Pet | undefined> {
    try {
      // deviceId로 펫 찾기 (microchipId와 매핑)
      return await db.query.pets.findFirst({
        where: eq(pets.microchipId, deviceId),
      });
    } catch (error) {
      console.error('findPetByDeviceId 오류:', error);
      return undefined;
    }
  },
};

// 🆕 실시간 알림 관련 함수들
export const alertQueries = {
  async createAlert(alertData: NewRealTimeAlert): Promise<RealTimeAlert> {
    try {
      const [newAlert] = await db.insert(realTimeAlerts).values(alertData).returning();
      return newAlert;
    } catch (error) {
      console.error('createAlert 오류:', error);
      throw new Error('알림 생성에 실패했습니다');
    }
  },

  async createMultipleAlerts(alertsData: NewRealTimeAlert[]): Promise<RealTimeAlert[]> {
    try {
      if (alertsData.length === 0) return [];
      return await db.insert(realTimeAlerts).values(alertsData).returning();
    } catch (error) {
      console.error('createMultipleAlerts 오류:', error);
      throw new Error('다중 알림 생성에 실패했습니다');
    }
  },

  async getUnresolvedAlerts(petId: string): Promise<RealTimeAlert[]> {
    try {
      return await db.query.realTimeAlerts.findMany({
        where: and(
          eq(realTimeAlerts.petId, petId),
          eq(realTimeAlerts.isResolved, false)
        ),
        orderBy: [desc(realTimeAlerts.createdAt)],
      });
    } catch (error) {
      console.error('getUnresolvedAlerts 오류:', error);
      throw new Error('미해결 알림 조회에 실패했습니다');
    }
  },

  async resolveAlert(alertId: string): Promise<RealTimeAlert> {
    try {
      const [resolvedAlert] = await db
        .update(realTimeAlerts)
        .set({ 
          isResolved: true, 
          resolvedAt: new Date() 
        })
        .where(eq(realTimeAlerts.id, alertId))
        .returning();

      if (!resolvedAlert) {
        throw new Error('알림을 찾을 수 없습니다');
      }

      return resolvedAlert;
    } catch (error) {
      console.error('resolveAlert 오류:', error);
      throw new Error('알림 해결 처리에 실패했습니다');
    }
  },

  async getRecentAlerts(petId: string, limit: number = 10): Promise<RealTimeAlert[]> {
    try {
      return await db.query.realTimeAlerts.findMany({
        where: eq(realTimeAlerts.petId, petId),
        orderBy: [desc(realTimeAlerts.createdAt)],
        limit,
      });
    } catch (error) {
      console.error('getRecentAlerts 오류:', error);
      throw new Error('최근 알림 조회에 실패했습니다');
    }
  },
};

// 기존 활동 기록 관련 함수들 (변경 없음)
export const activityQueries = {
  async createActivityRecord(petId: string, activityData: Omit<typeof activityRecords.$inferInsert, 'id' | 'petId' | 'createdAt' | 'updatedAt'>) {
    try {
      const [newRecord] = await db.insert(activityRecords).values({
        petId,
        ...activityData,
      }).returning();

      return newRecord;
    } catch (error) {
      console.error('createActivityRecord 오류:', error);
      throw new Error('활동 기록 생성에 실패했습니다');
    }
  },

  async getActivityByDate(petId: string, date: Date) {
    try {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      return await db.query.activityRecords.findMany({
        where: and(
          eq(activityRecords.petId, petId),
          gte(activityRecords.date, startOfDay),
          lte(activityRecords.date, endOfDay)
        ),
        orderBy: [desc(activityRecords.date)],
      });
    } catch (error) {
      console.error('getActivityByDate 오류:', error);
      throw new Error('일별 활동 기록 조회에 실패했습니다');
    }
  },

  async getWeeklyStats(petId: string, startDate: Date, endDate: Date) {
    try {
      return await db.query.activityRecords.findMany({
        where: and(
          eq(activityRecords.petId, petId),
          gte(activityRecords.date, startDate),
          lte(activityRecords.date, endDate)
        ),
        orderBy: [desc(activityRecords.date)],
      });
    } catch (error) {
      console.error('getWeeklyStats 오류:', error);
      throw new Error('주간 활동 통계 조회에 실패했습니다');
    }
  },
};

// 건강 기록 관련 함수들 (변경 없음)
export const healthQueries = {
  async createHealthRecord(petId: string, healthData: Omit<typeof healthRecords.$inferInsert, 'id' | 'petId' | 'createdAt' | 'updatedAt'>) {
    try {
      const [newRecord] = await db.insert(healthRecords).values({
        petId,
        ...healthData,
      }).returning();

      return newRecord;
    } catch (error) {
      console.error('createHealthRecord 오류:', error);
      throw new Error('건강 기록 생성에 실패했습니다');
    }
  },

  async getLatestHealthRecord(petId: string) {
    try {
      return await db.query.healthRecords.findFirst({
        where: eq(healthRecords.petId, petId),
        orderBy: [desc(healthRecords.recordDate)],
      });
    } catch (error) {
      console.error('getLatestHealthRecord 오류:', error);
      throw new Error('최신 건강 기록 조회에 실패했습니다');
    }
  },

  async getHealthHistory(petId: string, limit: number = 30) {
    try {
      return await db.query.healthRecords.findMany({
        where: eq(healthRecords.petId, petId),
        orderBy: [desc(healthRecords.recordDate)],
        limit,
      });
    } catch (error) {
      console.error('getHealthHistory 오류:', error);
      throw new Error('건강 기록 히스토리 조회에 실패했습니다');
    }
  },
};

// 위치 기록 관련 함수들 (변경 없음)
export const locationQueries = {
  async createLocationRecord(petId: string, locationData: Omit<typeof locationRecords.$inferInsert, 'id' | 'petId' | 'createdAt'>) {
    try {
      const [newRecord] = await db.insert(locationRecords).values({
        petId,
        ...locationData,
      }).returning();

      return newRecord;
    } catch (error) {
      console.error('createLocationRecord 오류:', error);
      throw new Error('위치 기록 생성에 실패했습니다');
    }
  },

  async getLatestLocation(petId: string) {
    try {
      return await db.query.locationRecords.findFirst({
        where: eq(locationRecords.petId, petId),
        orderBy: [desc(locationRecords.recordedAt)],
      });
    } catch (error) {
      console.error('getLatestLocation 오류:', error);
      throw new Error('최신 위치 조회에 실패했습니다');
    }
  },

  async getLocationHistory(petId: string, limit: number = 100) {
    try {
      return await db.query.locationRecords.findMany({
        where: eq(locationRecords.petId, petId),
        orderBy: [desc(locationRecords.recordedAt)],
        limit,
      });
    } catch (error) {
      console.error('getLocationHistory 오류:', error);
      throw new Error('위치 히스토리 조회에 실패했습니다');
    }
  },
};

// 음성 명령 관련 함수들 (변경 없음)
export const voiceQueries = {
  async createVoiceCommand(petId: string, commandData: Omit<typeof voiceCommands.$inferInsert, 'id' | 'petId' | 'createdAt' | 'updatedAt'>) {
    try {
      const [newCommand] = await db.insert(voiceCommands).values({
        petId,
        ...commandData,
      }).returning();

      return newCommand;
    } catch (error) {
      console.error('createVoiceCommand 오류:', error);
      throw new Error('음성 명령 생성에 실패했습니다');
    }
  },

  async getActiveVoiceCommands(petId: string) {
    try {
      return await db.query.voiceCommands.findMany({
        where: and(
          eq(voiceCommands.petId, petId),
          eq(voiceCommands.isActive, true)
        ),
        orderBy: [desc(voiceCommands.createdAt)],
      });
    } catch (error) {
      console.error('getActiveVoiceCommands 오류:', error);
      throw new Error('활성 음성 명령 조회에 실패했습니다');
    }
  },

  async updateVoiceCommand(commandId: string, commandData: Partial<typeof voiceCommands.$inferInsert>) {
    try {
      const [updatedCommand] = await db
        .update(voiceCommands)
        .set({ ...commandData, updatedAt: new Date() })
        .where(eq(voiceCommands.id, commandId))
        .returning();

      if (!updatedCommand) {
        throw new Error('음성 명령을 찾을 수 없습니다');
      }

      return updatedCommand;
    } catch (error) {
      console.error('updateVoiceCommand 오류:', error);
      throw new Error('음성 명령 업데이트에 실패했습니다');
    }
  },
};

// 알림 관련 함수들 (변경 없음)
export const notificationQueries = {
  async createNotification(userId: string, notificationData: Omit<typeof notifications.$inferInsert, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) {
    try {
      const [newNotification] = await db.insert(notifications).values({
        userId,
        ...notificationData,
      }).returning();

      return newNotification;
    } catch (error) {
      console.error('createNotification 오류:', error);
      throw new Error('알림 생성에 실패했습니다');
    }
  },

  async getUnreadNotifications(userId: string) {
    try {
      return await db.query.notifications.findMany({
        where: and(
          eq(notifications.userId, userId),
          eq(notifications.isRead, false),
          eq(notifications.isActive, true)
        ),
        orderBy: [desc(notifications.createdAt)],
      });
    } catch (error) {
      console.error('getUnreadNotifications 오류:', error);
      throw new Error('읽지 않은 알림 조회에 실패했습니다');
    }
  },

  async markAsRead(notificationId: string) {
    try {
      const [updatedNotification] = await db
        .update(notifications)
        .set({ isRead: true, updatedAt: new Date() })
        .where(eq(notifications.id, notificationId))
        .returning();

      if (!updatedNotification) {
        throw new Error('알림을 찾을 수 없습니다');
      }

      return updatedNotification;
    } catch (error) {
      console.error('markAsRead 오류:', error);
      throw new Error('알림 읽음 처리에 실패했습니다');
    }
  },
};