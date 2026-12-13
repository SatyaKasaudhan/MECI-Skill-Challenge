/**
 * Event CRUD & Dynamic Workshop Controls
 */
function getPublicEvent(eventId) {
  const events = getSheetRowsAsObjects_(CONFIG.SHEETS.EVENTS);
  const found = events.filter(function (e) { return e.EventID === eventId; })[0] || events[0];
  if (!found) return null;
  const students = getSheetRowsAsObjects_(CONFIG.SHEETS.STUDENTS).filter(function (s) {
    return s.EventID === found.EventID;
  });
  found.RegisteredCount = students.length;
  return found;
}

function updateEventStatus(adminToken, eventId, field, value) {
  if (!verifySession_(adminToken, 'ADMIN')) return { ok: false, error: 'Unauthorized' };
  const sheet = getSpreadsheet_().getSheetByName(CONFIG.SHEETS.EVENTS);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const colIdx = headers.indexOf(field);
  if (colIdx === -1) return { ok: false, error: 'Invalid field' };
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === eventId) {
      sheet.getRange(i + 1, colIdx + 1).setValue(sanitizeCell_(value));
      invalidateCache_(CONFIG.SHEETS.EVENTS);
      logActivity_(eventId, 'EVENT_UPDATED', 'ADMIN', field + '=' + value);
      return { ok: true };
    }
  }
  return { ok: false, error: 'Event not found' };
}
