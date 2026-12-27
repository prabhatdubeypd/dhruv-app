' Starts Dhruv and opens his window. With "quiet" (Start with Windows) he only waits near the clock.
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
extra = "": If WScript.Arguments.Count > 0 Then extra = " --" & WScript.Arguments(0)
sh.Run """node_modules\electron\dist\electron.exe"" ." & extra, 1, False
