/**
 * How-to video guides. Each guide is a short list of steps; the same data
 * drives the animated video (recorded from /studio/guide-<id>), its
 * captions in English, Hindi and Bengali (WebVTT, viewer can switch), the
 * written steps on /help, and the "Watch how" buttons. Pure.
 */

export type HelpLanguage = "en" | "hi" | "bn";
export const HELP_LANGUAGES: HelpLanguage[] = ["en", "hi", "bn"];
export const HELP_LANGUAGE_LABELS: Record<HelpLanguage, string> = { en: "English", hi: "हिन्दी", bn: "বাংলা" };

type Text = Record<HelpLanguage, string>;

export interface GuideLine {
  text: string;
  sub?: string;
  /** Small pill on the right, e.g. "₹200" or "Due". */
  pill?: string;
}

export interface GuideScreen {
  /** Top bar title of the mock screen. */
  title: string;
  lines?: GuideLine[];
  /** WhatsApp-style chat instead of lines. */
  chat?: { from: "them" | "me"; text: string }[];
  /** Big button at the bottom. */
  button?: string;
  /** What gets tapped: a line index, or the button. */
  tap?: number | "button";
  /** Shown after the tap. */
  toast?: string;
  /** A big number card at the top (reports). */
  stat?: { label: string; value: string };
}

export interface GuideStep {
  caption: Text;
  screen: GuideScreen;
}

export interface Guide {
  id: GuideId;
  title: Text;
  /** One line under the title. */
  summary: Text;
  /** App path where the "Watch how" button appears. */
  appPath: string;
  steps: GuideStep[];
}

export type GuideId =
  | "how-it-works"
  | "first-bill"
  | "services-staff"
  | "import"
  | "connect-whatsapp"
  | "morning-digest"
  | "day-report"
  | "money-back"
  | "wallet-stamps"
  | "slow-day";

/** Each step is on screen this long in the video. */
export const STEP_MS = 5000;

export const GUIDES: Guide[] = [
  {
    id: "how-it-works",
    title: { en: "How Accelio works", hi: "Accelio कैसे काम करता है", bn: "Accelio কীভাবে কাজ করে" },
    summary: {
      en: "Bill → WhatsApp bill → reminder → customer comes back → ₹ report.",
      hi: "बिल → WhatsApp बिल → रिमाइंडर → ग्राहक वापस → ₹ रिपोर्ट।",
      bn: "বিল → WhatsApp বিল → রিমাইন্ডার → গ্রাহক ফেরে → ₹ রিপোর্ট।",
    },
    appPath: "/dashboard",
    steps: [
      { caption: { en: "Type the customer's number at the counter.", hi: "काउंटर पर ग्राहक का नंबर लिखें।", bn: "কাউন্টারে গ্রাহকের নম্বর লিখুন।" }, screen: { title: "New bill", lines: [{ text: "98300 12…", sub: "Phone or name" }, { text: "Riya Sen", sub: "Last visit 31 days ago", pill: "Regular" }], tap: 1 } },
      { caption: { en: "Tap her usual services. The bill is ready in seconds.", hi: "उनकी रोज़ की सर्विस दबाएँ। बिल कुछ सेकंड में तैयार।", bn: "ওঁর সাধারণ সার্ভিস টিপুন। কয়েক সেকেন্ডে বিল তৈরি।" }, screen: { title: "Riya Sen", lines: [{ text: "Haircut", pill: "₹400" }, { text: "Hair spa", pill: "₹900" }, { text: "Total", pill: "₹1,300" }], button: "Save bill", tap: "button", toast: "Bill saved" } },
      { caption: { en: "She gets the bill on WhatsApp, and can say yes to reminders.", hi: "उन्हें WhatsApp पर बिल मिलता है, और वे रिमाइंडर के लिए हाँ कह सकती हैं।", bn: "উনি WhatsApp-এ বিল পান, আর রিমাইন্ডারে হ্যাঁ বলতে পারেন।" }, screen: { title: "WhatsApp", chat: [{ from: "me", text: "Hi Riya, thank you for visiting. Total ₹1,300. Get reminders and offers?" }, { from: "them", text: "Yes, send offers" }] } },
      { caption: { en: "Accelio learns when she usually comes back.", hi: "Accelio सीखता है कि वे आम तौर पर कब लौटती हैं।", bn: "Accelio শেখে উনি সাধারণত কবে ফেরেন।" }, screen: { title: "Riya Sen", stat: { label: "Next visit", value: "Likely 24–30 Dec" }, lines: [{ text: "Usually every 30 days" }, { text: "Gold regular", sub: "Comes often, brings the most" }] } },
      { caption: { en: "When she's due, you approve the reminder with one tap.", hi: "जब उनका समय हो, एक टैप में रिमाइंडर भेजें।", bn: "সময় হলে, এক টিপে রিমাইন্ডার পাঠান।" }, screen: { title: "WhatsApp", chat: [{ from: "them", text: "Good morning! 6 customers are due today, about ₹3,200." }, { from: "me", text: "Send reminders" }] } },
      { caption: { en: "She comes back. Accelio counts it.", hi: "वे लौट आती हैं। Accelio इसे गिनता है।", bn: "উনি ফিরে আসেন। Accelio তা গোনে।" }, screen: { title: "Today", lines: [{ text: "Riya Sen", sub: "Came back 2 days after a reminder", pill: "₹1,300" }] } },
      { caption: { en: "Money back shows the ₹ reminders brought back, compared with customers who weren't reminded.", hi: "Money back में दिखता है रिमाइंडर से कितने ₹ लौटे, बिना रिमाइंडर वालों से तुलना करके।", bn: "Money back দেখায় রিমাইন্ডারে কত ₹ ফিরল, রিমাইন্ডার না পাওয়াদের সঙ্গে তুলনা করে।" }, screen: { title: "Money back", stat: { label: "Brought back this month (estimated)", value: "₹18,400" }, lines: [{ text: "Reminded: 42% came back" }, { text: "Not reminded: 18% came back" }] } },
    ],
  },
  {
    id: "first-bill",
    title: { en: "Make your first bill", hi: "पहला बिल बनाएँ", bn: "প্রথম বিল করুন" },
    summary: { en: "Repeat customer in 10 seconds, new customer in 20.", hi: "पुराना ग्राहक 10 सेकंड, नया 20 सेकंड।", bn: "পুরনো গ্রাহক ১০ সেকেন্ডে, নতুন ২০ সেকেন্ডে।" },
    appPath: "/counter",
    steps: [
      { caption: { en: "Open Bill. Type 4 digits of the phone number, or the name.", hi: "Bill खोलें। फ़ोन नंबर के 4 अंक या नाम लिखें।", bn: "Bill খুলুন। ফোন নম্বরের ৪টি সংখ্যা বা নাম লিখুন।" }, screen: { title: "New bill", lines: [{ text: "1234", sub: "Phone or name" }, { text: "Rohit Das", sub: "+91 98301 01234", pill: "Regular" }], tap: 1 } },
      { caption: { en: "New customer? Tap New customer and type just the name.", hi: "नया ग्राहक? New customer दबाएँ और सिर्फ़ नाम लिखें।", bn: "নতুন গ্রাহক? New customer টিপে শুধু নাম লিখুন।" }, screen: { title: "New customer", lines: [{ text: "Mobile number", sub: "98300 55555" }, { text: "Name", sub: "Ananya Ghosh" }], button: "Continue to bill", tap: "button" } },
      { caption: { en: "Tap services. Usual ones are at the top.", hi: "सर्विस दबाएँ। रोज़ वाली ऊपर दिखती हैं।", bn: "সার্ভিস টিপুন। নিয়মিতগুলো ওপরে।" }, screen: { title: "Rohit Das", lines: [{ text: "Repeat last visit", sub: "Haircut + Beard trim" }, { text: "Haircut", pill: "₹200" }, { text: "Beard trim", pill: "₹100" }], tap: 0 } },
      { caption: { en: "Pick who did it, then cash, UPI or card.", hi: "किसने किया चुनें, फिर कैश, UPI या कार्ड।", bn: "কে করলেন বাছুন, তারপর ক্যাশ, UPI বা কার্ড।" }, screen: { title: "Rohit Das", lines: [{ text: "Staff", pill: "Bapi" }, { text: "Payment", pill: "UPI" }, { text: "Total", pill: "₹300" }], tap: 1 } },
      { caption: { en: "Save bill. Send it on WhatsApp if you like.", hi: "Save bill दबाएँ। चाहें तो WhatsApp पर भेजें।", bn: "Save bill টিপুন। চাইলে WhatsApp-এ পাঠান।" }, screen: { title: "Rohit Das", lines: [{ text: "Total", pill: "₹300" }], button: "Save bill", tap: "button", toast: "Bill saved · Share on WhatsApp" } },
      { caption: { en: "No number? Use Guest bill.", hi: "नंबर नहीं? Guest bill चुनें।", bn: "নম্বর নেই? Guest bill নিন।" }, screen: { title: "New bill", lines: [{ text: "New customer" }, { text: "Guest bill", sub: "Without a number" }], tap: 1 } },
    ],
  },
  {
    id: "services-staff",
    title: { en: "Add services, prices and staff", hi: "सर्विस, दाम और स्टाफ जोड़ें", bn: "সার্ভিস, দাম ও স্টাফ যোগ করুন" },
    summary: { en: "Set this up once in Settings.", hi: "Settings में एक बार सेट करें।", bn: "Settings-এ একবার সেট করুন।" },
    appPath: "/settings",
    steps: [
      { caption: { en: "Open Settings and choose your shop type.", hi: "Settings खोलें और दुकान का प्रकार चुनें।", bn: "Settings খুলে দোকানের ধরন বাছুন।" }, screen: { title: "Settings", lines: [{ text: "Men's salon" }, { text: "Beauty parlour" }, { text: "Unisex", pill: "✓" }], tap: 2 } },
      { caption: { en: "Load the ready price list, then change any price.", hi: "तैयार रेट लिस्ट लोड करें, फिर कोई भी दाम बदलें।", bn: "তৈরি দামের তালিকা লোড করুন, তারপর যেকোনো দাম বদলান।" }, screen: { title: "Services", lines: [{ text: "Haircut", sub: "Comes back in 28 days", pill: "₹200" }, { text: "Facial", sub: "30 days", pill: "₹700" }, { text: "Threading", sub: "18 days", pill: "₹50" }], tap: 0 } },
      { caption: { en: "Return days tell Accelio when to remind.", hi: "वापसी के दिन बताते हैं कब याद दिलाना है।", bn: "ফেরার দিন বলে দেয় কবে মনে করাতে হবে।" }, screen: { title: "Haircut", lines: [{ text: "Price", pill: "₹200" }, { text: "Comes back in", pill: "28 days" }], button: "Save", tap: "button", toast: "Saved" } },
      { caption: { en: "Add each staff member's name.", hi: "हर स्टाफ का नाम जोड़ें।", bn: "প্রত্যেক স্টাফের নাম যোগ করুন।" }, screen: { title: "Staff", lines: [{ text: "Mitali" }, { text: "Rahul" }, { text: "Staff name", sub: "Bapi" }], button: "Add", tap: "button", toast: "Bapi added" } },
      { caption: { en: "Now billing shows your prices and staff.", hi: "अब बिल में आपके दाम और स्टाफ दिखेंगे।", bn: "এখন বিলে আপনার দাম আর স্টাফ দেখাবে।" }, screen: { title: "New bill", lines: [{ text: "Haircut", pill: "₹200" }, { text: "Staff", pill: "Bapi" }] } },
    ],
  },
  {
    id: "import",
    title: { en: "Import your customers", hi: "ग्राहक जोड़ें (इम्पोर्ट)", bn: "গ্রাহক যোগ করুন (ইমপোর্ট)" },
    summary: { en: "From Excel or CSV, with last visit dates.", hi: "Excel या CSV से, पिछली विज़िट की तारीख के साथ।", bn: "Excel বা CSV থেকে, শেষ ভিজিটের তারিখসহ।" },
    appPath: "/customers/import",
    steps: [
      { caption: { en: "Open Customers, then Import.", hi: "Customers खोलें, फिर Import।", bn: "Customers খুলে Import টিপুন।" }, screen: { title: "Customers", lines: [{ text: "Import customers", sub: "Excel or CSV" }], tap: 0 } },
      { caption: { en: "Choose your file: name, phone and last visit date.", hi: "फ़ाइल चुनें: नाम, फ़ोन और पिछली विज़िट की तारीख।", bn: "ফাইল বাছুন: নাম, ফোন আর শেষ ভিজিটের তারিখ।" }, screen: { title: "Import", lines: [{ text: "customers.xlsx", sub: "312 rows" }], button: "Next", tap: "button" } },
      { caption: { en: "Check the columns Accelio matched.", hi: "Accelio ने जो कॉलम मिलाए, उन्हें जाँचें।", bn: "Accelio যে কলাম মিলিয়েছে, দেখে নিন।" }, screen: { title: "Match columns", lines: [{ text: "Name", pill: "Customer name" }, { text: "Mobile", pill: "Phone" }, { text: "Last visit", pill: "Date" }] } },
      { caption: { en: "Import. Accelio flags who is due straight away.", hi: "Import दबाएँ। Accelio तुरंत बताता है किसका समय हो गया।", bn: "Import টিপুন। Accelio সঙ্গে সঙ্গে জানায় কার সময় হয়েছে।" }, screen: { title: "Import", button: "Import 312 customers", tap: "button", toast: "312 added · 48 are due" } },
      { caption: { en: "Use the real last visit date, not today's date.", hi: "आज की नहीं, असली पिछली विज़िट की तारीख डालें।", bn: "আজকের নয়, আসল শেষ ভিজিটের তারিখ দিন।" }, screen: { title: "Data check", lines: [{ text: "One date on many customers", sub: "Looks like the upload date was used" }] } },
    ],
  },
  {
    id: "connect-whatsapp",
    title: { en: "Connect WhatsApp", hi: "WhatsApp जोड़ें", bn: "WhatsApp যুক্ত করুন" },
    summary: { en: "So bills and reminders go from your shop's number.", hi: "ताकि बिल और रिमाइंडर आपकी दुकान के नंबर से जाएँ।", bn: "যাতে বিল আর রিমাইন্ডার দোকানের নম্বর থেকে যায়।" },
    appPath: "/settings",
    steps: [
      { caption: { en: "Open Settings, WhatsApp.", hi: "Settings में WhatsApp खोलें।", bn: "Settings-এ WhatsApp খুলুন।" }, screen: { title: "Settings", lines: [{ text: "WhatsApp", sub: "Not connected" }], tap: 0 } },
      { caption: { en: "Enter the number's details from Meta Business (we can help on a call).", hi: "Meta Business से नंबर की जानकारी डालें (हम कॉल पर मदद करेंगे)।", bn: "Meta Business থেকে নম্বরের তথ্য দিন (আমরা ফোনে সাহায্য করব)।" }, screen: { title: "WhatsApp", lines: [{ text: "Phone number ID" }, { text: "Access token" }], button: "Connect", tap: "button", toast: "Connected" } },
      { caption: { en: "Send the message templates for approval. Meta approves them in a day or two.", hi: "मैसेज टेम्पलेट मंज़ूरी के लिए भेजें। Meta 1–2 दिन में मंज़ूर करता है।", bn: "মেসেজ টেমপ্লেট অনুমোদনের জন্য পাঠান। Meta ১–২ দিনে অনুমোদন দেয়।" }, screen: { title: "Templates", lines: [{ text: "Return reminder", pill: "Approved" }, { text: "WhatsApp bill", pill: "Approved" }, { text: "Offer", pill: "Pending" }] } },
      { caption: { en: "Pick the message language: English, Hindi, Hinglish or Bengali.", hi: "मैसेज की भाषा चुनें: English, Hindi, Hinglish या Bengali।", bn: "মেসেজের ভাষা বাছুন: English, Hindi, Hinglish বা Bengali।" }, screen: { title: "Message language", lines: [{ text: "English" }, { text: "Hinglish" }, { text: "বাংলা", pill: "✓" }], tap: 2 } },
      { caption: { en: "Customers only get reminders if they said yes, and can reply STOP any time.", hi: "रिमाइंडर सिर्फ़ उन्हें जाते हैं जिन्होंने हाँ कहा; वे कभी भी STOP भेज सकते हैं।", bn: "যাঁরা হ্যাঁ বলেছেন শুধু তাঁরাই রিমাইন্ডার পান; যেকোনো সময় STOP লিখতে পারেন।" }, screen: { title: "WhatsApp", chat: [{ from: "me", text: "Reply STOP to stop these messages." }, { from: "them", text: "STOP" }, { from: "me", text: "Done. You won't get more messages." }] } },
    ],
  },
  {
    id: "morning-digest",
    title: { en: "Morning message and sending reminders", hi: "सुबह का मैसेज और रिमाइंडर भेजना", bn: "সকালের মেসেজ আর রিমাইন্ডার পাঠানো" },
    summary: { en: "One tap each morning on your own WhatsApp.", hi: "हर सुबह अपने WhatsApp पर एक टैप।", bn: "প্রতি সকালে নিজের WhatsApp-এ এক টিপ।" },
    appPath: "/dashboard",
    steps: [
      { caption: { en: "Every morning Accelio WhatsApps you who is due today.", hi: "हर सुबह Accelio आपको WhatsApp करता है कि आज किसका समय है।", bn: "প্রতি সকালে Accelio আপনাকে WhatsApp করে জানায় আজ কার সময়।" }, screen: { title: "WhatsApp", chat: [{ from: "them", text: "Good morning Priya. 8 customers are due today, worth about ₹4,100." }] } },
      { caption: { en: "Tap Send reminders. Accelio messages them for you.", hi: "Send reminders दबाएँ। Accelio आपकी तरफ़ से मैसेज करता है।", bn: "Send reminders টিপুন। Accelio আপনার হয়ে মেসেজ করে।" }, screen: { title: "WhatsApp", chat: [{ from: "them", text: "Good morning Priya. 8 customers are due today." }, { from: "me", text: "Send reminders" }, { from: "them", text: "Done: 7 sent." }] } },
      { caption: { en: "Some due customers are kept aside on purpose, to prove reminders work.", hi: "कुछ ग्राहकों को जानबूझकर रिमाइंडर नहीं भेजा जाता, ताकि साबित हो कि रिमाइंडर काम करते हैं।", bn: "কিছু গ্রাহককে ইচ্ছে করে রিমাইন্ডার পাঠানো হয় না, যাতে প্রমাণ হয় রিমাইন্ডার কাজ করে।" }, screen: { title: "Money back", lines: [{ text: "Reminded", pill: "80%" }, { text: "Kept aside", pill: "20%" }] } },
      { caption: { en: "In the evening you get the day's summary.", hi: "शाम को दिन का हिसाब मिलता है।", bn: "সন্ধ্যায় দিনের হিসাব পান।" }, screen: { title: "WhatsApp", chat: [{ from: "them", text: "Good evening. Today: 23 visits and ₹9,800. 3 came back after a reminder, ₹1,900." }] } },
    ],
  },
  {
    id: "day-report",
    title: { en: "Day report", hi: "आज का हिसाब", bn: "দিনের হিসাব" },
    summary: { en: "Sales, cash vs UPI vs card, staff and services.", hi: "बिक्री, कैश/UPI/कार्ड, स्टाफ और सर्विस।", bn: "বিক্রি, ক্যাশ/UPI/কার্ড, স্টাফ আর সার্ভিস।" },
    appPath: "/reports/day",
    steps: [
      { caption: { en: "Open Day report at closing time.", hi: "दुकान बंद करते समय Day report खोलें।", bn: "দোকান বন্ধের সময় Day report খুলুন।" }, screen: { title: "Day report", stat: { label: "Total sales", value: "₹9,800" } } },
      { caption: { en: "Match cash in the drawer with the cash total.", hi: "गल्ले के कैश को कैश टोटल से मिलाएँ।", bn: "ক্যাশবাক্সের টাকা ক্যাশ টোটালের সঙ্গে মেলান।" }, screen: { title: "Day report", lines: [{ text: "Cash", pill: "₹4,200" }, { text: "UPI", pill: "₹5,100" }, { text: "Card", pill: "₹500" }] } },
      { caption: { en: "See sales per staff and the top services.", hi: "हर स्टाफ की बिक्री और सबसे ज़्यादा सर्विस देखें।", bn: "প্রত্যেক স্টাফের বিক্রি আর সেরা সার্ভিস দেখুন।" }, screen: { title: "Day report", lines: [{ text: "Mitali", pill: "₹3,900" }, { text: "Rahul", pill: "₹3,100" }, { text: "Top: Haircut", sub: "12 times" }] } },
      { caption: { en: "New vs returning customers today.", hi: "आज नए बनाम पुराने ग्राहक।", bn: "আজ নতুন বনাম পুরনো গ্রাহক।" }, screen: { title: "Day report", lines: [{ text: "New customers", pill: "4" }, { text: "Returning", pill: "19" }] } },
    ],
  },
  {
    id: "money-back",
    title: { en: "Money back report", hi: "वापस आई कमाई", bn: "ফেরত আসা আয়" },
    summary: { en: "The ₹ reminders brought back, proven against a group not reminded.", hi: "रिमाइंडर से लौटे ₹, बिना रिमाइंडर वाले समूह से तुलना करके।", bn: "রিমাইন্ডারে ফেরা ₹, রিমাইন্ডার না পাওয়া দলের সঙ্গে তুলনায়।" },
    appPath: "/reports/money-back",
    steps: [
      { caption: { en: "Open Money back.", hi: "Money back खोलें।", bn: "Money back খুলুন।" }, screen: { title: "Money back", stat: { label: "Brought back (estimated)", value: "₹18,400" } } },
      { caption: { en: "Compare: customers reminded vs kept aside.", hi: "तुलना करें: रिमाइंडर वाले बनाम बिना रिमाइंडर वाले।", bn: "তুলনা করুন: রিমাইন্ডার পাওয়া বনাম না পাওয়া।" }, screen: { title: "Money back", lines: [{ text: "Reminded", sub: "42 of 100 came back", pill: "42%" }, { text: "Not reminded", sub: "18 of 100 came back", pill: "18%" }] } },
      { caption: { en: "The difference is what reminders added.", hi: "यह अंतर ही रिमाइंडर की कमाई है।", bn: "এই পার্থক্যই রিমাইন্ডারের অবদান।" }, screen: { title: "Money back", lines: [{ text: "Extra customers", pill: "+24 in 100" }, { text: "Extra ₹ (estimated)", pill: "₹18,400" }] } },
      { caption: { en: "Change how many are kept aside in Settings (20% is a good start).", hi: "Settings में बदलें कितने अलग रखे जाएँ (20% अच्छी शुरुआत है)।", bn: "Settings-এ বদলান কতজন আলাদা থাকবে (২০% ভালো শুরু)।" }, screen: { title: "Settings", lines: [{ text: "Hold-back group", pill: "20%" }] } },
    ],
  },
  {
    id: "wallet-stamps",
    title: { en: "Wallet cashback and stamp card", hi: "कैशबैक और स्टैम्प कार्ड", bn: "ক্যাশব্যাক আর স্ট্যাম্প কার্ড" },
    summary: { en: "Rewards that bring regulars back.", hi: "इनाम जो ग्राहकों को वापस लाते हैं।", bn: "পুরস্কার যা গ্রাহকদের ফিরিয়ে আনে।" },
    appPath: "/settings",
    steps: [
      { caption: { en: "In Settings, set ₹ cashback per visit and when it expires.", hi: "Settings में हर विज़िट का कैशबैक और उसकी आख़िरी तारीख सेट करें।", bn: "Settings-এ প্রতি ভিজিটের ক্যাশব্যাক আর মেয়াদ সেট করুন।" }, screen: { title: "Wallet cashback", lines: [{ text: "Cashback per visit", pill: "₹20" }, { text: "Expires after", pill: "60 days" }], button: "Save", tap: "button", toast: "Saved" } },
      { caption: { en: "Set the stamp card: for example, 6th visit 50% off.", hi: "स्टैम्प कार्ड सेट करें: जैसे छठी विज़िट पर 50% छूट।", bn: "স্ট্যাম্প কার্ড সেট করুন: যেমন ষষ্ঠ ভিজিটে ৫০% ছাড়।" }, screen: { title: "Stamp card", lines: [{ text: "Reward on visit", pill: "6th" }, { text: "Reward", pill: "50% off" }] } },
      { caption: { en: "At the counter, use the wallet or reward with one tap.", hi: "काउंटर पर एक टैप में वॉलेट या इनाम लगाएँ।", bn: "কাউন্টারে এক টিপে ওয়ালেট বা পুরস্কার দিন।" }, screen: { title: "Riya Sen", lines: [{ text: "Wallet", pill: "₹60" }, { text: "Stamps", pill: "5 of 6" }], tap: 0, toast: "₹60 used" } },
      { caption: { en: "The WhatsApp bill shows their stamps, so they come back for the reward.", hi: "WhatsApp बिल में स्टैम्प दिखते हैं, ताकि वे इनाम के लिए लौटें।", bn: "WhatsApp বিলে স্ট্যাম্প দেখায়, যাতে পুরস্কারের জন্য ফেরেন।" }, screen: { title: "WhatsApp", chat: [{ from: "me", text: "Total ₹1,240. Stamps: 5 of 6. Your next visit is 50% off!" }] } },
    ],
  },
  {
    id: "slow-day",
    title: { en: "Fill a slow day", hi: "धीमा दिन भरें", bn: "ফাঁকা দিন ভরান" },
    summary: { en: "Send an offer to customers due around that day.", hi: "उस दिन के आसपास आने वाले ग्राहकों को ऑफ़र भेजें।", bn: "সেই দিনের আশেপাশে যাঁদের আসার কথা তাঁদের অফার পাঠান।" },
    appPath: "/fill-slow-day",
    steps: [
      { caption: { en: "Open Fill my slow day and pick the day.", hi: "Fill my slow day खोलें और दिन चुनें।", bn: "Fill my slow day খুলে দিন বাছুন।" }, screen: { title: "Fill my slow day", lines: [{ text: "Tuesday", sub: "Usually your slowest day", pill: "✓" }, { text: "Wednesday" }], tap: 0 } },
      { caption: { en: "Write the offer. Start small: 10% is often enough.", hi: "ऑफ़र लिखें। छोटे से शुरू करें: अक्सर 10% काफ़ी है।", bn: "অফার লিখুন। ছোট থেকে শুরু করুন: প্রায়ই ১০% যথেষ্ট।" }, screen: { title: "Offer", lines: [{ text: "10% off any service this Tuesday" }] } },
      { caption: { en: "Accelio picks customers due by then who agreed to WhatsApp.", hi: "Accelio उन ग्राहकों को चुनता है जिनका तब तक समय होगा और जिन्होंने हाँ कहा।", bn: "Accelio বাছে যাঁদের তখন সময় হবে আর যাঁরা হ্যাঁ বলেছেন।" }, screen: { title: "Fill my slow day", lines: [{ text: "26 customers", sub: "Due by Tuesday, agreed to WhatsApp" }], button: "Review and send", tap: "button" } },
      { caption: { en: "Check the list and send.", hi: "लिस्ट जाँचें और भेजें।", bn: "তালিকা দেখে পাঠান।" }, screen: { title: "Campaign", lines: [{ text: "Riya Sen" }, { text: "Rohit Das" }, { text: "Ananya Ghosh" }], button: "Send to 26", tap: "button", toast: "Sending" } },
    ],
  },
];

export function getGuide(id: string): Guide | null {
  return GUIDES.find((g) => g.id === id) ?? null;
}

export function guideLengthMs(guide: Guide): number {
  return guide.steps.length * STEP_MS;
}

export function guideSeconds(guide: Guide): number {
  return Math.round(guideLengthMs(guide) / 1000);
}

/** The guide that explains a screen, for its "Watch how" button. */
export function guideForPath(pathname: string): Guide | null {
  return GUIDES.find((g) => g.id !== "how-it-works" && (pathname === g.appPath || pathname.startsWith(`${g.appPath}/`))) ?? null;
}

function vttTime(ms: number): string {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(r).padStart(3, "0")}`;
}

/** WebVTT captions for one guide in one language (one cue per step). */
export function guideVtt(guide: Guide, language: HelpLanguage): string {
  const cues = guide.steps.map((step, i) => `${i + 1}\n${vttTime(i * STEP_MS + 200)} --> ${vttTime((i + 1) * STEP_MS - 200)}\n${step.caption[language]}`);
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

export const videoSrc = (id: GuideId) => `/marketing/videos/guides/${id}.mp4`;
export const posterSrc = (id: GuideId) => `/marketing/posters/guides/${id}.jpg`;
export const captionSrc = (id: GuideId, language: HelpLanguage) => `/help/captions/${id}/${language}`;
