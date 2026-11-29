/**
 * Customer & Reseller Profile Tables
 */

import { pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { resellerApprovalStatusEnum } from './enums';

export const customerProfiles = pgTable(
  'customer_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    firstName: varchar('first_name', { length: 120 }).notNull(),
    lastName: varchar('last_name', { length: 120 }).notNull(),
    defaultRecipientPhone: varchar('default_recipient_phone', { length: 20 }),
    kycTier: varchar('kyc_tier', { length: 20 }).notNull().default('TIER_1'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('customer_profiles_user_uq').on(table.userId)],
);

export const resellerProfiles = pgTable(
  'reseller_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    businessName: varchar('business_name', { length: 180 }).notNull(),
    contactName: varchar('contact_name', { length: 140 }).notNull(),
    tierCode: varchar('tier_code', { length: 32 }).notNull().default('STANDARD'),
    approvalStatus: resellerApprovalStatusEnum('approval_status').notNull().default('PENDING'),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('reseller_profiles_user_uq').on(table.userId)],
);
