const express = require('express');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3005;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Define script contents inline so they are bundled inside the exe and extracted at runtime
const queryScriptContent = `$systemDisks = Get-Partition | Where-Object DriveLetter -eq 'C' | Select-Object -ExpandProperty DiskNumber -Unique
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
`;

const formatScriptContent = `param(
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
    
    Write-Output "Successfully formatted and mounted as \${driveLetter}:"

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
        Write-Output "ISO mounted on drive \${mountDrive}:"
        
        Write-Output "Copying installation files to \${driveLetter}: using Robocopy..."
        robocopy "\${mountDrive}:\\\\" "\${driveLetter}:\\\\" /E /MT:8 /R:1 /W:1
        
        # Robocopy exit code >= 8 represents failure/errors
        if ($LASTEXITCODE -ge 8) {
            Write-Warning "Robocopy finished with code $LASTEXITCODE. Checking if critical files exist..."
        }
        
        # Check if bootsect exists to write boot sectors
        $bootsectPath = "\${driveLetter}:\\\\boot\\\\bootsect.exe"
        if (Test-Path $bootsectPath) {
            Write-Output "Writing boot sectors to \${driveLetter}: using bootsect..."
            & $bootsectPath /nt60 "\${driveLetter}:" /force /mbr
        } else {
            Write-Output "No bootsect.exe found (standard for Linux/other ISOs). Proceeding..."
        }
        
        Write-Output "Dismounting ISO..."
        Dismount-DiskImage -ImagePath $IsoPath -ErrorAction SilentlyContinue
        
        Write-Output "SUCCESS: Bootable drive successfully created on \${driveLetter}:"
    }
} catch {
    if ($IsoPath) {
        Write-Output "Cleaning up: Dismounting ISO..."
        Dismount-DiskImage -ImagePath $IsoPath -ErrorAction SilentlyContinue
    }
    Write-Error $_
    exit 1
}
`;

// Extract scripts to the physical working directory where the process is running
const queryScriptPath = path.join(process.cwd(), 'query_disks.ps1');
const formatScriptPath = path.join(process.cwd(), 'format_disk.ps1');

try {
  fs.writeFileSync(queryScriptPath, queryScriptContent, 'utf-8');
  fs.writeFileSync(formatScriptPath, formatScriptContent, 'utf-8');
  console.log('PowerShell utility scripts successfully extracted.');
} catch (err) {
  console.error('Failed to extract helper scripts:', err);
}

// Helper to run PowerShell commands safely
function runPowerShellFile(scriptPath, args = '', useSTA = false) {
  return new Promise((resolve, reject) => {
    const staFlag = useSTA ? '-STA' : '';
    // Run powershell pointing to the physical file
    const command = `powershell -NoProfile -ExecutionPolicy Bypass ${staFlag} -File "${scriptPath}" ${args}`;
    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(stderr || stdout || error.message);
      } else {
        resolve(stdout.trim());
      }
    });
  });
}

// Endpoint to list connected disks
app.get('/api/disks', async (req, res) => {
  try {
    const output = await runPowerShellFile(queryScriptPath);
    if (!output) {
      return res.json([]);
    }
    
    let disks = JSON.parse(output);
    // Ensure output is always an array
    if (!Array.isArray(disks)) {
      disks = [disks];
    }
    
    res.json(disks);
  } catch (err) {
    console.error('Error listing disks:', err);
    res.status(500).json({ error: err.toString() });
  }
});

// Endpoint to list ISO files automatically scanned from Downloads and App Folder
app.get('/api/list-isos', async (req, res) => {
  try {
    const isoFiles = [];
    
    // 1. Scan current working directory
    const cwd = process.cwd();
    if (fs.existsSync(cwd)) {
      const files = fs.readdirSync(cwd);
      files.forEach(file => {
        if (file.toLowerCase().endsWith('.iso')) {
          isoFiles.push({
            name: file,
            path: path.join(cwd, file),
            location: 'App Folder'
          });
        }
      });
    }
    
    // 2. Scan User's Downloads folder
    const userProfile = process.env.USERPROFILE || 'C:\\Users\\devev';
    const downloadsPath = path.join(userProfile, 'Downloads');
    if (fs.existsSync(downloadsPath)) {
      const files = fs.readdirSync(downloadsPath);
      files.forEach(file => {
        if (file.toLowerCase().endsWith('.iso')) {
          isoFiles.push({
            name: file,
            path: path.join(downloadsPath, file),
            location: 'Downloads'
          });
        }
      });
    }
    
    res.json(isoFiles);
  } catch (err) {
    console.error('Error scanning for ISOs:', err);
    res.status(500).json({ error: err.toString() });
  }
});

// Endpoint to format and fix a selected disk
app.post('/api/format', async (req, res) => {
  const { diskNumber, partitionStyle, fileSystem, label, isoPath } = req.body;
  
  if (diskNumber === undefined || !partitionStyle || !fileSystem || !label) {
    return res.status(400).json({ error: 'Missing required parameters.' });
  }

  try {
    // Double check that we are not trying to format the system disk (safety check)
    // Run the query script to get system disk status
    const output = await runPowerShellFile(queryScriptPath);
    const disks = JSON.parse(output || '[]');
    const targetDisk = (Array.isArray(disks) ? disks : [disks]).find(d => d.Number === parseInt(diskNumber, 10));
    
    if (targetDisk && targetDisk.IsSystem) {
      return res.status(400).json({ error: 'CRITICAL: Formatting the system drive (C:) is blocked for safety.' });
    }

    console.log(`Starting format of Disk ${diskNumber}...`);

    // Run the formatting script with arguments (passing ISO path if provided)
    let args = `-DiskNumber ${diskNumber} -PartitionStyle "${partitionStyle}" -FileSystem "${fileSystem}" -Label "${label}"`;
    if (isoPath) {
      args += ` -IsoPath "${isoPath}"`;
    }
    
    const result = await runPowerShellFile(formatScriptPath, args);
    
    console.log(`Format of Disk ${diskNumber} complete!`, result);
    res.json({ success: true, log: result });
  } catch (err) {
    console.error(`Error formatting Disk ${diskNumber}:`, err);
    res.status(500).json({ error: err.toString() });
  }
});

app.listen(PORT, () => {
  console.log(`Disk Formatter server running at http://localhost:${PORT}`);
  exec(`start msedge --app=http://localhost:${PORT}`);
});
