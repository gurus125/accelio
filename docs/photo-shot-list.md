# Photo shot list for the website

Real photos from 2–3 pilot salons in Kolkata make the homepage believable. Take them on a phone in good daylight. Landscape (sideways) unless noted.

## What to shoot

| # | Photo | Where it goes | Tips |
|---|---|---|---|
| 1 | **Men's salon** from the door: chairs, mirror, a barber at work | Homepage "Men's salon" card → save as `public/marketing/photos/mens.jpg` | Morning light, lights on, no clutter on the counter |
| 2 | **Beauty parlour** interior: a beautician doing threading or a facial | Homepage "Beauty parlour" card → `parlour.jpg` | Only customers who agree; show hands/back of head, not faces |
| 3 | **Unisex salon** interior with both men's and women's stations | Homepage "Unisex" card → `unisex.jpg` | Wide angle, from a corner |
| 4 | **Owner at the counter** holding a phone with Accelio open | Homepage hero / About page (future) | Phone screen bright; owner smiling, looking at the phone |
| 5 | **Staff making a bill** on the phone, customer standing at the counter | Homepage "How it works" | Close enough to see the phone, not the customer's face |
| 6 | **Customer reading WhatsApp** in the chair, phone visible | Homepage WhatsApp section | Portrait (upright) is fine; customer's face not needed |
| 7 | The **paper register** next to the phone | "Paper register → Accelio" section | Blur or cover customers' names and numbers in the register |
| 8 | **Shop front** with the board | About page (future) | Daytime, straight on |

## After taking them

1. Pick the best one of each, rename as above (`mens.jpg`, `unisex.jpg`, `parlour.jpg`) and put them in `public/marketing/photos/`.
2. Run `npm run optimize:photos`. It makes light `.webp` copies (1200 px, under ~100 KB) that the site uses automatically.
3. Deploy. The drawings on the homepage are replaced by your photos.

## Permission note (ask the owner to sign; keep a photo of it)

**English**

> I, ____________________, owner of ____________________ (salon name), allow Accelio to use photos taken in my salon on ____ / ____ / ______ on its website and marketing. No customer's face or details will be shown without their own permission. I can ask for the photos to be removed at any time by WhatsApp or email.
>
> Signature: ____________________ Date: ____________ Phone: ____________________

**हिन्दी**

> मैं, ____________________, ____________________ (सैलून का नाम) का मालिक/मालकिन, Accelio को ____ / ____ / ______ को मेरे सैलून में ली गई तस्वीरें उसकी वेबसाइट और प्रचार में इस्तेमाल करने की अनुमति देता/देती हूँ। किसी भी ग्राहक का चेहरा या जानकारी उनकी अपनी अनुमति के बिना नहीं दिखाई जाएगी। मैं कभी भी WhatsApp या ईमेल से तस्वीरें हटाने को कह सकता/सकती हूँ।
>
> हस्ताक्षर: ____________________ तारीख: ____________ फ़ोन: ____________________

**বাংলা**

> আমি, ____________________, ____________________ (সেলুনের নাম)-এর মালিক, ____ / ____ / ______ তারিখে আমার সেলুনে তোলা ছবি Accelio-কে তার ওয়েবসাইট ও প্রচারে ব্যবহারের অনুমতি দিচ্ছি। কোনো গ্রাহকের মুখ বা তথ্য তাঁর নিজের অনুমতি ছাড়া দেখানো হবে না। আমি যেকোনো সময় WhatsApp বা ইমেলে ছবি সরাতে বলতে পারি।
>
> স্বাক্ষর: ____________________ তারিখ: ____________ ফোন: ____________________

If a customer appears recognisably, get the same note signed by them (replace "owner of" with "customer of").
