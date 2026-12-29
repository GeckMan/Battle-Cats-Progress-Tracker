' Task Scheduler calls this every 5 minutes. It only starts PowerShell (hidden)
' when _pending has a .patch file, so empty runs cost next to nothing.
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
pending = fso.BuildPath(fso.GetParentFolderName(fso.GetParentFolderName(dir)), "_pending")
If Not fso.FolderExists(pending) Then WScript.Quit
found = False
For Each f In fso.GetFolder(pending).Files
  If LCase(fso.GetExtensionName(f.Name)) = "patch" Then found = True
Next
If Not found Then WScript.Quit
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & dir & "\auto-apply.ps1""", 0, False
