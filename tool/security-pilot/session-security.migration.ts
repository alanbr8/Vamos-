import { MigrationInterface, QueryRunner } from 'typeorm';

export class SessionSecurity1796035200000 implements MigrationInterface {
  name = 'SessionSecurity1796035200000';
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0');
  }
  async down(): Promise<void> {
    // Keep revocation state across code rollbacks.
  }
}
