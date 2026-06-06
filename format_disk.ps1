param(
    [int]$DiskNumber,
    [string]$PartitionStyle,
    [string]$FileSystem,
    [string]$Label,
    [string]$IsoPath
)

try {
    Write-Output "Clearing Disk $DiskNumber..."
    Clear-Disk -Number $DiskNumber -RemoveData -RemoveOEM -Confirm:$false -ErrorAction Stop
    
    Write-Output "Initializing Disk $DiskNumber as $PartitionStyle..."
    Initialize-Disk -Number $DiskNumber -PartitionStyle $PartitionStyle -ErrorAction Stop
    
    Write-Output "Creating primary partition..."
    $p = New-Partition -DiskNumber $DiskNumber -UseMaximumSize -AssignDriveLetter -ErrorAction Stop
    $driveLetter = $p.DriveLetter
    Write-Output "Partition created. Assigned drive letter: $driveLetter"
    
    Write-Output "Formatting volume $driveLetter with $FileSystem..."
    Format-Volume -DriveLetter $driveLetter -FileSystem $FileSystem -NewFileSystemLabel $Label -Confirm:$false -ErrorAction Stop
    
    Write-Output "Successfully formatted and mounted as ${driveLetter}:"

    # Handle Bootable Flashing if IsoPath is specified
    if ($IsoPath) {
        if (-not (Test-Path $IsoPath)) {
            throw "ISO file not found at: $IsoPath"
        }
        
        Write-Output "Mounting ISO: $IsoPath..."
        $mount = Mount-DiskImage -ImagePath $IsoPath -PassThru -ErrorAction Stop
        $mountDrive = ($mount | Get-Volume).DriveLetter
        if (-not $mountDrive) {
            throw "Failed to retrieve mounted ISO drive letter."
        }
        Write-Output "ISO mounted on drive ${mountDrive}:"
        
        Write-Output "Copying installation files to ${driveLetter}: using Robocopy..."
        robocopy "${mountDrive}:\\" "${driveLetter}:\\" /E /MT:8 /R:1 /W:1
        
        # Robocopy exit code >= 8 represents failure/errors
        if ($LASTEXITCODE -ge 8) {
            Write-Warning "Robocopy finished with code $LASTEXITCODE. Checking if critical files exist..."
        }
        
        # Check if bootsect exists to write boot sectors
        $bootsectPath = "${driveLetter}:\\boot\\bootsect.exe"
        if (Test-Path $bootsectPath) {
            Write-Output "Writing boot sectors to ${driveLetter}: using bootsect..."
            & $bootsectPath /nt60 "${driveLetter}:" /force /mbr
        } else {
            Write-Output "No bootsect.exe found (standard for Linux/other ISOs). Proceeding..."
        }
        
        Write-Output "Dismounting ISO..."
        Dismount-DiskImage -ImagePath $IsoPath -ErrorAction SilentlyContinue
        
        Write-Output "SUCCESS: Bootable drive successfully created on ${driveLetter}:"
    }
} catch {
    if ($IsoPath) {
        Write-Output "Cleaning up: Dismounting ISO..."
        Dismount-DiskImage -ImagePath $IsoPath -ErrorAction SilentlyContinue
    }
    Write-Error $_
    exit 1
}
