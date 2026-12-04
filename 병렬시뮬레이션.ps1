param(
  [int]$Games = 5000,
  [int]$Seed = 5000,
  [int]$Shards = 4,
  [int]$Port = 8791,
  [int]$TimeoutMinutes = 40,
  [string]$NoFighter = '',
  [string]$Hidden = ''
)
# -Hidden gerrard 처럼 주면 테스트 서버 전용(숨김) 캐릭터도 섞어 돌린다(주소에 &hidden= 을 붙임).
# 30번 아레나 시뮬레이션을 크롬 창 여러 개(headless)에 나눠 돌린다. 판마다 시드가 정해져 있어 한 번에 돌린 결과와 같다.
# 로컬 서버(.claude/serve.ps1, 포트 $Port)가 켜져 있어야 하고, 조각 결과는 sim-reports/ 에 저장된다.
# 다 끝나면 브라우저에서 TB_SIM.loadShards($Shards, $Games, $Seed) 로 합쳐 TB_SIM.saveReport(...) 한다.
$chrome = @('C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe', 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 'C:\Program Files\Microsoft\Edge\Application\msedge.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { Write-Error '크롬 또는 엣지를 찾지 못했어요.'; exit 1 }
# 조각 하나가 코어 1개 남짓을 쓰므로 물리 코어 수까지만 띄운다(넘치면 컴퓨터 전체가 멈춘 듯 느려진다).
$cores = (Get-CimInstance Win32_Processor | Measure-Object NumberOfCores -Sum).Sum
$maxShards = [Math]::Max(1, $cores)
if ($Shards -gt $maxShards) { Write-Warning "조각 $Shards 개는 이 컴퓨터(물리 코어 $cores)에 너무 많아 $maxShards 개로 줄여요."; $Shards = $maxShards }
# 서버가 꺼져 있으면 크롬이 빈 화면으로 기다리기만 하므로 먼저 확인한다.
try { Invoke-WebRequest "http://localhost:$Port/30.team-battle-arena.html" -UseBasicParsing -TimeoutSec 5 | Out-Null }
catch { Write-Error "http://localhost:$Port 에 서버가 없어요. 먼저 .claude/serve.ps1 (또는 미리보기 static) 을 켜 주세요."; exit 1 }
$dir = Join-Path $PSScriptRoot 'sim-reports'
New-Item -ItemType Directory -Force $dir | Out-Null
$names = 0..($Shards - 1) | ForEach-Object { "sim-shard-$Games-$Seed-$Shards-$_.html" }
$names | ForEach-Object { Remove-Item (Join-Path $dir $_) -ErrorAction SilentlyContinue }
$profiles = Join-Path $env:TEMP 'tb-sim-profiles'
$procs = @()
$started = Get-Date
for ($i = 0; $i -lt $Shards; $i++) {
  $url = "http://localhost:$Port/30.team-battle-arena.html?c=test&sim&shard=$i/$Shards&games=$Games&seed=$Seed&upload=1&nofighter=$NoFighter&hidden=$Hidden"
  $procs += Start-Process $chrome -PassThru -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', "--user-data-dir=$profiles\$i", $url)
}
$deadline = $started.AddMinutes($TimeoutMinutes)
while ((Get-Date) -lt $deadline) {
  $ready = @($names | Where-Object { Test-Path (Join-Path $dir $_) }).Count
  if ($ready -eq $Shards) { break }
  Start-Sleep -Seconds 3
}
Start-Sleep -Seconds 2
$procs | ForEach-Object { & taskkill.exe /PID $_.Id /T /F | Out-Null }
Remove-Item $profiles -Recurse -Force -ErrorAction SilentlyContinue
$ready = @($names | Where-Object { Test-Path (Join-Path $dir $_) }).Count
$seconds = [int]((Get-Date) - $started).TotalSeconds
if ($ready -ne $Shards) { Write-Error "조각 $ready/$Shards 개만 끝났어요(${seconds}초)."; exit 1 }
Write-Output "조각 $Shards 개 완료(${seconds}초): sim-reports/sim-shard-$Games-$Seed-$Shards-*.html"
