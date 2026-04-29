// This component displays the Google Apps Script code the user needs to deploy.
// It also serves as reference for the expected API contract.

export const APPS_SCRIPT_CODE = `
// =============================================
// Hermes — Google Apps Script Backend
// =============================================
// 1. Go to https://script.google.com and create a new project
// 2. Paste this entire script
// 3. Deploy → New Deployment → Web App
//    - Execute as: Me
//    - Who has access: Anyone
// 4. Copy the Web App URL and paste it into Hermes settings
// =============================================

function doGet(e) {
  var action = e.parameter.action;

  if (action === "readSheet") {
    return readSheet(e);
  }

  if (action === "ping") {
    return jsonResponse({ status: "ok", message: "Hermes backend connected" });
  }

  return jsonResponse({ error: "Unknown action" });
}

function doPost(e) {
  var data = JSON.parse(e.postData.contents);

  if (data.action === "sendEmails") {
    return sendEmails(data);
  }

  return jsonResponse({ error: "Unknown action" });
}

function readSheet(e) {
  var sheetUrl = e.parameter.sheetUrl;

  try {
    var ss = SpreadsheetApp.openByUrl(sheetUrl);
    var sheet = ss.getSheets()[0]; // First sheet
    var data = sheet.getDataRange().getValues();

    if (data.length < 2) {
      return jsonResponse({ error: "Sheet is empty or has no data rows" });
    }

    var headers = data[0].map(function(h) { return String(h).trim(); });
    var rows = [];

    for (var i = 1; i < data.length; i++) {
      var row = {};
      for (var j = 0; j < headers.length; j++) {
        row[headers[j]] = String(data[i][j] || "").trim();
      }
      rows.push(row);
    }

    return jsonResponse({
      success: true,
      headers: headers,
      rows: rows,
      sheetName: sheet.getName(),
      totalRows: rows.length
    });

  } catch (err) {
    return jsonResponse({ error: "Could not access sheet: " + err.message });
  }
}

function sendEmails(data) {
  var emails = data.emails; // Array of { to, subject, body, contactName }
  var results = [];
  var sent = 0;
  var failed = 0;

  for (var i = 0; i < emails.length; i++) {
    try {
      GmailApp.sendEmail(emails[i].to, emails[i].subject, "", {
        htmlBody: emails[i].body,
        name: data.senderName || "Hermes"
      });
      results.push({ email: emails[i].to, status: "sent" });
      sent++;

      // Rate limit: small delay between sends
      if (i < emails.length - 1) {
        Utilities.sleep(1500);
      }
    } catch (err) {
      results.push({ email: emails[i].to, status: "failed", error: err.message });
      failed++;
    }
  }

  // Log results back to a "Send Log" sheet if it exists
  try {
    if (data.sheetUrl) {
      var ss = SpreadsheetApp.openByUrl(data.sheetUrl);
      var logSheet = ss.getSheetByName("Send Log");
      if (!logSheet) {
        logSheet = ss.insertSheet("Send Log");
        logSheet.appendRow(["Timestamp", "Email", "Subject", "Status", "Error"]);
      }
      for (var j = 0; j < results.length; j++) {
        logSheet.appendRow([
          new Date(),
          results[j].email,
          emails[j].subject,
          results[j].status,
          results[j].error || ""
        ]);
      }
    }
  } catch (logErr) {
    // Logging failed silently
  }

  return jsonResponse({
    success: true,
    sent: sent,
    failed: failed,
    results: results
  });
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
`.trim();

export function GoogleAppsScriptCode() {
  return null; // This is just a code reference, not a rendered component
}