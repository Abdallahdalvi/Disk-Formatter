// App State
let disks = [];
let selectedDisk = null;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const disksContainer = document.getElementById('disks-container');
const noSelectionMsg = document.getElementById('no-selection-message');
const formatForm = document.getElementById('format-form');

// Form Summaries
const summaryFriendlyName = document.getElementById('summary-friendly-name');
const summaryNumber = document.getElementById('summary-number');
const summarySize = document.getElementById('summary-size');
const summaryStyle = document.getElementById('summary-style');

// Trigger & Modal Elements
const triggerModalBtn = document.getElementById('trigger-modal-btn');
const confirmModal = document.getElementById('confirm-modal');
const cancelModalBtn = document.getElementById('cancel-modal-btn');
const confirmFormatBtn = document.getElementById('confirm-format-btn');
const acceptDataLoss = document.getElementById('accept-data-loss');
const modalDiskName = document.getElementById('modal-disk-name');
const modalDiskNum = document.getElementById('modal-disk-num');

// Bootable UI Elements
const makeBootableCheckbox = document.getElementById('make-bootable');
const isoSelectionGroup = document.getElementById('iso-selection-group');
const isoSelect = document.getElementById('isoSelect');
const toggleManualPathBtn = document.getElementById('toggle-manual-path');
const manualPathGroup = document.getElementById('manual-path-group');
const isoPathManualInput = document.getElementById('isoPathManual');

// Progress & Success Overlays
const progressOverlay = document.getElementById('progress-overlay');
const progressStatus = document.getElementById('progress-status');
const consoleOutput = document.getElementById('console-output');

const successOverlay = document.getElementById('success-overlay');
const successMessage = document.getElementById('success-message');
const successCloseBtn = document.getElementById('success-close-btn');

// Utility to convert Bytes to human readable format
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Fetch Disks from API
async function fetchDisks() {
  showLoadingState();
  try {
    const response = await fetch('/api/disks');
    if (!response.ok) throw new Error('Failed to fetch disks');
    disks = await response.json();
    renderDisks();
  } catch (err) {
    disksContainer.innerHTML = `
      <div class="no-selection-message" style="border-color: var(--danger)">
        <svg class="message-icon" style="color: var(--danger)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        <p>Error listing drives: ${err.message}</p>
        <button onclick="fetchDisks()" class="btn btn-secondary" style="margin-top: 10px;">Retry</button>
      </div>
    `;
  }
}

// Show Loading state while fetching
function showLoadingState() {
  disksContainer.innerHTML = `
    <div class="loading-state">
      <div class="spinner"></div>
      <p>Scanning connected storage drives...</p>
    </div>
  `;
  selectedDisk = null;
  noSelectionMsg.classList.remove('hidden');
  formatForm.classList.add('hidden');
}

// Render Disk cards into container
function renderDisks() {
  disksContainer.innerHTML = '';
  
  if (disks.length === 0) {
    disksContainer.innerHTML = `
      <div class="no-selection-message">
        <svg class="message-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
        <p>No connected disks found.</p>
      </div>
    `;
    return;
  }

  disks.forEach(disk => {
    const card = document.createElement('div');
    card.className = `disk-card ${disk.IsSystem ? 'locked' : ''}`;
    
    // Style check
    let badgeClass = 'badge-online';
    let badgeText = disk.OperationalStatus;
    
    if (disk.IsSystem) {
      badgeClass = 'badge-locked';
      badgeText = 'System (Locked)';
    } else if (disk.PartitionStyle === 'RAW') {
      badgeClass = 'badge-raw';
      badgeText = 'Needs Formatting (RAW)';
    }

    card.innerHTML = `
      <div class="disk-header">
        <div class="disk-name-container">
          <svg class="disk-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
          </svg>
          <span class="disk-name">${disk.FriendlyName || 'Unknown Storage Device'}</span>
        </div>
        <span class="disk-badge ${badgeClass}">${badgeText}</span>
      </div>
      <div class="disk-details-grid">
        <div class="disk-detail-item">Disk Number: <strong>${disk.Number}</strong></div>
        <div class="disk-detail-item">Total Size: <strong>${formatBytes(disk.Size)}</strong></div>
        <div class="disk-detail-item">Partition Style: <strong>${disk.PartitionStyle}</strong></div>
        <div class="disk-detail-item">Health Status: <strong>${disk.HealthStatus}</strong></div>
      </div>
    `;

    if (!disk.IsSystem) {
      card.addEventListener('click', () => selectDisk(disk, card));
    } else {
      card.title = "Formatting the primary operating system disk is blocked for safety reasons.";
    }

    disksContainer.appendChild(card);
  });
}

// Select a disk card
function selectDisk(disk, cardElement) {
  // Clear previous selections
  document.querySelectorAll('.disk-card').forEach(el => el.classList.remove('selected'));
  
  selectedDisk = disk;
  cardElement.classList.add('selected');
  
  // Update Form summaries
  summaryFriendlyName.innerText = disk.FriendlyName;
  summaryNumber.innerText = disk.Number;
  summarySize.innerText = formatBytes(disk.Size);
  summaryStyle.innerText = disk.PartitionStyle;
  
  // Show form, hide helper message
  noSelectionMsg.classList.add('hidden');
  formatForm.classList.remove('hidden');
}

// Fetch ISO files from server
async function fetchIsos() {
  try {
    isoSelect.innerHTML = '<option value="">-- Scanning for ISOs... --</option>';
    const response = await fetch('/api/list-isos');
    if (!response.ok) throw new Error('Failed to load ISO files');
    const isos = await response.json();
    
    isoSelect.innerHTML = '<option value="">-- Choose an ISO file --</option>';
    if (isos.length === 0) {
      const opt = document.createElement('option');
      opt.value = "";
      opt.disabled = true;
      opt.innerText = "No ISO files found automatically.";
      isoSelect.appendChild(opt);
    } else {
      isos.forEach(iso => {
        const opt = document.createElement('option');
        opt.value = iso.path;
        opt.innerText = `${iso.name} (${iso.location})`;
        isoSelect.appendChild(opt);
      });
    }
  } catch (err) {
    console.error('Error fetching ISOs:', err);
    isoSelect.innerHTML = '<option value="">Error scanning folders</option>';
  }
}

// Toggle ISO group on checkbox click
makeBootableCheckbox.addEventListener('change', (e) => {
  if (e.target.checked) {
    isoSelectionGroup.classList.remove('hidden');
    fetchIsos();
  } else {
    isoSelectionGroup.classList.add('hidden');
    isoSelect.value = '';
    manualPathGroup.classList.add('hidden');
    isoPathManualInput.value = '';
    toggleManualPathBtn.innerText = 'Or enter file path manually';
  }
});

// Toggle Manual Path Input
toggleManualPathBtn.addEventListener('click', () => {
  manualPathGroup.classList.toggle('hidden');
  if (manualPathGroup.classList.contains('hidden')) {
    toggleManualPathBtn.innerText = 'Or enter file path manually';
    isoPathManualInput.value = '';
  } else {
    toggleManualPathBtn.innerText = 'Use dropdown list instead';
    isoSelect.value = '';
  }
});

// Modal handling
triggerModalBtn.addEventListener('click', () => {
  if (!selectedDisk) return;
  
  // Validation for Bootable Option
  if (makeBootableCheckbox.checked) {
    const isManual = !manualPathGroup.classList.contains('hidden');
    const selectedPath = isManual ? isoPathManualInput.value.trim() : isoSelect.value;
    
    if (!selectedPath) {
      alert('Please select an OS ISO file or enter its path manually to make the drive bootable.');
      return;
    }
  }
  
  modalDiskName.innerText = selectedDisk.FriendlyName;
  modalDiskNum.innerText = selectedDisk.Number;
  acceptDataLoss.checked = false;
  confirmFormatBtn.disabled = true;
  confirmModal.classList.remove('hidden');
});

cancelModalBtn.addEventListener('click', () => {
  confirmModal.classList.add('hidden');
});

acceptDataLoss.addEventListener('change', (e) => {
  confirmFormatBtn.disabled = !e.target.checked;
});

// Trigger actual formatting API call
confirmFormatBtn.addEventListener('click', async () => {
  if (!selectedDisk) return;
  
  // Close confirmation modal
  confirmModal.classList.add('hidden');
  
  // Open progress overlay
  progressOverlay.classList.remove('hidden');
  consoleOutput.innerText = "Initializing formatting sequence...\n";
  
  // Retrieve selected options
  const partitionStyle = document.querySelector('input[name="partitionStyle"]:checked').value;
  const fileSystem = document.querySelector('input[name="fileSystem"]:checked').value;
  const label = document.getElementById('label').value.trim() || 'External';
  
  const makeBootable = makeBootableCheckbox.checked;
  const isManual = !manualPathGroup.classList.contains('hidden');
  const isoPath = makeBootable ? (isManual ? isoPathManualInput.value.trim() : isoSelect.value) : null;
  
  consoleOutput.innerText += `Selected Options:\n - Disk Number: ${selectedDisk.Number}\n - Partition Style: ${partitionStyle}\n - File System: ${fileSystem}\n - Label: ${label}\n - Make Bootable: ${makeBootable ? 'Yes (' + isoPath + ')' : 'No'}\n\nRunning system commands... (this may take up to a few minutes)\n`;

  try {
    const response = await fetch('/api/format', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        diskNumber: selectedDisk.Number,
        partitionStyle,
        fileSystem,
        label,
        isoPath
      })
    });
    
    const result = await response.json();
    
    if (!response.ok) {
      throw new Error(result.error || 'Formatting operation failed');
    }
    
    consoleOutput.innerText += `\nSuccess:\n${result.log}`;
    
    // Hide progress, show success screen
    setTimeout(() => {
      progressOverlay.classList.add('hidden');
      successMessage.innerText = `Disk ${selectedDisk.Number} (${selectedDisk.FriendlyName}) is initialized as ${partitionStyle} and formatted successfully using ${fileSystem}. It is now ready to use!`;
      successOverlay.classList.remove('hidden');
    }, 1500);

  } catch (err) {
    progressOverlay.classList.add('hidden');
    alert(`Formatting Failed:\n\n${err.message}`);
  }
});

// Refresh button listener
refreshBtn.addEventListener('click', fetchDisks);

// Success modal button
successCloseBtn.addEventListener('click', () => {
  successOverlay.classList.add('hidden');
  fetchDisks(); // Refresh list to reflect new partition style / online status
});

// Initial load
document.addEventListener('DOMContentLoaded', fetchDisks);
