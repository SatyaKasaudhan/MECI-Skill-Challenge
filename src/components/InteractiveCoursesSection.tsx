import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { Lang, PublicSettings } from '../types';

export interface CourseCatalogItem {
  name: string;
  duration: string;
  highlight: string;
  oneTimeFee?: number;
  monthlyFee?: number;
  months?: number;
  benefits?: string[];
  overviewEn?: string;
  overviewHi?: string;
  eligibilityEn?: string;
  eligibilityHi?: string;
  careersEn?: string[];
  careersHi?: string[];
}

interface CourseEnrichment {
  matchKeys: string[];
  kickerEn: string;
  kickerHi: string;
  fullTitleEn: string;
  fullTitleHi: string;
  overviewEn: string;
  overviewHi: string;
  eligibilityEn: string;
  eligibilityHi: string;
  scheduleEn: string;
  scheduleHi: string;
  modulesEn: string[];
  modulesHi: string[];
  careersEn: string[];
  careersHi: string[];
}

const COURSE_ENRICHMENTS: CourseEnrichment[] = [
  {
    matchKeys: ['adca'],
    kickerEn: 'Flagship Career Diploma',
    kickerHi: 'सबसे लोकप्रिय डिप्लोमा प्रोग्राम',
    fullTitleEn: 'ADCA – Advance Diploma in Computer Applications',
    fullTitleHi: 'ADCA – एडवांस डिप्लोमा इन कंप्यूटर एप्लीकेशंस',
    overviewEn:
      'Our most comprehensive 1-year career diploma covering Office Automation, Tally Prime with GST, Graphic Design, CCC preparation, Advanced Excel, and practical AI productivity workflows.',
    overviewHi:
      'हमारा सबसे लोकप्रिय 1-वर्षीय करियर डिप्लोमा जिसमें ऑफिस ऑटोमेशन, टैली प्राइम (GST), ग्राफिक डिजाइनिंग, CCC तैयारी, एडवांस्ड एक्सेल और प्रैक्टिकल AI टूल्स शामिल हैं।',
    eligibilityEn: '10th / 12th / Any Stream',
    eligibilityHi: '10वीं / 12वीं / कोई भी संकाय',
    scheduleEn: 'Daily Practical Lab + Theory',
    scheduleHi: 'दैनिक प्रैक्टिकल लैब + थ्योरी',
    modulesEn: [
      'Computer Fundamentals & Windows',
      'MS Office (Word, Excel, PowerPoint)',
      'Tally Prime with GST & Billing',
      'CorelDRAW & Adobe Photoshop',
      'CCC Syllabus & Online Test Prep',
      'Advanced Excel & AI Productivity Basics',
    ],
    modulesHi: [
      'कंप्यूटर फंडामेंटल्स एवं विंडोज़',
      'MS Office (Word, Excel, PowerPoint)',
      'टैली प्राइम (GST) एवं बिलिंग',
      'कोरलड्रॉ एवं एडोब फोटोशॉप',
      'CCC पाठ्यक्रम एवं ऑनलाइन टेस्ट तैयारी',
      'एडवांस्ड एक्सेल व AI प्रोडक्टिविटी बेसिक्स',
    ],
    careersEn: ['Computer Operator', 'Account Assistant', 'Office Executive', 'Data Entry Specialist'],
    careersHi: ['कंप्यूटर ऑपरेटर', 'अकाउंट असिस्टेंट', 'ऑफिस एग्जीक्यूटिव', 'डेटा एंट्री विशेषज्ञ'],
  },
  {
    matchKeys: ['dca'],
    kickerEn: 'Foundation Diploma Program',
    kickerHi: 'फाउंडेशन डिप्लोमा प्रोग्राम',
    fullTitleEn: 'DCA – Diploma in Computer Applications',
    fullTitleHi: 'DCA – डिप्लोमा इन कंप्यूटर एप्लीकेशंस',
    overviewEn:
      'A job-focused 6-month foundation diploma built for students and office beginners to master everyday computing, MS Office documentation, internet utilities, and digital workflows.',
    overviewHi:
      'विद्यार्थियों और शुरुआती सीखने वालों के लिए 6 महीने का प्रैक्टिकल डिप्लोमा, जिसमें कंप्यूटर फंडामेंटल्स, MS Office, इंटरनेट और ऑफिस कार्यप्रणाली सिखाई जाती है।',
    eligibilityEn: '8th / 10th / 12th Pass',
    eligibilityHi: '8वीं / 10वीं / 12वीं उत्तीर्ण',
    scheduleEn: 'Daily Practical Lab + Projects',
    scheduleHi: 'दैनिक प्रैक्टिकल लैब + प्रोजेक्ट्स',
    modulesEn: [
      'Computer Hardware, OS & File Management',
      'MS Word Professional Document Formatting',
      'MS Excel Spreadsheets & Daily Reports',
      'MS PowerPoint Academic & Office Slides',
      'Internet, Email, Online Forms & Cyber Safety',
      'Hindi & English Typing Practice',
      'Practical Lab Assignments',
      'Verified Completion Diploma',
    ],
    modulesHi: [
      'कंप्यूटर हार्डवेयर, OS व फाइल प्रबंधन',
      'MS Word प्रोफेशनल डॉक्यूमेंट फॉर्मेटिंग',
      'MS Excel स्प्रेडशीट एवं दैनिक रिपोर्ट्स',
      'MS PowerPoint प्रेजेंटेशन डिजाइनिंग',
      'इंटरनेट, ईमेल, ऑनलाइन फॉर्म व साइबर सुरक्षा',
      'हिंदी व अंग्रेजी टाइपिंग अभ्यास',
      'प्रैक्टिकल लैब असाइनमेंट्स',
      'सत्यापित डिप्लोमा प्रमाणपत्र',
    ],
    careersEn: ['Office Assistant', 'Front Desk Executive', 'Data Entry Operator', 'CSC / E-Mitra Operator'],
    careersHi: ['ऑफिस असिस्टेंट', 'फ्रंट डेस्क एग्जीक्यूटिव', 'डेटा एंट्री ऑपरेटर', 'CSC / जनसेवा केंद्र ऑपरेटर'],
  },
  {
    matchKeys: ['ccc'],
    kickerEn: 'Government Exam Certification',
    kickerHi: 'सरकारी परीक्षा हेतु प्रमाणपत्र कोर्स',
    fullTitleEn: 'CCC – Course on Computer Concepts (NIELIT)',
    fullTitleHi: 'CCC – कोर्स ऑन कंप्यूटर कॉन्सेप्ट्स (NIELIT)',
    overviewEn:
      'Structured preparation aligned with the latest NIELIT CCC syllabus, including LibreOffice mastery, digital financial services, e-governance tools, and full-length CBT mock exams.',
    overviewHi:
      'नवीनतम NIELIT CCC पाठ्यक्रम के अनुसार पूर्ण तैयारी—जिसमें LibreOffice, डिजिटल बैंकिंग, ई-गवर्नेंस, साइबर सुरक्षा और कंप्यूटर आधारित मॉक टेस्ट शामिल हैं।',
    eligibilityEn: 'Open to All Students & Aspirants',
    eligibilityHi: 'सभी विद्यार्थियों एवं प्रतियोगियों के लिए',
    scheduleEn: 'Concept Classes + CBT Mock Tests',
    scheduleHi: 'कॉन्सेप्ट क्लास + CBT मॉक टेस्ट',
    modulesEn: [
      'Latest NIELIT CCC 9-Chapter Syllabus',
      'LibreOffice Writer, Calc & Impress',
      'Internet, WWW, Email & Social Media',
      'Digital Financial Tools (UPI, AEPS, NetBanking)',
      'E-Governance & FutureSkills Overview',
      'Chapter-Wise Objective MCQ Practice',
      'Full-Length Timed CBT Mock Tests',
      'Exam Registration & Admit Card Guidance',
    ],
    modulesHi: [
      'नवीनतम NIELIT CCC 9-अध्याय पाठ्यक्रम',
      'LibreOffice Writer, Calc व Impress',
      'इंटरनेट, WWW, ईमेल एवं सोशल मीडिया',
      'डिजिटल वित्तीय सेवाएं (UPI, AEPS, नेटबैंकिंग)',
      'ई-गवर्नेंस और फ्यूचर स्किल्स परिचय',
      'अध्यायवार ऑब्जेक्टिव MCQ अभ्यास',
      'फुल-लेंथ टाइम्ड CBT मॉक टेस्ट',
      'परीक्षा पंजीकरण व मार्गदर्शन सहायता',
    ],
    careersEn: ['UPSSSC / State Govt Exams', 'Clerk & Junior Assistant', 'Banking & Office Posts', 'Digital Literacy Proof'],
    careersHi: ['UPSSSC व राज्य सरकारी परीक्षाएं', 'क्लर्क एवं कनिष्ठ सहायक', 'बैंकिंग एवं ऑफिस पद', 'डिजिटल साक्षरता प्रमाण'],
  },
  {
    matchKeys: ['excel'],
    kickerEn: 'Analytics & Office Automation',
    kickerHi: 'डेटा एनालिटिक्स एवं ऑफिस ऑटोमेशन',
    fullTitleEn: 'Advanced Excel & Data Reporting',
    fullTitleHi: 'एडवांस्ड एक्सेल एवं डेटा रिपोर्टिंग',
    overviewEn:
      'Master corporate spreadsheet workflows from nested lookup formulas and PivotTables to interactive MIS dashboards, data cleaning, and automated reporting.',
    overviewHi:
      'कॉर्पोरेट स्तर की स्प्रेडशीट कार्यप्रणाली सीखें—एडवांस्ड फॉर्मूले, PivotTables, इंटरैक्टिव MIS डैशबोर्ड, डेटा क्लीनिंग और ऑटोमेटेड रिपोर्टिंग के साथ।',
    eligibilityEn: 'Basic Computer Knowledge Recommended',
    eligibilityHi: 'बेसिक कंप्यूटर ज्ञान उपयोगी',
    scheduleEn: '100% Hands-On Dataset Exercises',
    scheduleHi: '100% प्रैक्टिकल डेटासेट अभ्यास',
    modulesEn: [
      'XLOOKUP, VLOOKUP, INDEX-MATCH & Nested IF',
      'PivotTables, PivotCharts & Slicers',
      'Conditional Formatting & Data Validation',
      'Power Query & Automated Data Cleaning',
      'Interactive Business & Sales MIS Dashboards',
      'Shortcut Keys & Productivity Workflows',
      'Real-World Billing & Attendance Sheets',
      'Practical Assessment & Certificate',
    ],
    modulesHi: [
      'XLOOKUP, VLOOKUP, INDEX-MATCH व नेस्टेड IF',
      'PivotTables, PivotCharts एवं स्लाइसर्स',
      'कंडीशनल फॉर्मेटिंग व डेटा वैलिडेशन',
      'पावर क्वेरी एवं डेटा क्लीनिंग तकनीक',
      'इंटरैक्टिव बिजनेस व सेल्स MIS डैशबोर्ड',
      'शॉर्टकट कीज़ व तेज कार्य प्रणाली',
      'रियल-वर्ल्ड बिलिंग व अटेंडेंस शीट्स',
      'प्रैक्टिकल मूल्यांकन व प्रमाणपत्र',
    ],
    careersEn: ['MIS Executive', 'Operations Analyst', 'Office Coordinator', 'Inventory & Sales Reporting'],
    careersHi: ['MIS एग्जीक्यूटिव', 'ऑपरेशंस एनालिस्ट', 'ऑफिस कोऑर्डिनेटर', 'इन्वेंट्री व सेल्स रिपोर्टिंग'],
  },
  {
    matchKeys: ['tally', 'gst'],
    kickerEn: 'Accounting & Taxation Track',
    kickerHi: 'अकाउंटिंग एवं टैक्सेशन कोर्स',
    fullTitleEn: 'Tally Prime with GST & Practical Accounting',
    fullTitleHi: 'टैली प्राइम (GST) एवं प्रैक्टिकल अकाउंटिंग',
    overviewEn:
      'Learn end-to-end business accounting in Tally Prime—from voucher entries, inventory and GST invoicing to e-Way bills, TDS basics, payroll, and GST return reconciliation.',
    overviewHi:
      'टैली प्राइम में संपूर्ण बिजनेस अकाउंटिंग सीखें—वाउचर एंट्री, इन्वेंट्री, GST इनवॉइसिंग, ई-वे बिल, पेरोल, बैंकिंग और GST रिटर्न मिलान तक।',
    eligibilityEn: '10th / 12th / Commerce & Non-Commerce',
    eligibilityHi: '10वीं / 12वीं / कॉमर्स एवं अन्य संकाय',
    scheduleEn: 'Real Business Voucher Case Studies',
    scheduleHi: 'वास्तविक बिजनेस वाउचर केस स्टडीज',
    modulesEn: [
      'Accounting Principles & Company Creation',
      'Ledger, Groups & Daily Voucher Entries',
      'Inventory, Stock Batches & Godown Control',
      'GST Invoicing (CGST, SGST, IGST) & E-Way Bill',
      'GSTR-1, GSTR-2B & GSTR-3B Reports',
      'Banking Reconciliation & Cheque Printing',
      'Payroll, Salary Slip & TDS Basics',
      'Balance Sheet & P&L Finalization',
    ],
    modulesHi: [
      'अकाउंटिंग सिद्धांत व कंपनी निर्माण',
      'लेजर, ग्रुप्स व दैनिक वाउचर एंट्रीज',
      'इन्वेंट्री, स्टॉक बैच एवं गोदाम प्रबंधन',
      'GST इनवॉइसिंग (CGST, SGST, IGST) व ई-वे बिल',
      'GSTR-1, GSTR-2B एवं GSTR-3B रिपोर्ट्स',
      'बैंक रिकंसिलिएशन व चेक प्रिंटिंग',
      'पेरोल, सैलरी स्लिप व TDS की मूल बातें',
      'बैलेंस शीट व लाभ-हानि खाता तैयार करना',
    ],
    careersEn: ['Junior Accountant', 'GST Billing Operator', 'Accounts Executive', 'Retail / Wholesale Back-Office'],
    careersHi: ['जूनियर अकाउंटेंट', 'GST बिलिंग ऑपरेटर', 'अकाउंट्स एग्जीक्यूटिव', 'रिटेल / होलसेल बैक-ऑफिस'],
  },
  {
    matchKeys: ['graphic', 'design'],
    kickerEn: 'Creative Visual Design',
    kickerHi: 'क्रिएटिव विजुअल डिजाइनिंग',
    fullTitleEn: 'Graphic Designing (CorelDRAW & Photoshop)',
    fullTitleHi: 'ग्राफिक डिजाइनिंग (CorelDRAW एवं Photoshop)',
    overviewEn:
      'Build commercial print and social media designs from scratch using CorelDRAW and Adobe Photoshop—covering logos, banners, flex layouts, photo retouching, and brand kits.',
    overviewHi:
      'CorelDRAW और Adobe Photoshop की मदद से प्रिंट मीडिया और सोशल मीडिया के लिए प्रोफेशनल लोगो, बैनर, फ्लेक्स, विजिटिंग कार्ड व फोटो एडिटिंग सीखें।',
    eligibilityEn: 'Creative Interest · Any Academic Stream',
    eligibilityHi: 'रचनात्मक रुचि · कोई भी संकाय',
    scheduleEn: 'Studio-Style Project Assignments',
    scheduleHi: 'स्टूडियो-स्टाइल प्रोजेक्ट असाइनमेंट्स',
    modulesEn: [
      'Design Principles, Color Theory & Typography',
      'CorelDRAW Vector Logos, Cards & Brochures',
      'Flex Banners, Posters & Print-Ready CMYK Setup',
      'Adobe Photoshop Layers, Masking & Retouching',
      'Social Media Creatives & YouTube Thumbnails',
      'Hindi / English Commercial DTP Layouts',
      'Client Brief to Final Export Workflow',
      'Personal Design Portfolio Creation',
    ],
    modulesHi: [
      'डिजाइन सिद्धांत, कलर थ्योरी व टाइपोग्राफी',
      'CorelDRAW में वेक्टर लोगो, कार्ड व ब्रोशर',
      'फ्लेक्स बैनर, पोस्टर व प्रिंट-रेडी CMYK सेटअप',
      'एडोब फोटोशॉप लेयर्स, मास्किंग व रिटचिंग',
      'सोशल मीडिया क्रिएटिव्स व यूट्यूब थंबनेल',
      'हिंदी / अंग्रेजी कमर्शियल DTP लेआउट्स',
      'क्लाइंट ब्रीफ से फाइनल एक्सपोर्ट वर्कफ़्लो',
      'व्यक्तिगत डिजाइन पोर्टफोलियो निर्माण',
    ],
    careersEn: ['Graphic Designer', 'DTP & Print Operator', 'Social Media Designer', 'Freelance Brand Creator'],
    careersHi: ['ग्राफिक डिजाइनर', 'DTP एवं प्रिंट ऑपरेटर', 'सोशल मीडिया डिजाइनर', 'फ्रीलांस ब्रांड क्रिएटर'],
  },
  {
    matchKeys: ['video', 'editing'],
    kickerEn: 'Creator & Media Production',
    kickerHi: 'क्रिएटर एवं मीडिया प्रोडक्शन',
    fullTitleEn: 'Video Editing & Motion Graphics',
    fullTitleHi: 'वीडियो एडिटिंग एवं मोशन ग्राफिक्स',
    overviewEn:
      'Learn modern timeline editing for Instagram Reels, YouTube videos, promotional promos, and event highlights—covering sound sync, animated captions, transitions, and color grading.',
    overviewHi:
      'इंस्टाग्राम रील्स, यूट्यूब वीडियो, प्रमोशनल एड और इवेंट वीडियो के लिए आधुनिक टाइमलाइन एडिटिंग, साउंड मिक्सिंग, मोशन टाइटल्स और कलर ग्रेडिंग सीखें।',
    eligibilityEn: 'Students, Creators & Aspiring Editors',
    eligibilityHi: 'विद्यार्थी, क्रिएटर्स व वीडियो एडिटर्स',
    scheduleEn: 'Real Footage Editing Lab Sessions',
    scheduleHi: 'रियल फुटेज एडिटिंग लैब सत्र',
    modulesEn: [
      'Timeline Editing, Cuts & Storytelling Pacing',
      'Short-Form Reels & YouTube Long-Form Formats',
      'Animated Lower-Thirds, Captions & Motion Titles',
      'Audio Cleanup, Voiceover & Music Beat Sync',
      'Color Correction & Cinematic Grading Basics',
      'Green Screen (Chroma Key) & Masking Effects',
      'Export Presets for 4K, YouTube & Instagram',
      'Showreel & Freelance Delivery Workflow',
    ],
    modulesHi: [
      'टाइमलाइन एडिटिंग, कट्स व स्टोरीटेलिंग पेसिंग',
      'शॉर्ट-फॉर्म रील्स एवं यूट्यूब लॉन्ग-फॉर्म एडिटिंग',
      'एनिमेटेड कैप्शन, लोअर-थर्ड व मोशन टाइटल्स',
      'ऑडियो क्लीनअप, वॉइसओवर व म्यूजिक बीट सिंक',
      'कलर करेक्शन और सिनेमैटिक ग्रेडिंग',
      'ग्रीन स्क्रीन (क्रोमा की) व मास्किंग इफेक्ट्स',
      '4K, यूट्यूब व इंस्टाग्राम एक्सपोर्ट सेटिंग्स',
      'शोरील एवं फ्रीलांस डिलीवरी वर्कफ़्लो',
    ],
    careersEn: ['Video Editor', 'YouTube Channel Producer', 'Reels & Ad Content Editor', 'Studio Post-Production'],
    careersHi: ['वीडियो एडिटर', 'यूट्यूब चैनल प्रोड्यूसर', 'रील्स व एड कंटेंट एडिटर', 'स्टूडियो पोस्ट-प्रोडक्शन'],
  },
  {
    matchKeys: ['artificial intelligence', 'ai'],
    kickerEn: 'Next-Gen Career Skills',
    kickerHi: 'आधुनिक AI करियर कौशल',
    fullTitleEn: 'Artificial Intelligence & Prompt Engineering',
    fullTitleHi: 'आर्टिफिशियल इंटेलिजेंस एवं प्रॉम्प्ट इंजीनियरिंग',
    overviewEn:
      'Harness practical generative AI tools to write better documents, automate spreadsheets, create presentations, accelerate study/research, and build modern digital workflows safely.',
    overviewHi:
      'व्यावहारिक जनरेटिव AI टूल्स का सही उपयोग सीखें—बेहतर प्रॉम्प्ट लेखन, डॉक्यूमेंट व एक्सेल ऑटोमेशन, प्रेजेंटेशन निर्माण, अध्ययन सहायता और सुरक्षित AI कार्यप्रणाली।',
    eligibilityEn: 'Students, Teachers & Working Professionals',
    eligibilityHi: 'विद्यार्थी, शिक्षक एवं कामकाजी पेशेवर',
    scheduleEn: 'Live Tool Demos + Guided Labs',
    scheduleHi: 'लाइव टूल डेमो + गाइडेड लैब अभ्यास',
    modulesEn: [
      'How Modern Generative AI Works (Practical View)',
      'Structured Prompt Engineering Frameworks',
      'AI for MS Word, Excel Formulas & Presentations',
      'AI Research, Study Notes & Bilingual Translation',
      'Visual & Creative Content Workflows with AI',
      'Resume Building & Interview Preparation via AI',
      'Fact-Checking, Privacy & Ethical AI Safety',
      'Capstone Personal AI Productivity Toolkit',
    ],
    modulesHi: [
      'आधुनिक जनरेटिव AI कैसे काम करता है',
      'संरचित प्रॉम्प्ट इंजीनियरिंग तकनीक',
      'MS Word, Excel फॉर्मूले व प्रेजेंटेशन में AI',
      'AI रिसर्च, स्टडी नोट्स व द्विभाषी अनुवाद',
      'AI के साथ विजुअल व क्रिएटिव कंटेंट निर्माण',
      'AI से रिज्यूमे निर्माण व इंटरव्यू तैयारी',
      'फैक्ट-चेकिंग, प्राइवेसी व सुरक्षित AI उपयोग',
      'व्यक्तिगत AI प्रोडक्टिविटी टूलकिट प्रोजेक्ट',
    ],
    careersEn: ['AI-Enabled Office Executive', 'Digital Content Specialist', 'Prompt Workflow Assistant', 'Modern Freelancer'],
    careersHi: ['AI-सक्षम ऑफिस एग्जीक्यूटिव', 'डिजिटल कंटेंट विशेषज्ञ', 'प्रॉम्प्ट वर्कफ़्लो असिस्टेंट', 'आधुनिक फ्रीलांसर'],
  },
  {
    matchKeys: ['web', 'html', 'development'],
    kickerEn: 'Coding & Portfolio Track',
    kickerHi: 'कोडिंग एवं वेबसाइट डेवलपमेंट',
    fullTitleEn: 'Web Development (HTML5, CSS3 & JavaScript)',
    fullTitleHi: 'वेब डेवलपमेंट (HTML5, CSS3 एवं JavaScript)',
    overviewEn:
      'Code responsive, mobile-friendly websites from scratch using modern HTML5, CSS3 Flexbox/Grid, and interactive JavaScript—finishing with your own live published portfolio site.',
    overviewHi:
      'शुरुआत से रिस्पॉन्सिव और मोबाइल-फ्रेंडली वेबसाइट बनाना सीखें—आधुनिक HTML5, CSS3 Flexbox/Grid और इंटरैक्टिव JavaScript के साथ अपना लाइव पोर्टफोलियो पब्लिश करें।',
    eligibilityEn: '10th / 12th / College Students (No Prior Coding Needed)',
    eligibilityHi: '10वीं / 12वीं / कॉलेज छात्र (कोडिंग अनुभव आवश्यक नहीं)',
    scheduleEn: 'Code-Along Labs + Live Mini Projects',
    scheduleHi: 'कोड-अलोंग लैब + लाइव मिनी प्रोजेक्ट्स',
    modulesEn: [
      'Semantic HTML5 Page Structure & Forms',
      'Modern CSS3 Layouts (Flexbox & Grid)',
      'Mobile-First Responsive Web Design',
      'JavaScript Fundamentals & DOM Interactivity',
      'Interactive Menus, Sliders & Form Validation',
      'UI Styling & Performance Best Practices',
      'GitHub & Live Static Website Hosting',
      'Live Personal Portfolio & Business Site Project',
    ],
    modulesHi: [
      'सिमैंटिक HTML5 पेज संरचना एवं फॉर्म्स',
      'आधुनिक CSS3 लेआउट्स (Flexbox व Grid)',
      'मोबाइल-फर्स्ट रिस्पॉन्सिव वेब डिजाइन',
      'JavaScript फंडामेंटल्स व DOM इंटरैक्टिविटी',
      'इंटरैक्टिव मेन्यू, स्लाइडर व फॉर्म वैलिडेशन',
      'UI स्टाइलिंग एवं परफॉर्मेंस अभ्यास',
      'GitHub व लाइव वेबसाइट होस्टिंग',
      'लाइव पर्सनल पोर्टफोलियो व बिजनेस वेबसाइट प्रोजेक्ट',
    ],
    careersEn: ['Junior Front-End Developer', 'Web Designer', 'Freelance Website Builder', 'Technical Support Associate'],
    careersHi: ['जूनियर फ्रंट-एंड डेवलपर', 'वेब डिजाइनर', 'फ्रीलांस वेबसाइट बिल्डर', 'टेक्निकल सपोर्ट एसोसिएट'],
  },
];

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function findEnrichment(courseName: string): CourseEnrichment | null {
  const normalized = courseName.trim().toLowerCase();
  for (const item of COURSE_ENRICHMENTS) {
    if (item.matchKeys.some((key) => normalized === key || normalized.includes(key))) {
      return item;
    }
  }
  return null;
}

interface InteractiveCoursesSectionProps {
  lang: Lang;
  settings: PublicSettings;
  coursesCatalog: CourseCatalogItem[];
  featuredBenefits: string[];
  oneTimeFee: number;
  monthlyFee: number;
  months: number;
  phoneNumbers: Array<{ label: string; href: string }>;
  cleanWa: string;
}

export function InteractiveCoursesSection({
  lang,
  settings,
  coursesCatalog,
  featuredBenefits,
  oneTimeFee,
  monthlyFee,
  months,
  phoneNumbers,
  cleanWa,
}: InteractiveCoursesSectionProps) {
  // Always ensure at least the featured course exists even if catalog JSON is empty
  const effectiveCourses = useMemo<CourseCatalogItem[]>(() => {
    if (coursesCatalog.length > 0) return coursesCatalog;
    return [
      {
        name: settings.featuredCourseName || 'ADCA',
        duration: `${months} Months`,
        highlight: 'Complete Office, Tally Prime, Design, CCC, Excel & AI Basics',
      },
    ];
  }, [coursesCatalog, settings.featuredCourseName, months]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const detailPanelRef = useRef<HTMLDivElement | null>(null);

  const safeIndex = selectedIndex < effectiveCourses.length ? selectedIndex : 0;
  const activeCourse = effectiveCourses[safeIndex];
  const enrichment = useMemo(() => findEnrichment(activeCourse.name), [activeCourse.name]);

  const isFeaturedAdca = useMemo(() => {
    const n = activeCourse.name.trim().toLowerCase();
    const feat = (settings.featuredCourseName || 'adca').trim().toLowerCase();
    return safeIndex === 0 && (n.includes('adca') || feat.includes(n));
  }, [activeCourse.name, safeIndex, settings.featuredCourseName]);

  const resolvedOneTimeFee = activeCourse.oneTimeFee ?? (isFeaturedAdca ? oneTimeFee : undefined);
  const resolvedMonthlyFee = activeCourse.monthlyFee ?? (isFeaturedAdca ? monthlyFee : undefined);
  const resolvedMonths = activeCourse.months ?? (isFeaturedAdca ? months : undefined);
  const hasExplicitFees =
    typeof resolvedOneTimeFee === 'number' &&
    resolvedOneTimeFee > 0 &&
    typeof resolvedMonthlyFee === 'number' &&
    resolvedMonthlyFee > 0;
  const monthlyTotal = hasExplicitFees && resolvedMonths ? resolvedMonthlyFee * resolvedMonths : 0;

  const displayTitle = isFeaturedAdca
    ? settings.featuredCourseName || `${activeCourse.name} – ${activeCourse.duration}`
    : `${activeCourse.name} – ${activeCourse.duration}`;

  const displaySubtitle = enrichment
    ? lang === 'hi'
      ? enrichment.fullTitleHi
      : enrichment.fullTitleEn
    : `${settings.instituteName} · ${settings.location}`;

  const displayKicker = enrichment
    ? lang === 'hi'
      ? enrichment.kickerHi
      : enrichment.kickerEn
    : lang === 'hi'
    ? 'चयनित करियर कोर्स'
    : 'Selected Career Program';

  const displayOverview =
    (lang === 'hi' ? activeCourse.overviewHi : activeCourse.overviewEn) ||
    (enrichment ? (lang === 'hi' ? enrichment.overviewHi : enrichment.overviewEn) : activeCourse.highlight);

  const displayChecklist = useMemo(() => {
    if (Array.isArray(activeCourse.benefits) && activeCourse.benefits.length > 0) {
      return activeCourse.benefits;
    }
    if (isFeaturedAdca && featuredBenefits.length > 0) {
      return featuredBenefits;
    }
    if (enrichment) {
      return lang === 'hi' ? enrichment.modulesHi : enrichment.modulesEn;
    }
    return activeCourse.highlight
      .split(/,|&/)
      .map((part) => part.trim())
      .filter(Boolean);
  }, [activeCourse.benefits, activeCourse.highlight, enrichment, featuredBenefits, isFeaturedAdca, lang]);

  const displayCareers = useMemo(() => {
    const custom = lang === 'hi' ? activeCourse.careersHi : activeCourse.careersEn;
    if (Array.isArray(custom) && custom.length > 0) return custom;
    if (enrichment) return lang === 'hi' ? enrichment.careersHi : enrichment.careersEn;
    return [];
  }, [activeCourse.careersEn, activeCourse.careersHi, enrichment, lang]);

  const selectCourse = (nextIdx: number, shouldScrollOnMobile = true) => {
    if (nextIdx === safeIndex) return;
    setDirection(nextIdx > safeIndex ? 1 : -1);
    setSelectedIndex(nextIdx);
    if (shouldScrollOnMobile && typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const handleStep = (delta: number) => {
    const total = effectiveCourses.length;
    const nextIdx = (safeIndex + delta + total) % total;
    setDirection(delta >= 0 ? 1 : -1);
    setSelectedIndex(nextIdx);
  };

  const waCourseText = encodeURIComponent(
    `Hello MECI, I would like complete admission, syllabus, and fee details for the ${activeCourse.name} (${activeCourse.duration}) course.`
  );

  return (
    <section id="courses" className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-14 sm:py-16">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold text-[#DC2626] tracking-wide">
              {lang === 'hi' ? 'प्रैक्टिकल करियर कोर्सेस' : 'Career Programs at MECI'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white [text-wrap:balance]">
              {lang === 'hi'
                ? 'जॉब-रेडी कंप्यूटर डिप्लोमा एवं सर्टिफिकेशन कोर्सेस'
                : 'Job-Ready Computer Diplomas & Practical Skill Courses'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              {lang === 'hi'
                ? 'किसी भी कोर्स पर क्लिक करें और उसका पूरा विवरण, पाठ्यक्रम, अवधि और करियर अवसर तुरंत साइड पैनल में देखें।'
                : 'Click any course to inspect its full syllabus highlights, eligibility, duration, and career outcomes live in the detail panel.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {cleanWa && (
              <a
                href={`https://wa.me/${cleanWa}?text=${waCourseText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 min-h-[42px] whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{lang === 'hi' ? 'WhatsApp जानकारी' : 'WhatsApp Enquiry'}</span>
              </a>
            )}
            {phoneNumbers[0] && (
              <a
                href={`tel:${phoneNumbers[0].href}`}
                className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 min-h-[42px] whitespace-nowrap transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>Call {phoneNumbers[0].label}</span>
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Dynamic Animated Course Detail Showcase */}
          <div
            ref={detailPanelRef}
            className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] p-6 sm:p-7 overflow-hidden"
          >
            {/* Top Utility Row: Index + Prev/Next Switcher */}
            <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 min-w-0">
                <span className="font-mono font-bold tabular-nums text-[#DC2626]">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(effectiveCourses.length).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#101014] dark:text-zinc-200 truncate">{displayKicker}</span>
              </div>

              {effectiveCourses.length > 1 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label={lang === 'hi' ? 'पिछला कोर्स देखें' : 'Previous course'}
                    className="h-9 w-9 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] hover:border-[#DC2626] text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#DC2626]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label={lang === 'hi' ? 'अगला कोर्स देखें' : 'Next course'}
                    className="h-9 w-9 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] hover:border-[#DC2626] text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#DC2626]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Animated Swapping Detail Body */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${activeCourse.name}-${safeIndex}`}
                initial={{ opacity: 0, x: direction * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -16 }}
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="space-y-5"
              >
                <div className="space-y-1.5">
                  <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#101014] dark:text-white leading-tight">
                    {displayTitle}
                  </h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    {displaySubtitle}
                  </p>
                  <p className="pt-1 text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
                    {displayOverview}
                  </p>
                </div>

                {/* Key Metrics Grid: Fee Breakdown (for ADCA / priced courses) OR Duration & Eligibility */}
                {hasExplicitFees ? (
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-zinc-800">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {lang === 'hi' ? 'वन-टाइम फीस' : 'One-Time Fee'}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#DC2626]">
                        ₹{resolvedOneTimeFee!.toLocaleString('en-IN')}
                      </p>
                      {monthlyTotal > resolvedOneTimeFee! && (
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                          {lang === 'hi'
                            ? `बचत ₹${(monthlyTotal - resolvedOneTimeFee!).toLocaleString('en-IN')}`
                            : `Save ₹${(monthlyTotal - resolvedOneTimeFee!).toLocaleString('en-IN')}`}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {lang === 'hi' ? 'मासिक किस्त' : 'Monthly Plan'}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#101014] dark:text-white">
                        ₹{resolvedMonthlyFee!.toLocaleString('en-IN')}
                        <span className="text-xs font-normal text-slate-500">/mo</span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                        {resolvedMonths} months (₹{monthlyTotal.toLocaleString('en-IN')})
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-zinc-800">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                        <span>{lang === 'hi' ? 'कोर्स अवधि' : 'Course Duration'}</span>
                      </p>
                      <p className="mt-1 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-[#DC2626]">
                        {activeCourse.duration}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {enrichment
                          ? lang === 'hi'
                            ? enrichment.scheduleHi
                            : enrichment.scheduleEn
                          : lang === 'hi'
                          ? 'प्रैक्टिकल लैब एवं मार्गदर्शन'
                          : 'Practical Lab & Guided Practice'}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                        <span>{lang === 'hi' ? 'योग्यता' : 'Eligibility'}</span>
                      </p>
                      <p className="mt-1 text-sm font-bold text-[#101014] dark:text-white leading-snug">
                        {(lang === 'hi' ? activeCourse.eligibilityHi : activeCourse.eligibilityEn) ||
                          (enrichment
                            ? lang === 'hi'
                              ? enrichment.eligibilityHi
                              : enrichment.eligibilityEn
                            : lang === 'hi'
                            ? 'सभी विद्यार्थियों के लिए'
                            : 'Open to Students & Beginners')}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {lang === 'hi' ? 'ताजा बैच व फीस हेतु कॉल करें' : 'Call desk for latest batch fee'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Syllabus Modules / Included Benefits Checklist */}
                {displayChecklist.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#DC2626]" />
                      <span>
                        {isFeaturedAdca
                          ? lang === 'hi'
                            ? 'मुख्य सुविधाएँ एवं शामिल लाभ'
                            : 'Included Benefits & Highlights'
                          : lang === 'hi'
                          ? 'आप इस कोर्स में क्या सीखेंगे'
                          : 'What You Will Learn'}
                      </span>
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2 text-xs text-slate-700 dark:text-zinc-300">
                      {displayChecklist.map((item, itemIdx) => (
                        <motion.li
                          key={`${item}-${itemIdx}`}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2, delay: Math.min(itemIdx * 0.025, 0.18), ease: EASE_OUT }}
                          className="flex items-start gap-2"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span className="leading-snug">{item}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Career Roles Text Line (Unboxed Metadata with Separators) */}
                {displayCareers.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-1">
                    <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-[#DC2626]" />
                      <span>{lang === 'hi' ? 'करियर अवसर' : 'Career Opportunities'}</span>
                    </p>
                    <p className="text-xs font-medium text-[#101014] dark:text-zinc-200 leading-relaxed">
                      {displayCareers.join(' · ')}
                    </p>
                  </div>
                )}

                {/* Course-Specific Direct Enquiry Actions */}
                <div className="pt-2 space-y-2.5">
                  {cleanWa && (
                    <a
                      href={`https://wa.me/${cleanWa}?text=${waCourseText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[44px] whitespace-nowrap transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {lang === 'hi'
                          ? `${activeCourse.name} की फीस व एडमिशन जानकारी लें`
                          : `Enquire for ${activeCourse.name} Admission`}
                      </span>
                    </a>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {phoneNumbers.map((p) => (
                      <a
                        key={p.href}
                        href={`tel:${p.href}`}
                        className="flex-1 min-w-[155px] py-2.5 px-3 bg-[#101014] dark:bg-white text-white dark:text-[#101014] hover:opacity-90 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap transition-opacity"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>{p.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Interactive Courses Catalog Grid */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <span>
                {lang === 'hi'
                  ? 'विस्तृत जानकारी देखने के लिए किसी भी कोर्स पर क्लिक करें'
                  : 'Select any program card to view full details'}
              </span>
              <span className="font-mono tabular-nums shrink-0">
                {effectiveCourses.length} {lang === 'hi' ? 'कोर्सेस' : 'Programs'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" role="listbox" aria-label="MECI Courses">
              {effectiveCourses.map((course, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <motion.button
                    key={`${course.name}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectCourse(idx)}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className={`relative text-left p-5 rounded-xl border transition-colors flex flex-col justify-between gap-3 min-h-[124px] focus-visible:outline-2 focus-visible:outline-[#DC2626] cursor-pointer ${
                      isSelected
                        ? 'border-[#DC2626] bg-red-50/55 dark:bg-red-950/20 shadow-xs'
                        : 'border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] hover:border-slate-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="space-y-1.5 w-full">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3
                          className={`text-base font-bold transition-colors ${
                            isSelected
                              ? 'text-[#DC2626]'
                              : 'text-[#101014] dark:text-white'
                          }`}
                        >
                          {course.name}
                        </h3>
                        <span className="text-xs font-mono font-semibold tabular-nums text-[#DC2626] shrink-0">
                          {course.duration}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                        {course.highlight}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-zinc-800/80 text-xs w-full">
                      <span
                        className={`font-semibold transition-colors ${
                          isSelected
                            ? 'text-[#DC2626]'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {isSelected
                          ? lang === 'hi'
                            ? 'साइड पैनल में खुला है'
                            : 'Viewing full details'
                          : lang === 'hi'
                          ? 'पूरी जानकारी देखें'
                          : 'View course details'}
                      </span>
                      <ArrowRight
                        className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                          isSelected
                            ? 'text-[#DC2626] translate-x-0.5'
                            : 'text-slate-400 dark:text-zinc-500'
                        }`}
                      />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
