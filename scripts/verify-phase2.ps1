# Desde raíz, PostgreSQL y backend de esta rama iniciados.
$ErrorActionPreference = 'Stop'
function Run-Checked([scriptblock]$Command) {
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "Comando fallido: $LASTEXITCODE" }
}
Run-Checked { pnpm exec prisma validate --config prisma7.config.ts }
Run-Checked { pnpm exec prisma migrate status --config prisma7.config.ts }
Run-Checked { pnpm exec prisma generate --config prisma7.config.ts }
Run-Checked { pnpm run build }
Run-Checked { pnpm exec jest --runInBand }
Run-Checked { pnpm exec jest --config ./test/jest-e2e.json --runInBand }
Get-Content -Raw ./prisma/tests/m01-integrity.sql | docker exec -i ccdb-postgres psql -X -v ON_ERROR_STOP=1 -U ccdb_admin -d ccdb_dev
if ($LASTEXITCODE -ne 0) { throw 'Fallaron pruebas SQL de integridad' }
$infra = Invoke-RestMethod http://127.0.0.1:3000/health/infrastructure
if ($infra.status -ne 'ok') { throw 'Infraestructura no disponible' }
$infra | Format-Table
Write-Host 'Validaciones de fase 2 superadas.'
