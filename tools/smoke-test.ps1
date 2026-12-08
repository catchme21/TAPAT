# Checks the role rules against a running TAPAT backend. It changes nothing.
# Usage: powershell -ExecutionPolicy Bypass -File tools\smoke-test.ps1
$base = Read-Host "Backend address (press Enter for http://localhost:3000)"
if (-not $base) { $base = 'http://localhost:3000' }

function Plain($s) { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)) }
function Ask($role) {
  $id = Read-Host "$role - ID (leave empty to skip this role)"
  if (-not $id) { return $null }
  $pw = Plain (Read-Host "$role - password" -AsSecureString)
  try {
    $r = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType 'application/json' -Body (@{ identifier = $id; password = $pw } | ConvertTo-Json)
    @{ Authorization = "Bearer $($r.accessToken)" }
  } catch { "Could not sign in as $role" | Write-Host -ForegroundColor Red; $null }
}

$script:fail = 0
function Check($name, $expected, $headers, $method, $path) {
  $code = 200
  try {
    $p = @{ Uri = "$base$path"; Method = $method; UseBasicParsing = $true; ErrorAction = 'Stop' }
    if ($headers) { $p.Headers = $headers }
    if ($method -ne 'Get') { $p.ContentType = 'application/json'; $p.Body = '{}' }
    $null = Invoke-WebRequest @p
  } catch { $code = [int]$_.Exception.Response.StatusCode }
  $ok = $code -eq $expected
  if (-not $ok) { $script:fail++ }
  "{0}  {1,-58} expected {2}, got {3}" -f $(if ($ok) { 'PASS' } else { 'FAIL' }), $name, $expected, $code | Write-Host -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}

$admin = Ask 'System Administrator'
$dean = Ask 'Dean'
$officer = Ask 'Officer'
$student = Ask 'Student'

Check 'No token: projects' 401 $null Get '/projects'
Check 'No token: users' 401 $null Get '/users'
if ($admin) {
  Check 'SysAdmin: list users' 200 $admin Get '/users'
  Check 'SysAdmin: security log' 200 $admin Get '/audit-logs'
  Check 'SysAdmin: projects (not allowed)' 403 $admin Get '/projects'
  Check 'SysAdmin: reports (not allowed)' 403 $admin Get '/reports/projects'
  Check 'SysAdmin: AI assistant (not allowed)' 403 $admin Get '/ai/status'
}
if ($dean) {
  Check 'Dean: projects' 200 $dean Get '/projects'
  Check 'Dean: reports' 200 $dean Get '/reports/projects'
  Check 'Dean: list users (not allowed)' 403 $dean Get '/users'
  Check 'Dean: security log (not allowed)' 403 $dean Get '/audit-logs'
  Check 'Dean: issue citation (not allowed)' 403 $dean Post '/penalties'
}
if ($officer) {
  Check 'Officer: projects' 200 $officer Get '/projects'
  Check 'Officer: review a project (not allowed)' 403 $officer Post '/projects/1/review'
  Check 'Officer: reports (not allowed)' 403 $officer Get '/reports/expenses'
  Check 'Officer: list users (not allowed)' 403 $officer Get '/users'
  Check 'Officer: set SAF (not allowed)' 403 $officer Put '/saf'
}
if ($student) {
  Check 'Student: projects' 200 $student Get '/projects'
  Check 'Student: own notifications' 200 $student Get '/notifications'
  Check 'Student: issue citation (not allowed)' 403 $student Post '/penalties'
  Check 'Student: reports (not allowed)' 403 $student Get '/reports/projects'
  Check 'Student: list users (not allowed)' 403 $student Get '/users'
  Check 'Student: security log (not allowed)' 403 $student Get '/audit-logs'
  Check 'Student: upload attendance (not allowed)' 403 $student Post '/attendance'
  Check 'Student: delete a user (not allowed)' 403 $student Post '/users/1/delete'
}
"`n$script:fail check(s) failed." | Write-Host -ForegroundColor $(if ($script:fail) { 'Red' } else { 'Green' })
