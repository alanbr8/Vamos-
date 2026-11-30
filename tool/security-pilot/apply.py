"""Apply pilot security controls after the existing feature overlays."""
from pathlib import Path
import shutil
import sys

root=Path(sys.argv[1]);source=Path(__file__).resolve().parent;backend=root/'backend';src=backend/'src'

def edit(path,old,new):
    text=path.read_text()
    if new in text:return
    if old not in text:raise SystemExit(f'Missing security patch anchor: {path.name}: {old[:70]}')
    path.write_text(text.replace(old,new,1))

for name in ['jwt-auth.guard.ts','session-security.migration.ts','auth-throttle.ts','security-pilot.spec.ts']:
    shutil.copyfile(source/name,src/name)
for name in ['package.json','package-lock.json']:shutil.copyfile(source/name,backend/name)
shutil.copyfile(source/'integration.cjs',backend/'test/security-pilot.cjs')

module=src/'app.module.ts'
edit(module,"import { Module }", "import { SessionSecurity1796035200000 } from './session-security.migration';\nimport { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';\nimport { accountTracker } from './auth-throttle';\nimport { Module }")
edit(module,'    ConfigModule.forRoot({ isGlobal: true }),',"""    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      { name: 'ip', ttl: 60000, limit: 60 },
      { name: 'account', ttl: 60000, limit: 8, getTracker: accountTracker },
    ]),""")
edit(module,'migrations: [WomenMode1795737600000]', 'migrations: [WomenMode1795737600000, SessionSecurity1796035200000]')
edit(module,'  providers: [','  providers: [ThrottlerGuard, ')

auth=src/'auth.service.ts'
edit(auth,'this.jwt.signAsync({ sub: user.id })','this.jwt.signAsync({ sub: user.id, sv: 0 })')
edit(auth,'this.jwt.signAsync({ sub: user.id })',"this.jwt.signAsync({ sub: user.id, sv: Number(user.session_version ?? 0) }, user.role === 'ADMIN' ? { expiresIn: '30m' } : {})")
edit(auth,'UPDATE users SET password_hash=$2,updated_at=now()', 'UPDATE users SET password_hash=$2,session_version=session_version+1,updated_at=now()')
edit(src/'admin.service.ts','UPDATE users SET status=$2,updated_at=now()', 'UPDATE users SET status=$2,session_version=session_version+1,updated_at=now()')

controller=src/'api.controller.ts'
edit(controller,"import { Body,", "import { Throttle, ThrottlerGuard } from '@nestjs/throttler';\nimport { Body,")
edit(controller,"return { status: 'ok', service: 'vamos-api' };", "return { status: 'ok', service: 'vamos-api', version: '1.10.2' };")
for route,ip,account,ttl in [('register',30,3,900000),('login',60,8,60000),('forgot-password',20,3,900000),('reset-password',30,15,60000)]:
    edit(controller,f"  @Post('auth/{route}')",f"  @UseGuards(ThrottlerGuard) @Throttle({{ ip: {{ limit: {ip}, ttl: 60000 }}, account: {{ limit: {account}, ttl: {ttl} }} }}) @Post('auth/{route}')")

# The encounter-routing suite isolates booking routing from authentication.
routing_test=src/'encounter-routing.spec.ts'
edit(routing_test,"import { Test }", "import { ThrottlerGuard } from '@nestjs/throttler';\nimport { Test }")
edit(routing_test,'    ]}).overrideGuard(JwtAuthGuard)', '    ]}).overrideGuard(ThrottlerGuard).useValue({canActivate:()=>true}).overrideGuard(JwtAuthGuard)')

main=src/'main.ts'
edit(main,"  app.useBodyParser('json', { limit: '2mb' });", "  app.useBodyParser('json', { limit: '2mb', inflate: false });\n  // Render is the only public ingress. Never trust a caller-supplied first XFF entry.\n  app.set('trust proxy', process.env.RENDER === 'true' ? 1 : false);")

communities=src/'communities.service.ts'
# Scope this edit to the community trip listing; other membership queries stay intact.
text=communities.read_text();start=text.index(' async trips(user:');before=text[:start];tail=text[start:]
if 'AS "womenOnly"' not in tail:
    tail=tail.replace('SELECT t.id,t.origin_label', 'SELECT t.id,(t.preferences->>\'womenOnly\'=\'true\') AS "womenOnly",t.origin_label',1)
    anchor="AND vamos_community_access(t.community_id,$2) ORDER BY"
    if anchor not in tail:raise SystemExit('Missing community visibility anchor')
    tail=tail.replace(anchor,"AND vamos_community_access(t.community_id,$2) AND (COALESCE(t.preferences->>'womenOnly','false')<>'true' OR (u.gender='FEMALE' AND EXISTS(SELECT 1 FROM users viewer WHERE viewer.id=$2 AND viewer.gender='FEMALE'))) ORDER BY",1)
    communities.write_text(before+tail)

admin=root/'admin/app.js'
edit(admin,"function csvCell(value){return `\"${String(value??'').replaceAll('\"','\"\"')}\"`}","""function csvCell(value){const text=String(value??'');const safe=/^[\\s\\u0000-\\u001f]*[=+@\\-＝＋＠－]/u.test(text)?'\\t'+text:text;return `"${safe.replaceAll('"','""')}"`}""")

sql="\nALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;\n"
init=root/'database/init.sql'
if 'ADD COLUMN IF NOT EXISTS session_version' not in init.read_text():
    with init.open('a') as stream:stream.write(sql)
