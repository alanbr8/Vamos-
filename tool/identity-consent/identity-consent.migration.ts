import { MigrationInterface, QueryRunner } from 'typeorm';

/** Additive and repeatable: existing accounts keep their data and are never confirmed automatically. */
export const identityConsentSql = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version varchar(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_version varchar(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_consent_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS adult_declared_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender_verified_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender_verified_by uuid REFERENCES users(id);

-- Identity card and selfie approved by Operations, plus an approved profile photo.
CREATE OR REPLACE FUNCTION vamos_passenger_ready(person uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT vamos_identity_ready(person,(now() AT TIME ZONE 'America/La_Paz')::date)
 AND EXISTS(SELECT 1 FROM display_photos WHERE owner_id=person AND vehicle_id IS NULL)
$$;

-- A declared value is not enough: an administrator must confirm it against the approved identity card.
CREATE OR REPLACE FUNCTION vamos_confirmed_woman(person uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM users WHERE id=person AND gender='FEMALE' AND gender_verified_at IS NOT NULL)
 AND vamos_identity_ready(person,(now() AT TIME ZONE 'America/La_Paz')::date)
$$;

-- Route shown before a booking is accepted: up to 300 m (at most a quarter) removed from each end.
CREATE OR REPLACE FUNCTION vamos_public_route(route geography) RETURNS geography LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN ST_Length(route)>0 THEN ST_LineSubstring(route::geometry,
  LEAST(0.25,300/ST_Length(route)),1-LEAST(0.25,300/ST_Length(route)))::geography ELSE route END
$$;
`;

export class IdentityConsent1798416000000 implements MigrationInterface {
  name = 'IdentityConsent1798416000000';
  async up(runner: Pick<QueryRunner, 'query'>): Promise<void> {
    await runner.query(identityConsentSql);
  }
  async down(): Promise<void> {
    // Keep consent evidence and confirmations across code rollbacks.
  }
}
