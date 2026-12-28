import { BadRequestException } from '@nestjs/common';
import { Equals, IsString, MaxLength } from 'class-validator';

/** Must match LegalScreen.versionId in the app and the date published in terminos.html. */
export const LEGAL_VERSION = '2026-10-15';

export class LegalAcceptanceDto {
  @Equals(true) adultDeclaration!: boolean;
  @Equals(true) termsAccepted!: boolean;
  @Equals(true) privacyAccepted!: boolean;
  @Equals(true) locationConsent!: boolean;
  @IsString() @MaxLength(20) legalVersion!: string;
}

/**
 * Returns the accepted version, or null for apps published before consent was recorded.
 * A partial set, or one for a text that is no longer current, is never recorded.
 */
export function acceptedLegalVersion(dto: Partial<LegalAcceptanceDto>): string | null {
  const declarations = [dto.adultDeclaration, dto.termsAccepted, dto.privacyAccepted, dto.locationConsent];
  if (dto.legalVersion == null && declarations.every(value => value == null)) return null;
  if (!declarations.every(value => value === true)) {
    throw new BadRequestException('Completa todas las declaraciones y consentimientos obligatorios');
  }
  if (dto.legalVersion !== LEGAL_VERSION) {
    throw new BadRequestException('Los términos cambiaron. Actualiza la aplicación para leer y aceptar la versión vigente.');
  }
  return LEGAL_VERSION;
}

export function legalAcceptedSql(alias: string, parameter: string): string {
  return `COALESCE(${alias}.terms_version=${parameter} AND ${alias}.privacy_version=${parameter}
    AND ${alias}.terms_accepted_at IS NOT NULL AND ${alias}.privacy_accepted_at IS NOT NULL
    AND ${alias}.location_consent_at IS NOT NULL AND ${alias}.adult_declared_at IS NOT NULL,false)`;
}
