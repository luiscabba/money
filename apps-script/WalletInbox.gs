/**
 * Moni wallet inbox. Runs in kowalskirunner@gmail.com and hands each wallet notification to the app.
 * Receipts, IBKR, prices, the sheet and the schedule stay in the original script.
 *
 * Script properties: APP_URL (https://money.arghtools.com), APP_TOKEN (same as the original script).
 * Run setup() once.
 */
const LABEL_DONE = 'Money/Processed';
// from:me means only mail the iPhone Shortcut sent from this same address is ever read.
const QUERY = 'from:me (subject:"Notification:" OR subject:"SMS Notification" OR subject:"SMS Forwarded from") -label:money-processed newer_than:7d';

function setup() {
  ['Money', LABEL_DONE].forEach((l) => { if (!GmailApp.getUserLabelByName(l)) GmailApp.createLabel(l); });
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('processInbox').timeBased().everyMinutes(1).create();
  processInbox();
  Logger.log('Setup done.');
}

function api_(method, path, body) {
  const p = PropertiesService.getScriptProperties();
  const opts = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + p.getProperty('APP_TOKEN') } };
  if (body !== undefined) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch(p.getProperty('APP_URL') + path, opts);
  let out = null;
  try { out = JSON.parse(res.getContentText()); } catch (e) { out = null; }
  if (res.getResponseCode() !== 200 || !out) throw new Error(path + ' ' + res.getResponseCode());
  return out;
}

function messageOut_(m) {
  return { id: m.getId(), kind: 'notification', subject: m.getSubject() || '', from: m.getFrom() || '', body: (m.getPlainBody() || '').slice(0, 6000), date: m.getDate().toISOString() };
}

// A thread is labelled done only once the app has answered for every message in it.
function processInbox() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const done = GmailApp.getUserLabelByName(LABEL_DONE) || GmailApp.createLabel(LABEL_DONE);
    GmailApp.search(QUERY, 0, 30).forEach((th) => {
      const msgs = th.getMessages();
      for (let i = 0; i < msgs.length; i += 3) {
        const chunk = msgs.slice(i, i + 3);
        let out;
        try { out = api_('post', '/api/ingest/mail', { messages: chunk.map(messageOut_) }); } catch (e) { Logger.log(e); return; }
        // One-time codes are binned.
        (out.results || []).forEach((r) => { if (r.trash) { const m = chunk.find((x) => x.getId() === r.id); if (m) m.moveToTrash(); } });
      }
      th.addLabel(done);
      if (th.isInInbox()) th.moveToArchive();
    });
  } finally {
    lock.releaseLock();
  }
}
