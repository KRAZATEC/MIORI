param([switch]$Live,[switch]$Upload)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
Add-Type -AssemblyName UIAutomationClient
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices; public class MioriPreviewTest { [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h,uint cmd); [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint id, IntPtr w, IntPtr l); }'
$watch=[Diagnostics.Stopwatch]::StartNew()
$p=Start-Process (Resolve-Path MIORI-0.8/MIORI.exe) -ArgumentList '--test-profile' -WindowStyle Hidden -PassThru
$filter=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty,$p.Id)
function Get-MioriTestUI {
 $wins=[System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children,$filter)
 foreach($w in $wins){if($w.Current.Name -eq 'MIORI'){$w.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)}}
}
function Find-MioriControl([string]$Label){
 $stop=[DateTime]::Now.AddSeconds(105)
 do {
  if($p.HasExited){throw 'Test process exited'}
  $item=Get-MioriTestUI | Where-Object {$_.Current.Name -eq $Label} | Select-Object -First 1
  if ($item){return $item}
  Start-Sleep -Milliseconds 850
 }while([DateTime]::Now -lt $stop)
 Get-MioriTestUI | ForEach-Object {Write-Host $_.Current.Name}
 throw "Missing $Label"
}
function Invoke-MioriControl([string]$Label) {
 Write-Host "Testing $Label"
 $item=Find-MioriControl $Label
 $pattern=$null
 if($item.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern,[ref]$pattern)){
   $pattern.Toggle()
   Start-Sleep -Milliseconds 350
   return
 }
 if(!$item.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){
    $item=Get-MioriTestUI | Where-Object {$_.Current.Name -eq $Label -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button} | Select-Object -First 1
    if(!$item){throw "Missing button $Label"}
    $pattern=$item.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
 }
 $pattern.Invoke()
 Start-Sleep -Milliseconds 250
}
try {
 Find-MioriControl 'Local mode' | Out-Null
 Write-Host "Local mode in $($watch.ElapsedMilliseconds) ms"
 Invoke-MioriControl 'Chat'
 Find-MioriControl 'Chat mode' | Out-Null
 Invoke-MioriControl 'Plan tasks'
 $box=Find-MioriControl 'Task plan'
 $box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue("Temporary plan fixture")
 Invoke-MioriControl 'Preview tasks'
 Find-MioriControl 'Approve once' | Out-Null
 Invoke-MioriControl 'Decline'
 Find-MioriControl 'Declined. No tasks added.' | Out-Null
 for($attempt=0;$attempt -lt 3;$attempt++){
    $web=Get-MioriTestUI | Where-Object {$_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Document} | Select-Object -First 1
    $close=$web.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition) | Where-Object {$_.Current.Name -eq 'Close' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button} | Select-Object -First 1
    if(!$close){break}
    $close.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    Start-Sleep -Milliseconds 900
    if(Get-MioriTestUI | Where-Object {$_.Current.Name -eq 'Companion'}){break}
 }
 if($Live){
   if(Get-MioriTestUI | Where-Object {$_.Current.Name -eq 'Find Ollama models'}){Invoke-MioriControl 'Find Ollama models'}
   $combo=Find-MioriControl 'Chat mode'
   $combo.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
   $choice=Find-MioriControl 'qwen2.5-coder:1.5b'
   $choice.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
   Start-Sleep -Milliseconds 500
   $box=Find-MioriControl 'Message Miori'
   $box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue('What is 13 plus 9? Reply with only the number.')
   Invoke-MioriControl 'Send message'
   Find-MioriControl '22' | Out-Null
   Write-Host 'Packaged Ollama response passed'
   $combo=Find-MioriControl 'Chat mode'
   $combo.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
   $offline=Find-MioriControl 'Local commands'
   $offline.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
 }
 Invoke-MioriControl 'Companion'
 Find-MioriControl 'Character Studio' | Out-Null
 Find-MioriControl 'Connect model' | Out-Null
 Invoke-MioriControl 'Rig'
 Invoke-MioriControl 'Speaking'
 $toggle=Find-MioriControl 'Show on desktop'
 $toggle.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle()
 Invoke-MioriControl 'Save changes'
 $until=[datetime]::Now.AddSeconds(60)
 do {
   Start-Sleep -Milliseconds 700
   $windows=[System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children,$filter)
   $avatar=$windows | Where-Object {$_.Current.Name -eq 'Miori companion'} | Select-Object -First 1
   if($avatar){$button=$avatar.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition) | Where-Object {$_.Current.Name -eq 'Open chat'} | Select-Object -First 1}
 }while(!$button -and [datetime]::Now -lt $until)
 if(!$button){throw 'Avatar missing'}
 Invoke-MioriControl 'Full body'
 Invoke-MioriControl 'Sit'
 Invoke-MioriControl 'Sleep'
 Invoke-MioriControl 'Roam'
 $origin=$avatar.Current.BoundingRectangle.Left
 $limit=[datetime]::Now.AddSeconds(10)
 do {
   Start-Sleep -Milliseconds 350
   $delta=[Math]::Abs($avatar.Current.BoundingRectangle.Left-$origin)
 }while($delta -lt 12 -and [datetime]::Now -lt $limit)
 Invoke-MioriControl 'Stay'
 if($delta -lt 12){throw 'Pet did not walk. Check reduced motion or pointer hover.'}
 Write-Host "Pet walked $delta pixels"

 $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
 $until=[datetime]::Now.AddSeconds(45)
 do {
  Start-Sleep -Milliseconds 750
  $windows=[System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children,$filter)
  $chatWindow=$windows | Where-Object {$_.Current.Name -eq 'Chat with Miori'} | Select-Object -First 1
 }while(!$chatWindow -and [datetime]::Now -lt $until)
 if(!$chatWindow){throw 'Chat window missing'}
 function Find-QuickControl([string]$Name){
   $until=[datetime]::Now.AddSeconds(25)
   do{
     $items=$chatWindow.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
     $control=$items | Where-Object {$_.Current.Name -eq $Name} | Select-Object -First 1
     if($control){return $control}
     Start-Sleep -Milliseconds 250
   }while([datetime]::Now -lt $until)
   throw "Missing quick chat control $Name"
 }
 function Invoke-QuickButton([string]$Name){
   $ctrl=Find-QuickControl $Name
   Write-Host "Quick action $Name"
   $pattern=$null
   if($ctrl.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){$pattern.Invoke()}
   elseif($ctrl.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern,[ref]$pattern)){$pattern.Expand()}
   elseif($ctrl.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern,[ref]$pattern)){$pattern.Toggle()}
   else{throw "No accessible button action for $Name"}
   Start-Sleep -Milliseconds 1000
 }
 $edit=Find-QuickControl 'Message Miori'
 $size=$chatWindow.Current.BoundingRectangle
 Write-Host "Quick bar $($size.Width) by $($size.Height) pixels"
 if($size.Height -gt $size.Width*.19){throw "Unexpected full size chat"}
 Invoke-QuickButton 'Add attachment or action'
 Find-QuickControl 'Attach file' | Out-Null
 Find-QuickControl 'Inbox' | Out-Null
 if($chatWindow.Current.BoundingRectangle.Height -le $size.Height){throw 'Menu did not expand'}
 Invoke-QuickButton 'Task'
 $edit=Find-QuickControl 'Message Miori'
 $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue("list today")
 Invoke-QuickButton 'Send message'
 Find-QuickControl 'Hide reply' | Out-Null
 Invoke-QuickButton 'Hide reply'
 if($chatWindow.Current.BoundingRectangle.Height -gt $size.Height+3){throw 'Reply did not fold'}
 if($Upload){
   $attachment=(Resolve-Path 'apps/desktop/src-tauri/target/quick-test.pdf').Path
   Invoke-QuickButton 'Add attachment or action'
   Add-Type -AssemblyName System.Windows.Forms
   $attach=Find-QuickControl 'Attach file'
   $attach.SetFocus()
   Start-Sleep -Milliseconds 250
   if(!$attach.Current.HasKeyboardFocus){throw 'Attach button not focused'}
   [System.Windows.Forms.SendKeys]::SendWait(' ')
   Start-Sleep -Milliseconds 900
   $allowed=@($p.Id)
   $webviews=Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -Property ProcessId,ParentProcessId
   for($level=0;$level -lt 3;$level++){
     $allowed+=@($webviews | Where-Object {$_.ParentProcessId -in $allowed} | Select-Object -ExpandProperty ProcessId)
   }
   $stop=[DateTime]::Now.AddSeconds(20)
   $dlg=$null
   do{
     $windowsInChat=$chatWindow.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
     $dlg=$windowsInChat|Where-Object {$_.Current.ClassName -eq '#32770' -or $_.Current.ControlType -eq [Windows.Automation.ControlType]::Window}|Select-Object -First 1
     if($dlg){Write-Host 'Found nested modal dialog';break}
     $children=[Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Children,[Windows.Automation.Condition]::TrueCondition)
     foreach($candidate in $children){
       if($candidate.Current.ClassName -ne '#32770'){continue}
       $owner=[MioriPreviewTest]::GetWindow([IntPtr]$candidate.Current.NativeWindowHandle,4)
       if($owner -eq [IntPtr]$chatWindow.Current.NativeWindowHandle -or $candidate.Current.ProcessId -in $allowed){$dlg=$candidate;break}
     }
     if(!$dlg){Start-Sleep -Milliseconds 300}
   }while(!$dlg -and [DateTime]::Now -lt $stop)
   if(!$dlg){
     $windowsInChat | Group-Object {$_.Current.ClassName} | ForEach-Object {Write-Host "Test control" $_.Name $_.Count}
     $children | Where-Object {$_.Current.ProcessId -in $allowed} | ForEach-Object {Write-Host "Fixture window class" $_.Current.ClassName}
     throw 'No owned picker'
   }
   $controls=$dlg.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
   $field=$controls | Where-Object {$_.Current.AutomationId -eq '1148' -or ($_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit -and $_.Current.Name -like 'File name*')} | Select-Object -Last 1
   $open=$controls | Where-Object {$_.Current.AutomationId -eq '1' -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button} |Select-Object -First 1
   if(!$field -or !$open){throw 'Missing upload controls'}
   $field.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue($attachment)
   $open.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
   Invoke-QuickButton 'Next PDF page'
   Find-QuickControl 'Previous PDF page' | Out-Null
   Invoke-QuickButton 'Remove attachment'
   Write-Host 'Local PDF picker, second page and removal passed'
 }
 Invoke-QuickButton 'Close quick chat'
 Write-Host 'Full body pet, quick menu, local chat and collapse passed'
 Invoke-MioriControl 'Calendar'
 Find-MioriControl 'Plan week' | Out-Null
 Find-MioriControl 'Calendar exchange' | Out-Null
 Invoke-MioriControl 'Settings'
 Find-MioriControl 'Local recovery' | Out-Null
 if($Live){
   Invoke-MioriControl 'Test notification'
   Find-MioriControl 'Windows confirmed the notification appeared.' | Out-Null
   Write-Host 'Packaged Windows alert shown'
 }
 Invoke-MioriControl 'Create snapshot'
 Find-MioriControl 'Restore' | Out-Null
 Invoke-MioriControl 'Mission Control'
 Find-MioriControl 'Assignment inbox' | Out-Null
 Find-MioriControl 'Activity' | Out-Null
 Find-MioriControl 'Connected workflows' | Out-Null
 Invoke-MioriControl 'Today'
 $p.Refresh()
 $cpu=$p.CPU
 Start-Sleep -Seconds 8
 $p.Refresh()
 Write-Host "8 second shell-only idle sample, CPU seconds $($p.CPU-$cpu), working set $($p.WorkingSet64)"
} finally {
 $p.Refresh()
 if(!$p.HasExited -and $p.MainWindowHandle -ne 0){[MioriPreviewTest]::PostMessage($p.MainWindowHandle,0x0012,[IntPtr]::Zero,[IntPtr]::Zero) | Out-Null}
}



