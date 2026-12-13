/**
 * Server-Validated Admin Authentication & Participant Session Tokens
 * Set ADMIN_EMAILS and ADMIN_PASSPHRASE_HASH in Apps Script -> Project Settings -> Script Properties.
 */
function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input));
  return digest.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

function generateSecureToken_() {
  return sha256Hex_(Utilities.getUuid() + '-' + Date.now() + '-' + Math.random());
}

/**
 * Run once from Apps Script editor to configure your Admin Passphrase securely in Script Properties.
 */
function setAdminPassphrase(plainPassphrase) {
  if (!plainPassphrase || plainPassphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters.');
  }
  const salt = Utilities.getUuid();
  const hash = sha256Hex_(salt + ':' + plainPassphrase);
  PropertiesService.getScriptProperties().setProperties({
    ADMIN_SALT: salt,
    ADMIN_HASH: hash,
  });
  Logger.log('Admin passphrase configured securely in Script Properties.');
}

function verifyAdminLogin_(passphrase) {
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty('ADMIN_SALT');
  const expected = props.getProperty('ADMIN_HASH');
  if (!salt || !expected) {
    return { ok: false, error: 'Admin passphrase not configured in Script Properties.' };
  }
  const actual = sha256Hex_(salt + ':' + String(passphrase || ''));
  if (actual !== expected) {
    return { ok: false, error: 'Invalid credentials.' };
  }
  const token = generateSecureToken_();
  createSession_(token, 'ADMIN', 'ADMIN', '');
  return { ok: true, token: token };
}

function createSession_(rawToken, role, actorId, eventId) {
  const expiresMs = Date.now() + 12 * 60 * 60 * 1000;
  appendRowLocked_(CONFIG.SHEETS.SESSIONS, [
    sha256Hex_(rawToken),
    role,
    actorId,
    eventId || '',
    expiresMs,
    istNow_(),
  ]);
}

function verifySession_(rawToken, expectedRole) {
  if (!rawToken) return null;
  const targetHash = sha256Hex_(rawToken);
  const rows = getSheetRowsAsObjects_(CONFIG.SHEETS.SESSIONS);
  const now = Date.now();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].TokenHash === targetHash && Number(rows[i].ExpiresAtMs) > now) {
      if (!expectedRole || rows[i].Role === expectedRole) {
        return rows[i];
      }
    }
  }
  return null;
}
