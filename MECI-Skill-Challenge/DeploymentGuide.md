# MECI Skill Challenge — चरण-दर-चरण डिप्लॉयमेंट गाइड (हिंदी में)

**संस्थान:** मार्वलस एजुकेशन कंप्यूटर इंस्टीट्यूट (MECI), बर्डपुर, सिद्धार्थनगर, उत्तर प्रदेश  
**निदेशक:** सत्य कसौधन

---

## भाग 1: Google Sheets और Google Apps Script सेटअप (जीरो-कॉस्ट)

1. अपने Google अकाउंट से [sheets.google.com](https://sheets.google.com) खोलें और एक नई स्प्रेडशीट बनाएं जिसका नाम **MECI Skill Challenge Database** रखें। (इस शीट को **Private / Restricted** ही रखें।)
2. मेनू में **Extensions -> Apps Script** पर क्लिक करें।
3. इस फोल्डर की सभी `.gs` फाइलें (`Config.gs`, `Database.gs`, `Authentication.gs`, `Code.gs`, `Registration.gs`, `Events.gs`, `Quiz.gs`, `Results.gs`, `Certificates.gs`, `Analytics.gs`, `Leads.gs`) और `.html` फाइलें Apps Script एडिटर में जोड़ें।
4. Project Settings में **"Show appsscript.json manifest file in editor"** चालू करें और `appsscript.json` का कोड पेस्ट करें।
5. एडिटर में ऊपर फंक्शन चुनें: `setupDatabase` और **Run** पर क्लिक करें। पहली बार Google अनुमति (Authorization) मांगेगा — **Review Permissions -> Allow** करें।
   - यह स्वतः सभी 12 वर्कशीट्स (`Events`, `Students`, `Questions`, आदि) और नमूना वर्कशॉप (`MECI-2026-001`) बना देगा।
6. `QuestionBank.csv` को **Questions** शीट में **File -> Import -> Upload -> Replace data at selected cell (A1)** द्वारा इम्पोर्ट करें। इससे सभी 100 द्विभाषी प्रश्न लोड हो जाएंगे।
7. एडमिन पासवर्ड सेट करने के लिए `Authentication.gs` में `setAdminPassphrase('अपना_मजबूत_पासवर्ड')` एक बार चलाएं।
8. ऊपर दाईं ओर **Deploy -> New deployment -> Web app** चुनें:
   - **Execute as:** Me (आपका Google अकाउंट)
   - **Who has access:** Anyone (ताकि छात्र बिना Google लॉगिन के QR स्कैन कर सकें)
   - **Deploy** पर क्लिक करें और प्राप्त **Web App URL** को कॉपी करें।

---

## भाग 2: लाइव MECI वेब ऐप को Google Sheets से जोड़ना (सर्वश्रेष्ठ प्रदर्शन)

1. इस MECI Skill Challenge ऐप के **Admin Dashboard -> Settings** में जाएं।
2. **Google Apps Script Webhook URL** बॉक्स में ऊपर कॉपी किया गया `https://script.google.com/macros/s/.../exec` लिंक पेस्ट करके **Save Settings** करें।
3. अब हर नया छात्र पंजीकरण, क्विज स्कोर, सर्टिफिकेट रिकॉर्ड और एडमिशन लीड स्वतः आपकी Google Sheet में भी सुरक्षित होता रहेगा।

---

## भाग 3: अपनी Odoo वेबसाइट पर जोड़ना

- **आधिकारिक वेबसाइट:** `https://marvellous-eucation.odoo.com/`
- **सुझाया गया लिंक:** `https://marvellous-eucation.odoo.com/skill-challenge`
- **सर्टिफिकेट सत्यापन लिंक:** `https://marvellous-eucation.odoo.com/verify-certificate`
- Odoo Website -> Configuration -> Redirects में `/skill-challenge` से अपने डिप्लॉय किए गए ऐप के URL पर रीडायरेक्ट लगाएं। मोबाइल छात्रों के लिए यह सबसे तेज और भरोसेमंद तरीका है।

---

## भाग 4: भविष्य के नए कॉलेज / स्कूल वर्कशॉप के लिए उपयोग

1. **Admin Dashboard -> Manage Events** में जाएं।
2. **Create Event** या किसी पुराने इवेंट पर **Duplicate** क्लिक करें (जैसे `COLLEGE-2026-002` या `SCHOOL-2026-003`)।
3. संस्थान का नाम, तारीख और यदि स्कूल के छोटे छात्र हों तो **Minor / Guardian Consent** विकल्प चालू करें।
4. इवेंट का **QR Code PNG** डाउनलोड करें या सीधे **Projector Mode** खोलें!
