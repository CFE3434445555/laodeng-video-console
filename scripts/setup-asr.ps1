param(
  [string]$DataRoot = "",
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
if (-not $DataRoot) { $DataRoot = Join-Path $ProjectRoot '.runtime\asr' }
$DataRoot = [IO.Path]::GetFullPath($DataRoot)
$Venv = Join-Path $DataRoot 'venv'
$Python = Join-Path $Venv 'Scripts\python.exe'

function Set-EnvValue([string]$Key, [string]$Value) {
  $envFile = Join-Path $ProjectRoot '.env'
  if (-not (Test-Path $envFile)) { Copy-Item (Join-Path $ProjectRoot '.env.example') $envFile }
  $content = Get-Content $envFile -Raw
  $line = "$Key=$Value"
  if ($content -match "(?m)^$([regex]::Escape($Key))=") {
    $content = [regex]::Replace($content, "(?m)^$([regex]::Escape($Key))=.*$", $line)
  } else { $content += "`r`n$line`r`n" }
  Set-Content -LiteralPath $envFile -Value $content -Encoding utf8
}

New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
if ($Force -or -not (Test-Path $Python)) {
  $py = Get-Command py -ErrorAction SilentlyContinue
  $plain = Get-Command python -ErrorAction SilentlyContinue
  if ($py) { & $py.Source -3 -m venv $Venv }
  elseif ($plain) { & $plain.Source -m venv $Venv }
  else { throw 'Python 3.10–3.12 is required for local ASR. Install Python, then run setup-asr.ps1 again.' }
}
& $Python -m pip install --upgrade pip wheel
# Only the ASR runtime; no model weights are committed to Git. The first real
# recognition downloads official model files into MODELSCOPE_CACHE.
& $Python -m pip install 'funasr>=1.3.29' modelscope soundfile numpy

$Runner = Join-Path $ProjectRoot 'tools\asr_runner.py'
Set-EnvValue 'LAODENG_ASR_PYTHON' $Python
Set-EnvValue 'LAODENG_ASR_LAUNCHER' $Runner
Set-EnvValue 'MODELSCOPE_CACHE' (Join-Path $DataRoot 'modelscope-cache')
Set-EnvValue 'LAODENG_RUNTIME_DIR' (Join-Path $ProjectRoot '.runtime')
& $Python $Runner --self-check
Write-Host "ASR setup completed. Restart the console, then run one short recognition to download models." -ForegroundColor Green
