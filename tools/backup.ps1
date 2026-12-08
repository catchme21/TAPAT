# Backs up the database and the uploaded files into the backups folder (not tracked by git).
# Usage, from the TAPAT folder: powershell -ExecutionPolicy Bypass -File tools\backup.ps1
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
New-Item -ItemType Directory -Force backups | Out-Null
Push-Location tapat-back-end
docker compose exec -T postgres sh -c "pg_dump -U tapat -Fc tapat_test > /tmp/tapat.dump"
docker compose cp postgres:/tmp/tapat.dump "..\backups\tapat-$stamp.dump"
if (Test-Path uploads) { Compress-Archive -Path uploads -DestinationPath "..\backups\uploads-$stamp.zip" -Force }
Pop-Location
Get-ChildItem backups | Sort-Object LastWriteTime -Descending | Select-Object -First 4 Name, Length
