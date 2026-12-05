$ErrorActionPreference = "Stop"
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "MessageRoom Windows Storage Sync setup" -ForegroundColor Cyan
$Url = Read-Host "Supabase Project URL [default: https://dcjttptbuiaxkwiagjtm.supabase.co]"
if ([string]::IsNullOrWhiteSpace($Url)) { $Url = "https://dcjttptbuiaxkwiagjtm.supabase.co" }
$SecureKey = Read-Host "Supabase service_role key - input is hidden" -AsSecureString
$Ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureKey)
try { $Key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr) }
$Folder = Read-Host "Local folder [default: $env:USERPROFILE\MessageRoomFiles]"
if ([string]::IsNullOrWhiteSpace($Folder)) { $Folder = Join-Path $env:USERPROFILE "MessageRoomFiles" }
if ($Url -notmatch '^https://[^/]+$' -or [string]::IsNullOrWhiteSpace($Key)) { throw "Invalid URL or key." }
$Config = @{ supabase_url=$Url.TrimEnd("/"); service_role_key=$Key.Trim(); local_folder=$Folder } | ConvertTo-Json
$ConfigPath = Join-Path $Here "config.json"
[System.IO.File]::WriteAllText($ConfigPath,$Config,[System.Text.UTF8Encoding]::new($false))
icacls $ConfigPath /inheritance:r /grant:r "$($env:USERNAME):(R,W)" "SYSTEM:(R)" | Out-Null
New-Item -ItemType Directory -Force -Path $Folder | Out-Null
$Python = (Get-Command python.exe -ErrorAction SilentlyContinue).Source
if (-not $Python) { throw "Install Python 3 from python.org and enable Add Python to PATH." }
$Quote = [char]34
$Command = $Quote + $Python + $Quote + " " + $Quote + (Join-Path $Here "sync.py") + $Quote
schtasks.exe /Create /F /SC ONLOGON /TN "MessageRoomStorageSync" /TR $Command | Out-Null
Write-Host "Setup complete. Starting sync now..." -ForegroundColor Green
Start-Process -FilePath $Python -ArgumentList ('"' + (Join-Path $Here "sync.py") + '"') -WorkingDirectory $Here
Write-Host "Files folder: $Folder"
Write-Host "Log file: $(Join-Path $Here 'sync.log')"
