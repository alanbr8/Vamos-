  async acceptLegal(userId: string, dto: LegalAcceptanceDto) {
    const version = acceptedLegalVersion(dto);
    if (!version) throw new BadRequestException('Completa todas las declaraciones y consentimientos obligatorios');
    // Repeating the request keeps the original acceptance date.
    await this.db.query(`UPDATE users SET terms_version=$2,terms_accepted_at=now(),privacy_version=$2,privacy_accepted_at=now(),
      location_consent_at=now(),adult_declared_at=now(),updated_at=now() WHERE id=$1 AND NOT ${legalAcceptedSql('users','$2')}`,[userId,version]);
    return { legalAccepted: true, legalVersion: version };
  }
