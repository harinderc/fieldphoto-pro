const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Load service account credentials
const CREDENTIALS_PATH = path.join(__dirname, '../../credentials/service-account.json');

let credentials;
try {
  credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
} catch (error) {
  console.error('❌ Failed to load Google Drive credentials:', error.message);
  console.log('Please place service-account.json in backend/credentials/');
}

const auth = new google.auth.GoogleAuth({
  credentials: credentials,
  scopes: ['https://www.googleapis.com/auth/drive']
});

const drive = google.drive({ version: 'v3', auth });

// Test Drive connection
const testDriveConnection = async () => {
  try {
    const response = await drive.about.get({ fields: 'user' });
    console.log('✅ Google Drive connected as:', response.data.user.emailAddress);
    return true;
  } catch (error) {
    console.error('❌ Google Drive connection failed:', error.message);
    return false;
  }
};

module.exports = {
  drive,
  auth,
  testDriveConnection,
  ROOT_FOLDER_ID: process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID
};