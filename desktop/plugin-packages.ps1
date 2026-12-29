# Invoked after compiling the small shell. Each assembly is loaded only if enabled.
$modules=Join-Path $work 'plugins'
$targets=[ordered]@{
    music=@('PlayerSession.cs','BackgroundPlayer.cs')
    home=@('Weather.cs')
    mail=@('/define:MAIL_PLUGIN','MailService.cs','MailFolders.cs','AuthCodes.cs')
    auth=@('AuthCodes.cs')
    share=@('/define:SHARE_PLUGIN','ShareSession.cs','RelayClient.cs','FileTransfers.cs','/resource:..\server\mobile.html,phone.html')
    search=@('ProgramIndex.cs')
    memory=@('MemoryWindow.cs','MemoryShelf.cs','/resource:memory.html,memory.html')
    translate=@('Ocr.cs','Translator.cs','SnipTranslation.cs')
    todo=@()
}
foreach($id in $targets.Keys){
    $bundle=New-Item -ItemType Directory -Force -Path (Join-Path $modules $id)
    $inputFiles=$targets[$id]
    $extra=@()
    if($inputFiles.Count){
        $extra=if($id -in @('auth','mail')){$mailRefs}else{@()}
        & $compiler @common @refs @extra /target:library /r:System.Security.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:Microsoft.CSharp.dll "/r:$out\PPIsland.exe" "/out:$bundle\PP.$id.dll" PluginFriend.cs @inputFiles
        if($LASTEXITCODE){throw "Cannot compile $id"}
    }
    $named=switch($id){
        'music'{@('PlayerTransport.exe','UIAutomationClient.dll')}
        'auth'{'Otp.NET.dll'}
        'mail'{$mailFiles|Where-Object {$_ -notin @('PPIsland.exe.config','Otp.NET.dll')}}
        default{@()}
    }
    foreach($name in $named){Copy-Item -LiteralPath (Join-Path $out $name) -Destination $bundle -Force}
    [IO.File]::WriteAllText("$bundle\plugin.json",(@{id=$id;version=$number}|ConvertTo-Json -Compress))
}
