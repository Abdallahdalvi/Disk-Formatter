$systemDisks = Get-Partition | Where-Object DriveLetter -eq 'C' | Select-Object -ExpandProperty DiskNumber -Unique
$disks = Get-Disk | Select-Object Number, FriendlyName, OperationalStatus, Size, PartitionStyle, HealthStatus
$result = @()
foreach ($d in $disks) {
    $isSys = $systemDisks -contains $d.Number
    $result += [PSCustomObject]@{
        Number = $d.Number
        FriendlyName = $d.FriendlyName
        OperationalStatus = $d.OperationalStatus.ToString()
        Size = $d.Size
        PartitionStyle = $d.PartitionStyle.ToString()
        HealthStatus = $d.HealthStatus.ToString()
        IsSystem = $isSys
    }
}
$result | ConvertTo-Json -Compress
