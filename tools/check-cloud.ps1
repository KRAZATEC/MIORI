$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName System.Drawing
$helper=(Resolve-Path "$PSScriptRoot/../apps/desktop/src-tauri/target/debug/miori-native.exe").Path
'' | & $helper cloud-test
if($LASTEXITCODE){throw 'Stream parser regression'}
foreach($alias in '@vision','@groq','@nemotron','@ultra'){
 $info=[System.Diagnostics.ProcessStartInfo]::new($helper,"cloud $PID")
 $info.UseShellExecute=$false
 $info.CreateNoWindow=$true
 $info.RedirectStandardInput=$true
 $info.RedirectStandardOutput=$true
 $info.EnvironmentVariables.Remove('GROQ_API_KEY')
 $info.EnvironmentVariables.Remove('OPENROUTER_API_KEY')
 $child=[Diagnostics.Process]::Start($info)
 try{
   $data=@{model=$alias;messages=@(@{role='user';content='Synthetic review example'})}
   if($alias -eq '@vision'){
    $canvas=[System.Drawing.Bitmap]::new(24,24);$memory=[System.IO.MemoryStream]::new();$canvas.Save($memory,[System.Drawing.Imaging.ImageFormat]::Jpeg);$data.jpeg=[Convert]::ToBase64String($memory.ToArray());$memory.Dispose();$canvas.Dispose()
   }
   $child.StandardInput.Write(($data | ConvertTo-Json -Depth 5 -Compress))
   $child.StandardInput.Close()
   $filter=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ProcessIdProperty,$child.Id)
   $deadline=[datetime]::Now.AddSeconds(20)
   do{
    Start-Sleep -Milliseconds 250
    $window=[Windows.Automation.AutomationElement]::RootElement.FindFirst([Windows.Automation.TreeScope]::Children,$filter)
   }while(!$window -and !$child.HasExited -and [datetime]::Now -lt $deadline)
   $provider=if($alias -eq '@groq'){'Groq'}else{'OpenRouter'}
   if(!$window -or $window.Current.Name -notlike "*$provider*"){throw 'Provider confirmation missing'}
   Start-Sleep -Milliseconds 350
   $controls=$window.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
   if(!($controls | Where-Object {$_.Current.IsPassword})){throw 'Key input must be masked'}
   $cancel=$controls | Where-Object {$_.Current.Name -eq 'Cancel'} | Select-Object -First 1
   $cancel.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
   if(!$child.WaitForExit(7000) -or $child.ExitCode -ne 10 -or $child.StandardOutput.ReadToEnd()){throw 'Sensitive output or cancellation failure'}
   Write-Host "Verified $alias review, masked key field and cancellation"
 }finally{if(!$child.HasExited){$child.Kill()};$child.Dispose()}
}
