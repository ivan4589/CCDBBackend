# Ejecutar desde la raíz, con Docker iniciado y NestJS detenido (también start:dev).
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $root
$server = $null
function Run-Checked([scriptblock]$Command) {
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "Comando fallido: $LASTEXITCODE" }
}
try {
  if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
    throw 'El puerto 3000 está ocupado. Detén el backend con Ctrl+C antes de ejecutar este script.'
  }

  Run-Checked { pnpm exec prisma validate --config prisma7.config.ts }
  Run-Checked { pnpm exec prisma migrate status --config prisma7.config.ts }
  Run-Checked { pnpm exec prisma generate --config prisma7.config.ts }
  Run-Checked { pnpm run build }
  Run-Checked { pnpm exec jest --runInBand }
  Run-Checked { pnpm exec jest --config ./test/jest-e2e.json --runInBand }

  Get-Content -Raw ./prisma/tests/m01-integrity.sql | docker exec -i ccdb-postgres psql -X -v ON_ERROR_STOP=1 -U ccdb_admin -d ccdb_dev
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron pruebas SQL de integridad' }

  foreach ($file in @('dist/main.js', 'dist/app.module.js', 'dist/generated/prisma/client.js')) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
      throw "Archivo de compilación ausente: $file"
    }
  }

  if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
    throw 'El puerto 3000 se ocupó durante la compilación.'
  }
  $node = (Get-Command node.exe -ErrorAction Stop).Source
  $server = Start-Process -FilePath $node -ArgumentList 'dist/main.js' -WorkingDirectory $root -NoNewWindow -PassThru
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    $server.Refresh()
    if ($server.HasExited) { throw "El backend terminó antes de estar disponible (código $($server.ExitCode))." }
    try {
      $health = Invoke-RestMethod http://127.0.0.1:3000/health -TimeoutSec 2
      if ($health.status -eq 'ok' -and $health.service -eq 'ccdb-backend') {
        $listener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
          Where-Object { $_.OwningProcess -eq $server.Id }
        if ($listener) { $ready = $true; break }
      }
    } catch {
      # El proceso aún puede estar iniciando.
    }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'El backend de prueba no respondió en el puerto 3000.' }

  $infra = $null
  for ($i=0; $i -lt 6; $i++) {
    try { $infra = Invoke-RestMethod http://127.0.0.1:3000/health/infrastructure -TimeoutSec 15; break }
    catch { if ($i -eq 5) { throw }; Start-Sleep -Seconds 2 }
  }
  if ($infra.status -ne 'ok' -or $infra.database -ne 'ok' -or $infra.mailpit -ne 'ok' -or $infra.storage -ne 'ok') {
    throw 'Infraestructura no disponible'
  }
  $swagger = Invoke-RestMethod http://127.0.0.1:3000/docs-json -TimeoutSec 15
  if ($swagger.info.title -ne 'CCDB API' -or -not $swagger.paths) { throw 'Documento OpenAPI inválido' }
  $infra | Format-Table
  Run-Checked { node ./scripts/rbac-smoke.cjs }
  Run-Checked { node ./scripts/members-smoke.cjs }
  Write-Host 'Validaciones locales de fase 5 superadas.'
} finally {
  if ($null -ne $server) {
    $server.Refresh()
    if (-not $server.HasExited) {
      $server.Kill()
      $server.WaitForExit()
    }
    $server.Dispose()
  }
  Pop-Location
}
