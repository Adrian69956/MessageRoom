# MessageRoom Storage Sync for Windows

This utility mirrors every Supabase Storage bucket to a folder on this Windows PC.
Supabase remains the live storage, so MessageRoom continues to work when this PC is off.
The local copy is refreshed every 60 seconds while the utility is running.

## Install
1. Install Python 3 from https://www.python.org/downloads/windows/ and enable Add Python to PATH.
2. Open Supabase Dashboard > Project Settings > API Keys (or legacy API keys).
3. Copy the service_role secret key. Never put it in GitHub, MessageRoom, or a chat.
4. Right-click setup.ps1 and choose Run with PowerShell. If blocked, run this in PowerShell in this folder:
   Set-ExecutionPolicy -Scope Process Bypass; .\setup.ps1
5. Enter the Supabase project URL, service_role key, and local folder.

Setup creates a scheduled task to start syncing at Windows sign-in and starts it immediately.
The key is stored only in local config.json. Keep this folder private.

## Notes
- Website uploads/downloads continue to use Supabase; this is a local mirror/backup.
- The first sync may take time if there are many or large files.
- Local files are not deleted when an object disappears from Supabase.
- Log: sync.log. State: state.json.
- Stop: Task Scheduler > Task Scheduler Library > MessageRoomStorageSync > End/Disable.
- Manual run: double-click start.bat.
- Remove autostart: schtasks /Delete /TN MessageRoomStorageSync /F.

## Security
The service_role key has administrative access to this Supabase project. Keep config.json private.
This utility only lists buckets and downloads objects. It never uploads, modifies, or deletes anything in Supabase.
