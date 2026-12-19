# Ejecutar desde la raíz, con Docker y el backend iniciados.
$ErrorActionPreference = 'Stop'
function Run-Checked([scriptblock]$Command) {
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "Comando fallido: $LASTEXITCODE" }
}
Run-Checked { pnpm exec prisma validate --config prisma7.config.ts }
Run-Checked { pnpm run build }
Run-Checked { pnpm exec jest --runInBand }
Run-Checked { pnpm exec jest --config ./test/jest-e2e.json --runInBand }
$health = Invoke-RestMethod http://127.0.0.1:3000/health
if ($health.status -ne 'ok') { throw 'Backend no disponible' }
$infra = Invoke-RestMethod http://127.0.0.1:3000/health/infrastructure
if ($infra.status -ne 'ok') { throw 'Infraestructura no disponible' }
$swagger = Invoke-RestMethod http://127.0.0.1:3000/docs-json
if ($swagger.info.title -ne 'CCDB API' -or -not $swagger.paths) {
  throw 'Documento OpenAPI inválido'
}
$infra | Format-Table
Write-Host 'Validaciones de fase 1 superadas. OpenAPI verificado; revisar interfaz Mailpit manualmente.'
