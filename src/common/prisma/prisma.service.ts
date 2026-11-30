import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
    await this.ensureSchemaColumns();
    await this.syncDatabaseSequences();
  }

  /**
   * Ensures all newly added columns/tables exist in PostgreSQL before any query runs.
   * IMPORTANT: Each statement MUST be a single $executeRawUnsafe call because PostgreSQL
   * prepared statements reject multi-statement strings.
   */
  async ensureSchemaColumns() {
    const statements = [
      `ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "bagsAssigned" INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "bagNotes" TEXT`,
      `ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "subtitle" TEXT`,
      `CREATE TABLE IF NOT EXISTS "legal_contents" (
        "id" SERIAL NOT NULL,
        "key" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "content" TEXT NOT NULL,
        "createdDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "legal_contents_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "legal_contents_key_key" ON "legal_contents"("key")`,
    ];

    for (const sql of statements) {
      try {
        await this.$executeRawUnsafe(sql);
      } catch (err: any) {
        console.warn(`[PrismaService] Schema check warning: ${err?.message}`);
      }
    }
    console.log('[PrismaService] Schema columns verified successfully.');
  }

  async syncDatabaseSequences() {
    const tableNames = [
      'orders',
      'order_items',
      'order_status_history',
      'notifications',
      'customers',
      'branches',
      'addresses',
      'services',
      'products',
      'service_prices',
      'laundry_shops',
      'payments',
      'deliveries',
      'pickup_requests',
      'coupons',
      'time_slots',
      'referrals',
      'banners',
      'employees',
    ];

    for (const table of tableNames) {
      try {
        await this.$executeRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT max(id) FROM "${table}"), 1)) FROM "${table}";`
        );
      } catch (err: any) {
        console.warn(`[PrismaService] Sequence reset warning for table ${table}: ${err?.message}`);
      }
    }
    console.log('[PrismaService] PostgreSQL sequences synchronized successfully.');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
