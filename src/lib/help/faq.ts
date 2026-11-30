/** Short questions and answers for /help, in English, Hindi and Bengali. Pure. */

import type { HelpLanguage } from "./guides";

export interface FaqItem {
  q: Record<HelpLanguage, string>;
  a: Record<HelpLanguage, string>;
}

export const FAQ: FaqItem[] = [
  {
    q: { en: "Is Accelio really free?", hi: "क्या Accelio सच में मुफ़्त है?", bn: "Accelio কি সত্যিই ফ্রি?" },
    a: {
      en: "Yes. Billing, customers and the day report are free with no time limit. WhatsApp bills, reminders and the money-back report are in the ₹699 Starter plan.",
      hi: "हाँ। बिलिंग, ग्राहक और आज का हिसाब हमेशा मुफ़्त। WhatsApp बिल, रिमाइंडर और वापस आई कमाई ₹699 Starter प्लान में।",
      bn: "হ্যাঁ। বিলিং, গ্রাহক আর দিনের হিসাব সবসময় ফ্রি। WhatsApp বিল, রিমাইন্ডার আর ফেরত আসা আয় ₹699 Starter প্ল্যানে।",
    },
  },
  {
    q: { en: "Does it work on a cheap Android phone?", hi: "क्या सस्ते Android फ़ोन पर चलेगा?", bn: "সস্তা Android ফোনে চলবে?" },
    a: {
      en: "Yes. Open it in Chrome and tap 'Add to Home screen' to use it like an app.",
      hi: "हाँ। Chrome में खोलें और 'Add to Home screen' दबाएँ, ऐप की तरह चलेगा।",
      bn: "হ্যাঁ। Chrome-এ খুলে 'Add to Home screen' টিপুন, অ্যাপের মতো চলবে।",
    },
  },
  {
    q: { en: "Will customers get messages without asking?", hi: "क्या ग्राहकों को बिना पूछे मैसेज जाएँगे?", bn: "গ্রাহকরা কি না চাইতেই মেসেজ পাবেন?" },
    a: {
      en: "No. Reminders and offers only go to customers who said yes, at the counter or on the WhatsApp bill. Anyone can reply STOP.",
      hi: "नहीं। रिमाइंडर और ऑफ़र सिर्फ़ उन्हें जाते हैं जिन्होंने हाँ कहा। कोई भी STOP भेज सकता है।",
      bn: "না। রিমাইন্ডার আর অফার শুধু তাঁদের যান যাঁরা হ্যাঁ বলেছেন। যে কেউ STOP লিখতে পারেন।",
    },
  },
  {
    q: { en: "Why are some due customers not reminded?", hi: "कुछ ग्राहकों को रिमाइंडर क्यों नहीं गया?", bn: "কিছু গ্রাহককে রিমাইন্ডার কেন যায়নি?" },
    a: {
      en: "About 1 in 5 is kept aside on purpose. Comparing them with reminded customers proves how much money reminders bring back. You can change this in Settings.",
      hi: "करीब 5 में से 1 को जानबूझकर अलग रखा जाता है, ताकि साबित हो कि रिमाइंडर कितनी कमाई लाते हैं। Settings में बदल सकते हैं।",
      bn: "প্রায় ৫ জনে ১ জনকে ইচ্ছে করে আলাদা রাখা হয়, যাতে প্রমাণ হয় রিমাইন্ডার কত আয় আনে। Settings-এ বদলাতে পারেন।",
    },
  },
  {
    q: { en: "Can my staff use it?", hi: "क्या मेरा स्टाफ इसे चला सकता है?", bn: "আমার স্টাফ কি চালাতে পারবে?" },
    a: {
      en: "Yes. Staff can bill and look up customers. Only the owner sees money reports and settings.",
      hi: "हाँ। स्टाफ बिल बना सकता है और ग्राहक देख सकता है। पैसे की रिपोर्ट और सेटिंग सिर्फ़ मालिक देखता है।",
      bn: "হ্যাঁ। স্টাফ বিল করতে আর গ্রাহক দেখতে পারে। টাকার রিপোর্ট আর সেটিংস শুধু মালিক দেখেন।",
    },
  },
  {
    q: { en: "Is my customer data safe?", hi: "क्या ग्राहकों का डेटा सुरक्षित है?", bn: "গ্রাহকদের তথ্য কি নিরাপদ?" },
    a: {
      en: "Your data belongs to you and is only visible to your salon. You can export it any time.",
      hi: "डेटा आपका है और सिर्फ़ आपकी दुकान को दिखता है। कभी भी डाउनलोड कर सकते हैं।",
      bn: "তথ্য আপনার, শুধু আপনার দোকান দেখতে পায়। যেকোনো সময় ডাউনলোড করতে পারেন।",
    },
  },
  {
    q: { en: "Is the bill a GST invoice?", hi: "क्या बिल GST इनवॉइस है?", bn: "বিল কি GST ইনভয়েস?" },
    a: {
      en: "On paid plans, yes. Add your GSTIN in Settings → GST invoices and every bill gets a numbered GST invoice you can print or send on WhatsApp. On the free plan the bill is a simple receipt.",
      hi: "पेड प्लान पर हाँ। Settings → GST invoices में अपना GSTIN डालें, हर बिल का नंबर वाला GST इनवॉइस बनेगा, जिसे प्रिंट या WhatsApp कर सकते हैं। फ्री प्लान पर बिल सादी रसीद है।",
      bn: "পেইড প্ল্যানে হ্যাঁ। Settings → GST invoices-এ GSTIN দিন, প্রতিটি বিলের নম্বরসহ GST ইনভয়েস তৈরি হবে, প্রিন্ট বা WhatsApp করা যায়। ফ্রি প্ল্যানে বিল সাধারণ রসিদ।",
    },
  },
];
