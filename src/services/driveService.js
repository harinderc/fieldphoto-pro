const { drive, ROOT_FOLDER_ID } = require('../config/googleDrive');
const stream = require('stream');

class DriveService {
  // Ensure folder exists, create if not
  async ensureFolderExists(folderPath) {
    const parts = folderPath.split('/');
    let parentId = ROOT_FOLDER_ID;

    for (const part of parts) {
      if (!part) continue;

      // Check if folder exists
      const response = await drive.files.list({
        q: `name='${part}' and '${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
        fields: 'files(id, name)',
        spaces: 'drive'
      });

      if (response.data.files.length > 0) {
        parentId = response.data.files[0].id;
      } else {
        // Create folder
        const folderMetadata = {
          name: part,
          mimeType: 'application/vnd.google-apps.folder',
          parents: [parentId]
        };

        const folder = await drive.files.create({
          resource: folderMetadata,
          fields: 'id'
        });

        parentId = folder.data.id;
      }
    }

    return parentId;
  }

  // Upload file to pending review
  async uploadToPendingReview(fileBuffer, fileName, userName) {
    try {
      const today = new Date().toISOString().split('T')[0];
      const folderPath = `Pending Review/${today}/${userName.replace(/\s+/g, '_')}`;
      const folderId = await this.ensureFolderExists(folderPath);

      const bufferStream = new stream.PassThrough();
      bufferStream.end(fileBuffer);

      const fileMetadata = {
        name: fileName,
        parents: [folderId]
      };

      const media = {
        mimeType: 'image/jpeg',
        body: bufferStream
      };

      const file = await drive.files.create({
        resource: fileMetadata,
        media: media,
        fields: 'id, webViewLink, webContentLink, thumbnailLink'
      });

      // Make file accessible
      await drive.permissions.create({
        fileId: file.data.id,
        requestBody: {
          role: 'reader',
          type: 'anyone'
        }
      });

      return {
        fileId: file.data.id,
        webViewLink: file.data.webViewLink,
        webContentLink: file.data.webContentLink,
        thumbnailLink: file.data.thumbnailLink
      };
    } catch (error) {
      console.error('Drive upload error:', error);
      throw new Error('Failed to upload to Google Drive');
    }
  }

  // Move file to active folder after review
  async moveToActiveFolder(fileId, captureDate, uploaderName) {
    try {
      const date = new Date(captureDate);
      const year = date.getFullYear();
      const month = date.toLocaleString('default', { month: 'long' });
      const uploaderFolder = uploaderName.replace(/\s+/g, '_');

      const folderPath = `${year}/${month}/${uploaderFolder}`;
      const newFolderId = await this.ensureFolderExists(folderPath);

      // Get current parents
      const file = await drive.files.get({
        fileId: fileId,
        fields: 'parents'
      });

      const previousParents = file.data.parents.join(',');

      // Move file
      await drive.files.update({
        fileId: fileId,
        addParents: newFolderId,
        removeParents: previousParents,
        fields: 'id, parents'
      });

      console.log(`File ${fileId} moved to ${folderPath}`);
      return true;
    } catch (error) {
      console.error('Drive move error:', error);
      throw new Error('Failed to move file in Google Drive');
    }
  }

  // Generate and upload thumbnail
  async generateThumbnail(fileId, fileName) {
    try {
      const sharp = require('sharp');

      // Download original
      const response = await drive.files.get(
        { fileId: fileId, alt: 'media' },
        { responseType: 'arraybuffer' }
      );

      const imageBuffer = Buffer.from(response.data);

      // Generate thumbnail
      const thumbnailBuffer = await sharp(imageBuffer)
        .resize(200, 200, {
          fit: 'cover',
          position: 'center'
        })
        .jpeg({ quality: 80 })
        .toBuffer();

      // Upload thumbnail
      const folderPath = 'Thumbnails';
      const folderId = await this.ensureFolderExists(folderPath);

      const bufferStream = new stream.PassThrough();
      bufferStream.end(thumbnailBuffer);

      const thumbnailMetadata = {
        name: `thumb_${fileName}`,
        parents: [folderId]
      };

      const thumbnailMedia = {
        mimeType: 'image/jpeg',
        body: bufferStream
      };

      const thumbnailFile = await drive.files.create({
        resource: thumbnailMetadata,
        media: thumbnailMedia,
        fields: 'id, webViewLink'
      });

      // Make thumbnail accessible
      await drive.permissions.create({
        fileId: thumbnailFile.data.id,
        requestBody: {
          role: 'reader',
          type: 'anyone'
        }
      });

      return {
        thumbnailId: thumbnailFile.data.id,
        thumbnailUrl: thumbnailFile.data.webViewLink
      };
    } catch (error) {
      console.error('Thumbnail generation error:', error);
      return null;
    }
  }

  // Soft delete - move to deleted folder
  async softDelete(fileId) {
    try {
      const year = new Date().getFullYear();
      const month = new Date().toLocaleString('default', { month: 'long' });
      const folderPath = `Deleted/${year}/${month}`;
      const deletedFolderId = await this.ensureFolderExists(folderPath);

      const file = await drive.files.get({
        fileId: fileId,
        fields: 'parents'
      });

      const previousParents = file.data.parents.join(',');

      await drive.files.update({
        fileId: fileId,
        addParents: deletedFolderId,
        removeParents: previousParents,
        fields: 'id, parents'
      });

      console.log(`File ${fileId} moved to Deleted folder`);
      return true;
    } catch (error) {
      console.error('Soft delete error:', error);
      throw new Error('Failed to delete file');
    }
  }

  // Download file
  async downloadFile(fileId) {
    try {
      const response = await drive.files.get(
        { fileId: fileId, alt: 'media' },
        { responseType: 'arraybuffer' }
      );

      return Buffer.from(response.data);
    } catch (error) {
      console.error('Download error:', error);
      throw new Error('Failed to download file');
    }
  }
}

module.exports = new DriveService();