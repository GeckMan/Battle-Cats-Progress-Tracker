' Starts auto-apply.ps1 with no window (Task Scheduler calls this, so nothing flashes on screen).
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & dir & "\auto-apply.ps1""", 0, False
