/**
 * Lending Book: Google Sheets backup + daily reminder email.
 *
 * One-time setup (about 10 minutes):
 * 1. Create a new Google Sheet (any name, e.g. "Lending Book Backup").
 * 2. Extensions → Apps Script. Delete what is there and paste this whole file.
 * 3. Replace PASTE_TOKEN_HERE below with the secret key shown in the app (Backup screen).
 * 4. Click Run ▶ with "setup" selected. Allow the permissions Google asks for.
 * 5. Deploy → New deployment → type "Web app".
 *      Execute as: Me    Who has access: Anyone
 *    Click Deploy and copy the Web app URL into the app.
 *
 * Your data goes only into this Sheet, in your own Google account.
 * Every day at about 8 AM it emails you the reminders due that day.
 */
const TOKEN = 'PASTE_TOKEN_HERE';
const REMINDER_HOUR = 8; // 24-hour clock, India time

function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendDailyReminders').timeBased().everyDays(1).atHour(REMINDER_HOUR).inTimezone('Asia/Kolkata').create();
  SpreadsheetApp.getActive().setSpreadsheetTimeZone('Asia/Kolkata');
  sheet_('Backup');
  Logger.log('Setup done. Reminder email will go to ' + Session.getEffectiveUser().getEmail());
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.token !== TOKEN) return json_({ ok: false, error: 'Wrong secret key' });
    if (body.action === 'backup') {
      writeBackup_(body.data, body.reminders || [], body.tables || {});
      return json_({ ok: true, at: new Date().toISOString() });
    }
    if (body.action === 'restore') {
      return json_({ ok: true, data: readBackup_() });
    }
    if (body.action === 'test') {
      return json_({ ok: true, email: Session.getEffectiveUser().getEmail() });
    }
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function writeBackup_(data, reminders, tables) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Raw backup, split into 40k-character chunks (a cell holds up to 50k).
    const raw = JSON.stringify(data);
    const chunks = [];
    for (let i = 0; i < raw.length; i += 40000) chunks.push([raw.slice(i, i + 40000)]);
    const b = sheet_('Backup');
    b.clear();
    b.getRange(1, 1, 1, 2).setValues([['Saved at', new Date()]]);
    if (chunks.length) b.getRange(2, 1, chunks.length, 1).setValues(chunks);

    // Readable tables you can look at or use in Excel.
    Object.keys(tables).forEach((name) => {
      const rows = tables[name];
      const s = sheet_(name);
      s.clear();
      if (rows.length) {
        s.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
        s.getRange(1, 1, 1, rows[0].length).setFontWeight('bold');
        s.setFrozenRows(1);
      }
    });

    const r = sheet_('Reminders');
    r.clear();
    const rows = [['Date', 'Title', 'Details']].concat(reminders.map((x) => [x.date, x.title, x.body]));
    r.getRange(1, 1, rows.length, 3).setValues(rows);
  } finally {
    lock.releaseLock();
  }
}

function readBackup_() {
  const b = sheet_('Backup');
  const last = b.getLastRow();
  if (last < 2) return null;
  const raw = b.getRange(2, 1, last - 1, 1).getValues().map((r) => r[0]).join('');
  return JSON.parse(raw);
}

function sendDailyReminders() {
  const tz = 'Asia/Kolkata';
  const today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const r = sheet_('Reminders');
  if (r.getLastRow() < 2) return;
  const due = r.getRange(2, 1, r.getLastRow() - 1, 3).getValues()
    .filter((row) => (row[0] instanceof Date ? Utilities.formatDate(row[0], tz, 'yyyy-MM-dd') : String(row[0])) === today);
  if (!due.length) return;
  const lines = due.map((row) => '• ' + row[1]).join('\n');
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: `Lending Book: ${due.length} reminder${due.length > 1 ? 's' : ''} today`,
    body: `${lines}\n\nOpen Lending Book on your phone to send the WhatsApp reminder.`,
  });
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
