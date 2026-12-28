  /** Confirms, or corrects, the declared value after checking the approved identity card. */
  async confirmUserGender(adminId: string, id: string, gender: 'MALE' | 'FEMALE') {
    if (adminId === id) throw new BadRequestException('Otra cuenta administradora debe confirmar tu dato');
    return this.db.transaction(async manager => {
      const [previous] = await manager.query(`SELECT id,gender,(gender_verified_at IS NOT NULL) AS verified,
        vamos_identity_ready(id,(now() AT TIME ZONE 'America/La_Paz')::date) AS "identityVerified" FROM users WHERE id=$1 FOR UPDATE`, [id]);
      if (!previous) throw new NotFoundException('Usuario no encontrado');
      if (!previous.identityVerified) throw new BadRequestException('Primero aprueba el carnet y la selfie en Documentos');
      const [updated] = await manager.query(`WITH changed AS (UPDATE users SET gender=$2,gender_verified_at=now(),gender_verified_by=$3,updated_at=now()
        WHERE id=$1 RETURNING id,gender,true AS verified) SELECT * FROM changed`, [id, gender, adminId]);
      await this.audit(manager, adminId, 'USER_GENDER_CONFIRMED', 'USER', id, { gender: previous.gender, verified: previous.verified }, { gender, verified: true });
      await manager.query(`INSERT INTO notifications(user_id,type,title,body,data) VALUES($1,'GENDER_REVIEW','Dato de perfil confirmado',$2,$3)`,
        [id, gender === 'FEMALE' ? 'Ya puedes usar la modalidad Solo mujeres.' : 'Operaciones confirmó el dato Hombre en tu perfil.', { gender }]);
      return updated;
    });
  }
