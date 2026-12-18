' Use the visible CMD launcher for troubleshooting.
' This file intentionally opens the visible launcher instead of hiding errors.
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
shell.Run Chr(34) & folder & "\Start SunnyOS.cmd" & Chr(34), 1, False
