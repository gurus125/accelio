/**
 * Screen language for staff and owners. Screens are written in English;
 * a salon can choose to show a second language next to it
 * ("New bill / নতুন বিল"). Settings -> Screen language. Pure.
 *
 * Customer WhatsApp messages are separate: they follow the WhatsApp
 * message language (Settings -> WhatsApp templates).
 */

export type ScreenLanguage = "en" | "hi" | "bn";

export const SCREEN_LANGUAGES: ScreenLanguage[] = ["en", "hi", "bn"];

export const SCREEN_LANGUAGE_LABELS: Record<ScreenLanguage, string> = {
  en: "English only",
  hi: "English + हिन्दी (Hindi)",
  bn: "English + বাংলা (Bengali)",
};

export function isScreenLanguage(value: unknown): value is ScreenLanguage {
  return value === "en" || value === "hi" || value === "bn";
}

type Pair = { hi: string; bn: string };

/** English label -> its Hindi and Bengali versions. Add new labels here. */
export const UI_TRANSLATIONS: Record<string, Pair> = {
  // Menu and page titles
  Home: { hi: "होम", bn: "হোম" },
  Today: { hi: "आज", bn: "আজ" },
  Bill: { hi: "बिल", bn: "বিল" },
  "New bill": { hi: "नया बिल", bn: "নতুন বিল" },
  Insights: { hi: "समझ", bn: "অন্তর্দৃষ্টি" },
  Opportunities: { hi: "मौके", bn: "সুযোগ" },
  "Customer opportunities": { hi: "मौके", bn: "সুযোগ" },
  Customers: { hi: "ग्राहक", bn: "গ্রাহক" },
  "Import customers": { hi: "ग्राहक जोड़ें", bn: "গ্রাহক যোগ করুন" },
  Leads: { hi: "लीड", bn: "লিড" },
  Campaigns: { hi: "ऑफ़र", bn: "অফার" },
  Automations: { hi: "ऑटोमेशन", bn: "অটোমেশন" },
  Activity: { hi: "गतिविधि", bn: "কার্যকলাপ" },
  "Day report": { hi: "आज का हिसाब", bn: "দিনের হিসাব" },
  Invoices: { hi: "इनवॉइस", bn: "ইনভয়েস" },
  "GST report": { hi: "GST रिपोर्ट", bn: "GST রিপোর্ট" },
  "Money back": { hi: "वापस आई कमाई", bn: "ফেরত আসা আয়" },
  Feedback: { hi: "फ़ीडबैक", bn: "মতামত" },
  "Add a visit": { hi: "विज़िट जोड़ें", bn: "ভিজিট যোগ করুন" },
  "Upload visits": { hi: "विज़िट अपलोड करें", bn: "ভিজিট আপলোড করুন" },
  Analytics: { hi: "आंकड़े", bn: "পরিসংখ্যান" },
  Settings: { hi: "सेटिंग", bn: "সেটিংস" },
  Team: { hi: "टीम", bn: "টিম" },
  Billing: { hi: "प्लान", bn: "প্ল্যান" },
  "Fill my slow day": { hi: "धीमा दिन भरें", bn: "ফাঁকা দিন ভরান" },
  More: { hi: "और", bn: "আরও" },
  Customer: { hi: "ग्राहक", bn: "গ্রাহক" },
  Opportunity: { hi: "मौका", bn: "সুযোগ" },
  Campaign: { hi: "ऑफ़र", bn: "অফার" },
  "New campaign": { hi: "नया ऑफ़र", bn: "নতুন অফার" },
  "New automation": { hi: "नया ऑटोमेशन", bn: "নতুন অটোমেশন" },
  "Website leads": { hi: "वेबसाइट लीड", bn: "ওয়েবসাইট লিড" },
  "Welcome to Accelio": { hi: "Accelio में स्वागत है", bn: "Accelio-তে স্বাগতম" },
  "Good morning 👋": { hi: "सुप्रभात", bn: "সুপ্রভাত" },

  // Counter
  "Phone or name": { hi: "फ़ोन या नाम", bn: "ফোন বা নাম" },
  "Expected today": { hi: "आज आ सकते हैं", bn: "আজ আসতে পারেন" },
  "New customer": { hi: "नया ग्राहक", bn: "নতুন গ্রাহক" },
  "Guest bill": { hi: "बिना नंबर बिल", bn: "নম্বর ছাড়া বিল" },
  "Mobile number": { hi: "मोबाइल नंबर", bn: "মোবাইল নম্বর" },
  Name: { hi: "नाम", bn: "নাম" },
  Female: { hi: "महिला", bn: "মহিলা" },
  Male: { hi: "पुरुष", bn: "পুরুষ" },
  Other: { hi: "अन्य", bn: "অন্যান্য" },
  "Agreed to WhatsApp reminders & offers": { hi: "WhatsApp पर मैसेज के लिए हाँ", bn: "WhatsApp-এ মেসেজের জন্য হ্যাঁ" },
  "Continue to bill": { hi: "बिल बनाएँ", bn: "বিল করুন" },
  "No visits yet": { hi: "पहली बार", bn: "প্রথমবার" },
  "Last visit": { hi: "पिछली बार", bn: "শেষ বার" },
  Visits: { hi: "विज़िट", bn: "ভিজিট" },
  "Prefers": { hi: "पसंद", bn: "পছন্দ" },
  "Add a note (e.g. colour shade)": { hi: "नोट लिखें", bn: "নোট লিখুন" },
  "Service history": { hi: "पिछली सर्विस", bn: "আগের সার্ভিস" },
  "Repeat last visit": { hi: "पिछली बार जैसा", bn: "আগের বারের মতো" },
  "Accelio suggests": { hi: "सुझाव", bn: "পরামর্শ" },
  Services: { hi: "सर्विस", bn: "সার্ভিস" },
  Staff: { hi: "स्टाफ", bn: "স্টাফ" },
  "Note, e.g. shade 5.0": { hi: "नोट", bn: "নোট" },
  Discount: { hi: "छूट", bn: "ছাড়" },
  Payment: { hi: "भुगतान", bn: "পেমেন্ট" },
  Total: { hi: "कुल", bn: "মোট" },
  "Save bill": { hi: "बिल सेव करें", bn: "বিল সেভ করুন" },
  "Share bill on WhatsApp": { hi: "WhatsApp पर बिल भेजें", bn: "WhatsApp-এ বিল পাঠান" },

  // Dashboard, reports, insights
  "Sales today": { hi: "आज की बिक्री", bn: "আজকের বিক্রি" },
  "Bills today": { hi: "आज के बिल", bn: "আজকের বিল" },
  "Total sales": { hi: "कुल बिक्री", bn: "মোট বিক্রি" },
  "Sales per staff": { hi: "स्टाफ की बिक्री", bn: "স্টাফের বিক্রি" },
  "Who to remind today": { hi: "आज किसे याद दिलाएँ", bn: "আজ কাকে মনে করাবেন" },
  "Regulars slipping away": { hi: "पुराने ग्राहक दूर हो रहे हैं", bn: "পুরনো গ্রাহকরা দূরে সরছেন" },
  "Coming up": { hi: "आने वाले त्योहार", bn: "সামনে উৎসব" },
  Offer: { hi: "ऑफ़र", bn: "অফার" },
  "Accelio insight": { hi: "ग्राहक की आदत", bn: "গ্রাহকের অভ্যাস" },
  "Today's reminders": { hi: "आज के रिमाइंडर", bn: "আজকের রিমাইন্ডার" },
  "1. Which day is slow?": { hi: "कौन सा दिन खाली है?", bn: "কোন দিনটা ফাঁকা?" },
  "2. What's the offer?": { hi: "ऑफ़र क्या है?", bn: "অফারটা কী?" },

  // Data check and accuracy
  "Data check": { hi: "डेटा जाँच", bn: "ডেটা যাচাই" },
  "How accurate is Accelio?": { hi: "Accelio कितना सही है?", bn: "Accelio কতটা ঠিক?" },
  "One date on many customers": { hi: "बहुत ग्राहकों पर एक ही तारीख", bn: "অনেক গ্রাহকের একই তারিখ" },
  "Same service, different names": { hi: "एक सर्विस, अलग नाम", bn: "একই সার্ভিস, আলাদা নাম" },
  "Unknown service names": { hi: "अनजान सर्विस नाम", bn: "অজানা সার্ভিসের নাম" },
  "Possible double entries": { hi: "शायद दो बार लिखा", bn: "সম্ভবত দুবার লেখা" },
  "Your name fixes": { hi: "आपके नाम सुधार", bn: "আপনার নাম সংশোধন" },

  // Predictions
  "Your customer groups": { hi: "आपके ग्राहकों के समूह", bn: "আপনার গ্রাহকদের দল" },
  "Early warning signs": { hi: "पहले से चेतावनी", bn: "আগাম সতর্কতা" },
  "New customers: the second visit": { hi: "नए ग्राहक: दूसरी विज़िट", bn: "নতুন গ্রাহক: দ্বিতীয় ভিজিট" },
  "Customers loyal to one staff member": { hi: "एक ही स्टाफ के पक्के ग्राहक", bn: "একজন স্টাফের বাঁধা গ্রাহক" },

  "What Accelio learned from your messages": { hi: "आपके मैसेज से Accelio ने क्या सीखा", bn: "আপনার মেসেজ থেকে Accelio কী শিখল" },

  // Owner intelligence
  "This week's health": { hi: "इस हफ़्ते की सेहत", bn: "এই সপ্তাহের অবস্থা" },
  "Coming days (estimated)": { hi: "आने वाले दिन (अनुमान)", bn: "আগামী দিন (আনুমানিক)" },
  "Staff scorecard": { hi: "स्टाफ रिपोर्ट", bn: "স্টাফ রিপোর্ট" },
  "Your services": { hi: "आपकी सर्विस", bn: "আপনার সার্ভিস" },
  "Worth a look": { hi: "ध्यान दें", bn: "খেয়াল করুন" },
  "Busy hours": { hi: "भीड़ के घंटे", bn: "ভিড়ের সময়" },
  "Money leaks": { hi: "पैसे का रिसाव", bn: "টাকার ফাঁক" },
  "Monthly target": { hi: "महीने का टारगेट", bn: "মাসের টার্গেট" },
  "Monthly report": { hi: "मासिक रिपोर्ट", bn: "মাসিক রিপোর্ট" },
  Counter: { hi: "काउंटर", bn: "কাউন্টার" },
  "Bring them back": { hi: "ग्राहक वापसी", bn: "গ্রাহক ফেরানো" },
  "Money & insights": { hi: "हिसाब और समझ", bn: "হিসাব ও অন্তর্দৃষ্টি" },
  Setup: { hi: "सेटअप", bn: "সেটআপ" },
  "Due customers": { hi: "आने वाले ग्राहक", bn: "যাঁদের আসার সময়" },
  Offers: { hi: "ऑफ़र", bn: "অফার" },
  "Smart offers": { hi: "स्मार्ट ऑफ़र", bn: "স্মার্ট অফার" },
  "Accelio's plan for this week": { hi: "इस हफ़्ते Accelio का प्लान", bn: "এই সপ্তাহে Accelio-র পরিকল্পনা" },
  "Plan & payments": { hi: "प्लान और भुगतान", bn: "প্ল্যান ও পেমেন্ট" },
  "Why customers are unhappy": { hi: "ग्राहक नाराज़ क्यों हैं", bn: "গ্রাহকরা কেন অখুশি" },
  "Win-back": { hi: "ग्राहक वापसी", bn: "গ্রাহক ফেরানো" },
  "Family": { hi: "परिवार", bn: "পরিবার" },
  "Ask Accelio": { hi: "Accelio से पूछें", bn: "Accelio-কে জিজ্ঞেস করুন" },

  Help: { hi: "मदद", bn: "সাহায্য" },
  "Average bill time": { hi: "एक बिल में औसत समय", bn: "একটা বিলে গড় সময়" },
  "Getting started": { hi: "शुरुआत करें", bn: "শুরু করুন" },

  // Settings
  "Screen language": { hi: "स्क्रीन की भाषा", bn: "স্ক্রিনের ভাষা" },
  "Message language": { hi: "मैसेज की भाषा", bn: "মেসেজের ভাষা" },
  "Business type": { hi: "बिज़नेस का प्रकार", bn: "ব্যবসার ধরন" },
  "Staff name": { hi: "स्टाफ का नाम", bn: "স্টাফের নাম" },
  "Wallet cashback": { hi: "कैशबैक", bn: "ক্যাশব্যাক" },
  "Stamp card": { hi: "स्टैम्प कार्ड", bn: "স্ট্যাম্প কার্ড" },
};

/** The second-language version of an English label, or null. */
export function translateLabel(en: string, language: ScreenLanguage): string | null {
  if (language === "en") return null;
  return UI_TRANSLATIONS[en]?.[language] ?? null;
}

/** "New bill" -> "New bill / নতুন বিল" (or just "New bill" in English-only mode). */
export function withSecondLanguage(en: string, language: ScreenLanguage): string {
  const second = translateLabel(en, language);
  return second ? `${en} / ${second}` : en;
}
