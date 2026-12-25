<#
.SYNOPSIS
  Sube frontend/ al bucket S3 del stack desplegado con SAM.
.EXAMPLE
  ./deploy-frontend.ps1                                  # stack arbol-secreto-dev
  ./deploy-frontend.ps1 -StackName arbol-secreto-prod
#>
param(
  [string]$StackName = 'arbol-secreto-dev',
  [string]$Region = 'us-east-2'
)

$ErrorActionPreference = 'Stop'
$frontend = Join-Path $PSScriptRoot 'frontend'

function Invoke-Aws {
  & aws @args
  if ($LASTEXITCODE -ne 0) { throw "aws $($args -join ' ') terminó con código $LASTEXITCODE" }
}

Push-Location $PSScriptRoot
# npm escribe avisos en stderr (p. ej. "caniuse-lite is outdated"); con 'Stop' PowerShell
# los trataría como error al redirigir la salida. El resultado se juzga por $LASTEXITCODE.
$ErrorActionPreference = 'Continue'
try {
  if (-not (Test-Path 'node_modules/tailwindcss') -or -not (Test-Path 'node_modules/html2pdf.js')) { npm install --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'npm install falló' } }
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Falló el build del frontend (npm run build).' }
} finally { Pop-Location; $ErrorActionPreference = 'Stop' }

$outputs = (aws cloudformation describe-stacks --stack-name $StackName --region $Region --query 'Stacks[0].Outputs' --output json) | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $outputs) { throw "No se pudo leer el stack '$StackName' en $Region." }
$bucket = ($outputs | Where-Object OutputKey -eq 'SiteBucketName').OutputValue
$siteUrl = ($outputs | Where-Object OutputKey -eq 'SiteUrl').OutputValue

# Recursos estáticos: caché corta (se pueden reemplazar sin invalidar CloudFront).
Invoke-Aws s3 sync $frontend "s3://$bucket" --delete --exclude 'index.html' --cache-control 'public, max-age=300'
# index.html se revalida siempre; además lo lee la Lambda de /t/{treeId} para las vistas previas.
Invoke-Aws s3 cp (Join-Path $frontend 'index.html') "s3://$bucket/index.html" --cache-control 'no-cache' --content-type 'text/html; charset=utf-8'

# Invalida la caché de CloudFront para que el cambio se vea de inmediato (1000 rutas/mes gratis).
$distributionId = ($outputs | Where-Object OutputKey -eq 'DistributionId').OutputValue
$paths = @('/index.html', '/') + (Get-ChildItem $frontend -File -Recurse | Where-Object Name -ne 'index.html' | ForEach-Object { '/' + $_.FullName.Substring($frontend.Length + 1).Replace('\', '/') })
Invoke-Aws cloudfront create-invalidation --distribution-id $distributionId --paths @paths --query 'Invalidation.Id' --output text

Write-Host "Listo: $siteUrl"
