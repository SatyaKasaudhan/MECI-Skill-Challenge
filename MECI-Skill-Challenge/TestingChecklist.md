# MECI Skill Challenge — Pre-Workshop Verification Checklist

Run through each test case before arriving at the university/college auditorium:

- [ ] **New Registration**: Open event URL, enter English/Hindi name, valid 10-digit Indian mobile (6–9 prefix), confirm name, submit -> Participant ID `MECI-YYYY-00001` generated.
- [ ] **Duplicate Registration**: Re-submit the same mobile number on the same event -> Blocked cleanly with clear message and Resume option.
- [ ] **Invalid Mobile Number**: Enter `1234567890` or 9 digits -> Rejected both client-side and server-side.
- [ ] **Quiz Locked State**: Before instructor activates quiz, dashboard displays lock notice and polls gently with backoff.
- [ ] **Quiz Activated**: Admin switches Quiz Status to `ACTIVE` -> Participant dashboard unlocks automatically.
- [ ] **Network Interruption Recovery**: Toggle offline mode mid-quiz, select answers -> Saved locally and synced automatically upon reconnection.
- [ ] **Quiz Timeout**: When server deadline expires, quiz auto-submits and scores server-side.
- [ ] **Duplicate Submission Prevention**: Second submit call returns existing result cleanly without double-counting.
- [ ] **Score Calculation**: Verify server-side marks, percentage, negative marking (when enabled), and performance category.
- [ ] **Certificate Generation (English, Hindi & Long Names)**: Download A4 Landscape PDF with Hindi Devanagari name and a 38-character name -> Font scales cleanly inside borders.
- [ ] **QR Verification & Revocation**: Scan certificate QR -> Opens `/verify?token=...` showing VALID. Revoke in Admin -> Refresh verification page -> Shows REVOKED.
- [ ] **Unauthorized Admin Access**: Request `/api/admin/overview` without Bearer token -> Returns HTTP 401.
- [ ] **Multiple Workshop Events**: Duplicate event -> Separate registration link, QR code, leaderboard, and student roster.
- [ ] **Admission Enquiry**: Book Free Demo Class after certificate download -> Appears immediately in Admin -> Admission Leads.
