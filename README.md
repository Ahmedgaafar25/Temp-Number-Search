# Temp Number Search — Chrome Extension

إضافة Chrome للبحث في رسائل الأرقام المؤقتة على موقع [temp-number.com](https://temp-number.com): اختر الدولة واكتب كلمة أو عبارة، واعرض الأرقام التي تحتوي رسائلها عليها أو التي لا تحتوي عليها أو كليهما.

A Chrome extension that searches temporary-number inboxes on [temp-number.com](https://temp-number.com): pick a country, enter a word or phrase, and list the numbers whose messages contain it, do not contain it, or both.

## المزايا / Features

- واجهة بالعربية والإنجليزية مع زر لتبديل اللغة، ويُحفظ اختيارك للمرة التالية.
  Arabic and English interface with a language switcher; your choice is remembered.
- أيقونة نسخ بجانب كل رقم في النتائج، تنسخ الرقم بضغطة واحدة.
  A copy icon next to every number in the results — one click copies it.
- بحث في دولة واحدة أو أكثر في عملية واحدة، حسب كلمة البحث، مع إمكانية تحديد تاريخ وصول الرسالة و/أو رقم صفحة الأرقام. وتظهر دولة كل رقم بجانبه في النتائج.
  Search one or more countries in a single run, by keyword, optionally scoped by message date and/or number-list page. Each result shows its country.
- حفظ آخر بحث واسترجاعه تلقائيًا عند الفتح، مع سجل لآخر 8 عمليات بحث يمكن إعادة تعبئة أي منها بضغطة.
  Your last search is saved and restored on open, with a history of the last 8 searches you can refill with one click.
- أزرار تاريخ سريعة: اليوم / أمس / آخر 7 أيام / بدون تاريخ.
  Quick date buttons: Today / Yesterday / Last 7 days / No date.
- استكمال بحث متوقف: يُحفظ تقدّم البحث والنتائج، وعند فتح الإضافة يمكنك الاستكمال من حيث توقف بدل البدء من الصفر.
  Resume an interrupted search: progress and results are saved, and reopening the extension lets you continue where it stopped.
- نسخ الرقم بصيغ مختلفة من السهم بجانب أيقونة النسخ: دولية، بدون +، أو مع رابط الصندوق.
  Copy a number in different formats from the arrow next to the copy icon: international, without +, or with the inbox link.
- تحديد أقصى عدد لصفحات الرسائل التي تُفحص لكل رقم، أو فحص كل الصفحات المتاحة.
  Optional cap on inbox pages checked per number, or check every available page.
- عرض حالة كل رقم وتقدّم الفحص وعدد الصناديق المحجوبة.
  Per-number status, scan progress, and protected-inbox count.
- تصميم داكن زجاجي بتدرّجات لونية، مع وضع نهاري يُبدَّل من أيقونة الشمس/القمر ويُحفظ اختيارك.
  Dark glassmorphism design with color gradients, plus a light mode toggled from the sun/moon icon; your choice is remembered.
- تنبيه داخل الإضافة عند صدور إصدار جديد على GitHub، مع رابط تحميل مباشر. (الإضافات المثبتة يدويًا لا يحدّثها Chrome تلقائيًا.)
  In-extension notice when a new GitHub release is published, with a direct download link. (Chrome does not auto-update manually installed extensions.)

## التثبيت / Installation

1. نزّل ملف ZIP من صفحة الإصدارات (Releases) وفك ضغطه. / Download the ZIP from Releases and extract it.
2. افتح `chrome://extensions` وفعّل «وضع المطوّر» (Developer mode). / Open `chrome://extensions` and enable Developer mode.
3. اضغط **Load unpacked** واختر مجلد `Temp-Number-Search` الذي يحتوي على `manifest.json`. / Click **Load unpacked** and select the `Temp-Number-Search` folder containing `manifest.json`.
4. اضغط أيقونة الإضافة من شريط الأدوات؛ سيفتح البحث في تبويب منفصل. / Click the extension icon; the search opens in its own tab.

## ملاحظات / Notes

- تفحص الإضافة الرسائل التي يعرضها الموقع لجلسة Chrome الحالية؛ فإذا طلب الموقع تسجيل الدخول، سجّل الدخول على الموقع نفسه أولًا ثم أعد البحث.
  The extension checks the messages the site shows to your current Chrome session. If the site asks you to sign in, sign in on the site first, then search again.
- «لا يحتوي على الكلمة» تعني عدم وجودها في الرسائل المتاحة ضمن نطاق البحث، وليست تأكيدًا أن الرقم غير مسجل في خدمة معينة.
  “Does not contain the word” means it was not found in the available messages within the search scope; it does not prove the number is unregistered with any particular service.
- شروط موقع Temp Number تقيّد الفحص الآلي؛ استخدم الإضافة بعد الحصول على إذن مناسب من الموقع: https://temp-number.com/terms
  Temp Number's terms restrict automated checking; use this extension only with appropriate permission from the site: https://temp-number.com/terms
