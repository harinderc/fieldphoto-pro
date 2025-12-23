const ExcelJS = require('exceljs');
const driveService = require('./driveService');

class ExcelService {
  async generateReport(photos, options = {}) {
    const workbook = new ExcelJS.Workbook();

    // Sheet 1: Photos & Leads Data
    const dataSheet = workbook.addWorksheet('Photos & Leads');

    // Define columns
    const columns = [
      { header: 'S.No.', key: 'sno', width: 8 },
      { header: 'File Name', key: 'file_name', width: 25 },
      { header: 'Site/Location', key: 'site_location_name', width: 30 },
      { header: 'Capture Date', key: 'capture_date', width: 15 },
      { header: 'Capture Time', key: 'capture_time', width: 12 },
      { header: 'Upload Date', key: 'upload_date', width: 15 },
      { header: 'GPS Latitude', key: 'gps_latitude', width: 15 },
      { header: 'GPS Longitude', key: 'gps_longitude', width: 15 },
      { header: 'Plus Code', key: 'google_plus_code', width: 20 },
      { header: 'Google Maps', key: 'maps_link', width: 40 },
      { header: 'Lead Source', key: 'lead_source', width: 20 },
      { header: 'Priority', key: 'priority_level', width: 12 },
      { header: 'Owner Contact', key: 'owner_contact', width: 18 },
      { header: 'Architect Contact', key: 'architect_contact', width: 18 },
      { header: 'Other Contacts', key: 'other_contacts', width: 25 },
      { header: 'Notes', key: 'custom_notes', width: 40 },
      { header: 'Assigned To', key: 'assigned_to', width: 20 },
      { header: 'Follow-up Type', key: 'follow_up_type', width: 20 },
      { header: 'Follow-up Date', key: 'follow_up_date', width: 15 },
      { header: 'Follow-up Status', key: 'follow_up_status', width: 15 },
      { header: 'Uploader', key: 'uploader_name', width: 20 },
      { header: 'Photo Status', key: 'photo_status', width: 15 }
    ];

    dataSheet.columns = columns;

    // Style header row
    dataSheet.getRow(1).font = { bold: true, size: 12 };
    dataSheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4472C4' }
    };
    dataSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    dataSheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

    // Add data rows
    let rowIndex = 2;
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      
      // Extract contacts
      const peopleMet = typeof photo.people_met === 'string' 
        ? JSON.parse(photo.people_met) 
        : photo.people_met || [];
      
      const ownerContact = peopleMet.find(p => p.person_type === 'Owner')?.contact_number || '';
      const architectContact = peopleMet.find(p => p.person_type === 'Architect')?.contact_number || '';
      const otherContacts = peopleMet
        .filter(p => p.person_type !== 'Owner' && p.person_type !== 'Architect')
        .map(p => `${p.person_type}: ${p.contact_number}`)
        .join(', ');

      const row = dataSheet.addRow({
        sno: i + 1,
        file_name: photo.file_name,
        site_location_name: photo.site_location_name,
        capture_date: photo.capture_datetime ? new Date(photo.capture_datetime).toLocaleDateString() : '',
        capture_time: photo.capture_datetime ? new Date(photo.capture_datetime).toLocaleTimeString() : '',
        upload_date: photo.upload_datetime ? new Date(photo.upload_datetime).toLocaleDateString() : '',
        gps_latitude: photo.gps_latitude || '',
        gps_longitude: photo.gps_longitude || '',
        google_plus_code: photo.google_plus_code || '',
        maps_link: photo.maps_link || '',
        lead_source: photo.lead_source,
        priority_level: photo.priority_level,
        owner_contact: ownerContact,
        architect_contact: architectContact,
        other_contacts: otherContacts,
        custom_notes: photo.custom_notes || '',
        assigned_to: photo.assigned_to_name || '',
        follow_up_type: photo.follow_up_type || '',
        follow_up_date: photo.follow_up_date || '',
        follow_up_status: photo.follow_up_status || '',
        uploader_name: photo.uploader_name,
        photo_status: photo.photo_status
      });

      // Add hyperlink to maps
      if (photo.maps_link) {
        const mapsCell = row.getCell('maps_link');
        mapsCell.value = {
          text: 'Open in Maps',
          hyperlink: photo.maps_link
        };
        mapsCell.font = { color: { argb: 'FF0000FF' }, underline: true };
      }

      // Color code priority
      const priorityCell = row.getCell('priority_level');
      if (photo.priority_level === 'High') {
        priorityCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFF0000' }
        };
        priorityCell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      } else if (photo.priority_level === 'Medium') {
        priorityCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFA500' }
        };
      } else if (photo.priority_level === 'Low') {
        priorityCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF90EE90' }
        };
      }

      // Add thumbnail if requested
      if (options.includeThumbnails && photo.thumbnail_url) {
        try {
          const imageBuffer = await driveService.downloadFile(photo.thumbnail_drive_id);
          const imageId = workbook.addImage({
            buffer: imageBuffer,
            extension: 'jpeg',
          });

          dataSheet.addImage(imageId, {
            tl: { col: 1.1, row: rowIndex - 0.9 },
            ext: { width: 80, height: 80 }
          });

          row.height = 60;
        } catch (error) {
          console.error('Failed to add thumbnail:', error);
        }
      }

      rowIndex++;
    }

    // Auto-filter
    dataSheet.autoFilter = {
      from: 'A1',
      to: `U${photos.length + 1}`
    };

    // Freeze header row
    dataSheet.views = [
      { state: 'frozen', xSplit: 0, ySplit: 1 }
    ];

    // Sheet 2: Summary Statistics
    if (options.includeSummary !== false) {
      const summarySheet = workbook.addWorksheet('Summary Statistics');
      
      summarySheet.mergeCells('A1:D1');
      summarySheet.getCell('A1').value = 'Lead Summary Report';
      summarySheet.getCell('A1').font = { bold: true, size: 16 };
      summarySheet.getCell('A1').alignment = { horizontal: 'center' };

      summarySheet.getCell('A2').value = `Generated: ${new Date().toLocaleString()}`;
      summarySheet.getCell('A3').value = `Total Photos: ${photos.length}`;

      // Priority breakdown
      const highCount = photos.filter(p => p.priority_level === 'High').length;
      const mediumCount = photos.filter(p => p.priority_level === 'Medium').length;
      const lowCount = photos.filter(p => p.priority_level === 'Low').length;

      summarySheet.getCell('A5').value = 'Priority Breakdown';
      summarySheet.getCell('A5').font = { bold: true };
      summarySheet.getCell('A6').value = `High Priority: ${highCount} (${((highCount/photos.length)*100).toFixed(1)}%)`;
      summarySheet.getCell('A7').value = `Medium Priority: ${mediumCount} (${((mediumCount/photos.length)*100).toFixed(1)}%)`;
      summarySheet.getCell('A8').value = `Low Priority: ${lowCount} (${((lowCount/photos.length)*100).toFixed(1)}%)`;

      // Lead source breakdown
      const sourceCount = {};
      photos.forEach(p => {
        sourceCount[p.lead_source] = (sourceCount[p.lead_source] || 0) + 1;
      });

      summarySheet.getCell('A10').value = 'Lead Source Analysis';
      summarySheet.getCell('A10').font = { bold: true };
      
      let row = 11;
      Object.entries(sourceCount).forEach(([source, count]) => {
        summarySheet.getCell(`A${row}`).value = `${source}: ${count} (${((count/photos.length)*100).toFixed(1)}%)`;
        row++;
      });

      // Uploader breakdown
      const uploaderCount = {};
      photos.forEach(p => {
        uploaderCount[p.uploader_name] = (uploaderCount[p.uploader_name] || 0) + 1;
      });

      summarySheet.getCell(`A${row + 1}`).value = 'Team Performance';
      summarySheet.getCell(`A${row + 1}`).font = { bold: true };
      
      row += 2;
      Object.entries(uploaderCount).forEach(([uploader, count]) => {
        summarySheet.getCell(`A${row}`).value = `${uploader}: ${count} photos (${((count/photos.length)*100).toFixed(1)}%)`;
        row++;
      });

      summarySheet.columns = [
        { width: 50 },
        { width: 20 },
        { width: 20 },
        { width: 20 }
      ];
    }

    return workbook;
  }

  async generateAndSave(photos, fileName, options = {}) {
    const workbook = await this.generateReport(photos, options);
    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  }
}

module.exports = new ExcelService();