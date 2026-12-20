param([Parameter(Mandatory=$true)][string]$InputPath,[Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference='Stop'
$word=$null;$doc=$null
try {
 $word=New-Object -ComObject Word.Application
 $word.Visible=$false;$word.DisplayAlerts=0;$word.AutomationSecurity=3
 $confirm=$false;$readOnly=$true;$recent=$false;$format=17
 $doc=$word.Documents.Open([ref]$InputPath,[ref]$confirm,[ref]$readOnly,[ref]$recent)
 $doc.Repaginate();$doc.ExportAsFixedFormat($OutputPath,$format)
} finally {
 $saveChanges=0
 if($doc){$doc.Close([ref]$saveChanges);[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($doc)}
 if($word){$word.Quit([ref]$saveChanges);[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word)}
}
