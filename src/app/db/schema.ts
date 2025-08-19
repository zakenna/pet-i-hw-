// 🔧 빌드 문제점 수정 및 완벽한 타입 안전성 보장

// ====================================================================
// 1. src/app/db/schema.ts - 완벽한 스키마 정의
// ====================================================================

import { pgTable, text, integer, timestamp, boolean, decimal, uuid, jsonb, pgEnum } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 기존 Enums
export const petTypeEnum = pgEnum('pet_type', ['dog', 'cat', 'bird', 'rabbit', 'hamster', 'fish', 'reptile', 'other']);
export const activityTypeEnum = pgEnum('activity_type', ['walk', 'play', 'sleep', 'eat', 'exercise', 'rest']);
export const healthStatusEnum = pgEnum('health_status', ['excellent', 'good', 'normal', 'warning', 'critical']);
export const notificationTypeEnum = pgEnum('notification_type', ['meal', 'walk', 'medicine', 'checkup', 'grooming', 'reminder']);

// 🆕 새로운 Enums
export const activityLevelEnum = pgEnum('activity_level', ['low', 'medium', 'high']);
export const alertTypeEnum = pgEnum('alert_type', ['temperature', 'activity', 'location', 'emergency', 'battery', 'device']);
export const alertSeverityEnum = pgEnum('alert_severity', ['low', 'medium', 'high', 'critical']);

// 기존 테이블들 (변경 없음)
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  clerkId: text('clerk_id').notNull().unique(),
  email: text('email').notNull().unique(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  profileImage: text('profile_image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pets = pgTable('pets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  type: petTypeEnum('type').notNull(),
  breed: text('breed'),
  gender: text('gender'),
  birthDate: timestamp('birth_date'),
  weight: text('weight'), // 기존과 동일하게 text로 유지
  color: text('color'),
  microchipId: text('microchip_id'),
  profileImage: text('profile_image'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 🆕 센서 데이터 테이블
export const sensorData = pgTable('sensor_data', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  
  // 환경 센서 데이터
  temperature: decimal('temperature', { precision: 5, scale: 2 }),
  humidity: decimal('humidity', { precision: 5, scale: 2 }),
  
  // 가속도계 데이터 (정밀도 높임)
  accelerometerX: decimal('accelerometer_x', { precision: 10, scale: 6 }),
  accelerometerY: decimal('accelerometer_y', { precision: 10, scale: 6 }),
  accelerometerZ: decimal('accelerometer_z', { precision: 10, scale: 6 }),
  
  // 자이로스코프 데이터
  gyroscopeX: decimal('gyroscope_x', { precision: 10, scale: 6 }),
  gyroscopeY: decimal('gyroscope_y', { precision: 10, scale: 6 }),
  gyroscopeZ: decimal('gyroscope_z', { precision: 10, scale: 6 }),
  
  // 활동 지표
  stepCount: integer('step_count').default(0).notNull(),
  activityLevel: activityLevelEnum('activity_level').default('low').notNull(),
  
  // 디바이스 메타데이터
  deviceId: text('device_id').notNull(),
  batteryLevel: decimal('battery_level', { precision: 5, scale: 2 }),
  signalStrength: integer('signal_strength'),
  
  // 타임스탬프
  timestamp: timestamp('timestamp').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 🆕 실시간 알림 테이블
export const realTimeAlerts = pgTable('realtime_alerts', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  alertType: alertTypeEnum('alert_type').notNull(),
  severity: alertSeverityEnum('severity').notNull(),
  message: text('message').notNull(),
  triggeredValue: text('triggered_value'),
  isResolved: boolean('is_resolved').default(false).notNull(),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 기존 테이블들 (변경 없음)
export const voiceCommands = pgTable('voice_commands', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  command: text('command').notNull(),
  audioUrl: text('audio_url'),
  description: text('description'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const activityRecords = pgTable('activity_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  date: timestamp('date').notNull(),
  steps: integer('steps').default(0),
  activeMinutes: integer('active_minutes').default(0),
  sleepMinutes: integer('sleep_minutes').default(0),
  calories: integer('calories').default(0),
  distance: decimal('distance', { precision: 8, scale: 2 }).default('0'),
  activityType: activityTypeEnum('activity_type'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const healthRecords = pgTable('health_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  recordDate: timestamp('record_date').notNull(),
  temperature: decimal('temperature', { precision: 4, scale: 1 }),
  heartRate: integer('heart_rate'),
  weight: decimal('weight', { precision: 5, scale: 2 }),
  bloodPressure: text('blood_pressure'),
  status: healthStatusEnum('status').default('normal').notNull(),
  symptoms: text('symptoms'),
  medications: jsonb('medications'),
  vetNotes: text('vet_notes'),
  nextCheckup: timestamp('next_checkup'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const locationRecords = pgTable('location_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  latitude: decimal('latitude', { precision: 10, scale: 8 }).notNull(),
  longitude: decimal('longitude', { precision: 11, scale: 8 }).notNull(),
  altitude: decimal('altitude', { precision: 8, scale: 2 }),
  accuracy: decimal('accuracy', { precision: 6, scale: 2 }),
  address: text('address'),
  placeName: text('place_name'),
  recordedAt: timestamp('recorded_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }),
  type: notificationTypeEnum('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  scheduledAt: timestamp('scheduled_at'),
  sentAt: timestamp('sent_at'),
  isRead: boolean('is_read').default(false).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const vaccinations = pgTable('vaccinations', {
  id: uuid('id').primaryKey().defaultRandom(),
  petId: uuid('pet_id').references(() => pets.id, { onDelete: 'cascade' }).notNull(),
  vaccineName: text('vaccine_name').notNull(),
  vaccinationDate: timestamp('vaccination_date').notNull(),
  nextDueDate: timestamp('next_due_date'),
  veterinarian: text('veterinarian'),
  clinic: text('clinic'),
  batchNumber: text('batch_number'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations 정의 (기존 + 새로운)
export const usersRelations = relations(users, ({ many }) => ({
  pets: many(pets),
  notifications: many(notifications),
}));

export const petsRelations = relations(pets, ({ one, many }) => ({
  user: one(users, {
    fields: [pets.userId],
    references: [users.id],
  }),
  voiceCommands: many(voiceCommands),
  activityRecords: many(activityRecords),
  healthRecords: many(healthRecords),
  locationRecords: many(locationRecords),
  notifications: many(notifications),
  vaccinations: many(vaccinations),
  sensorData: many(sensorData), // 🆕
  realTimeAlerts: many(realTimeAlerts), // 🆕
}));

// 🆕 새로운 Relations
export const sensorDataRelations = relations(sensorData, ({ one }) => ({
  pet: one(pets, {
    fields: [sensorData.petId],
    references: [pets.id],
  }),
}));

export const realTimeAlertsRelations = relations(realTimeAlerts, ({ one }) => ({
  pet: one(pets, {
    fields: [realTimeAlerts.petId],
    references: [pets.id],
  }),
}));

// 기존 Relations (변경 없음)
export const voiceCommandsRelations = relations(voiceCommands, ({ one }) => ({
  pet: one(pets, {
    fields: [voiceCommands.petId],
    references: [pets.id],
  }),
}));

export const activityRecordsRelations = relations(activityRecords, ({ one }) => ({
  pet: one(pets, {
    fields: [activityRecords.petId],
    references: [pets.id],
  }),
}));

export const healthRecordsRelations = relations(healthRecords, ({ one }) => ({
  pet: one(pets, {
    fields: [healthRecords.petId],
    references: [pets.id],
  }),
}));

export const locationRecordsRelations = relations(locationRecords, ({ one }) => ({
  pet: one(pets, {
    fields: [locationRecords.petId],
    references: [pets.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
  pet: one(pets, {
    fields: [notifications.petId],
    references: [pets.id],
  }),
}));

export const vaccinationsRelations = relations(vaccinations, ({ one }) => ({
  pet: one(pets, {
    fields: [vaccinations.petId],
    references: [pets.id],
  }),
}));

// 🆕 타입 정의 (TypeScript 타입 안전성 보장)
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Pet = typeof pets.$inferSelect;
export type NewPet = typeof pets.$inferInsert;

export type SensorData = typeof sensorData.$inferSelect;
export type NewSensorData = typeof sensorData.$inferInsert;

export type RealTimeAlert = typeof realTimeAlerts.$inferSelect;
export type NewRealTimeAlert = typeof realTimeAlerts.$inferInsert;

export type VoiceCommand = typeof voiceCommands.$inferSelect;
export type NewVoiceCommand = typeof voiceCommands.$inferInsert;

export type ActivityRecord = typeof activityRecords.$inferSelect;
export type NewActivityRecord = typeof activityRecords.$inferInsert;

export type HealthRecord = typeof healthRecords.$inferSelect;
export type NewHealthRecord = typeof healthRecords.$inferInsert;

export type LocationRecord = typeof locationRecords.$inferSelect;
export type NewLocationRecord = typeof locationRecords.$inferInsert;

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

export type Vaccination = typeof vaccinations.$inferSelect;
export type NewVaccination = typeof vaccinations.$inferInsert;