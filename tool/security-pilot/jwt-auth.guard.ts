import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { DataSource } from 'typeorm';

export type AuthRequest = Request & { userId: string };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly db: DataSource) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException();
    let payload: { sub: string; sv?: number };
    try { payload = await this.jwt.verifyAsync<{ sub: string; sv?: number }>(token); }
    catch { throw new UnauthorizedException('Tu sesión expiró. Inicia sesión de nuevo.'); }
    if (typeof payload.sub !== 'string' || (payload.sv !== undefined && (!Number.isSafeInteger(payload.sv) || payload.sv < 0))) throw new UnauthorizedException();
    const [user] = await this.db.query("SELECT id,session_version FROM users WHERE id=$1 AND status='ACTIVE'", [payload.sub]);
    // Legacy tokens map to version zero, so an upgrade does not sign everyone out.
    // A password reset or account-status change increments this value atomically.
    if (!user || Number(user.session_version ?? 0) !== (payload.sv ?? 0)) throw new UnauthorizedException('Tu sesión ya no está activa. Inicia sesión de nuevo.');
    request.userId = payload.sub;
    return true;
  }
}
