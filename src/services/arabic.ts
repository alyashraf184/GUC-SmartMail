/**
 * Lets the English rules read Arabic. It swaps the Arabic words that matter (dates, times, "submit",
 * "postponed", "quiz"...) for their English ones and leaves the rest alone. The result is only for the
 * rules to read: what the student sees is always the original sentence.
 */

const ARABIC = /[\u0600-\u06ff]/;

export function hasArabic(text: string) {
  return ARABIC.test(text);
}

/** True when most of the letters are Arabic, not just a name or a greeting. */
export function isMostlyArabic(text: string) {
  const arabic = text.match(/[\u0621-\u064a]/g)?.length ?? 0;
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  return arabic > 20 && arabic > latin;
}

/** One spelling per word: no vowel marks or stretching, one alef, one yeh, one heh, ordinary digits. */
function normalize(text: string) {
  return text
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/،/g, ",")
    .replace(/؛/g, ";");
}

/** A whole word with the little words Arabic glues to its front: and, the, in, for. */
const word = (stems: string, flags = "gu") => new RegExp(`(?<!\\p{L})(?:[وف])?(?:ال|بال|لل|ل|ب)?(?:${stems})(?!\\p{L})`, flags);
/** The same, without anything glued on: for short words that would match by accident. */
const exact = (stems: string) => new RegExp(`(?<!\\p{L})و?(?:${stems})(?!\\p{L})`, "gu");

const hours = ["الواحده", "الثانيه", "الثالثه", "الرابعه", "الخامسه", "السادسه", "السابعه", "الثامنه", "التاسعه", "العاشره"];
const ordinals = ["اول", "ثاني", "ثالث", "رابع", "خامس", "سادس", "سابع", "ثامن", "تاسع", "عاشر"];

/** Longer phrases first: "deadline" has to win over "last". Every stem is in the normalized spelling. */
const dictionary: Array<[RegExp, string]> = [
  // Hours in words: "الساعة العاشرة"
  [/الساعه\s+الحاديه\s+عشره?/gu, "at 11"],
  [/الساعه\s+الثانيه\s+عشره?/gu, "at 12"],
  ...hours.map((hour, index): [RegExp, string] => [new RegExp(`الساعه\\s+${hour}(?!\\p{L})`, "gu"), `at ${index + 1}`]),
  [exact("الساعه"), "at"],
  [/منتصف\s+الليل/gu, "midnight"],
  [/بعد\s+(?:غد|بكره)(?!\p{L})/gu, "in 2 days"],

  // Days, with "the coming" dropped: "الخميس القادم" is just this Thursday.
  [/(?:يوم\s+)?(?<!\p{L})(?:[وف])?(?:ل|ب)?(الاحد|الاثنين|الثلاثاء|الاربعاء|الخميس|الجمعه|السبت)(?!\p{L})(?:\s+(?:القادم|المقبل)ه?(?!\p{L}))?/gu, "$1"],
  [/الاحد(?!\p{L})/gu, "Sunday"],
  [/الاثنين(?!\p{L})/gu, "Monday"],
  [/الثلاثاء(?!\p{L})/gu, "Tuesday"],
  [/الاربعاء(?!\p{L})/gu, "Wednesday"],
  [/الخميس(?!\p{L})/gu, "Thursday"],
  [/الجمعه(?!\p{L})/gu, "Friday"],
  [/السبت(?!\p{L})/gu, "Saturday"],
  [exact("غدا|بكره|بكرا"), "tomorrow"],
  [exact("الليله"), "tonight"],
  [exact("اليوم"), "today"],
  [exact("امس|امبارح"), "yesterday"],

  [exact("يناير"), "January"],
  [exact("فبراير"), "February"],
  [exact("مارس"), "March"],
  [exact("ابريل"), "April"],
  [exact("مايو"), "May"],
  [exact("يونيو|يونيه"), "June"],
  [exact("يوليو|يوليه"), "July"],
  [exact("اغسطس"), "August"],
  [exact("سبتمبر"), "September"],
  [exact("اكتوبر"), "October"],
  [exact("نوفمبر"), "November"],
  [exact("ديسمبر"), "December"],

  // Deadlines
  [/(?:اخر\s+(?:موعد|ميعاد|يوم|معاد)|(?:ال)?(?:موعد|ميعاد)\s+(?:ال)?نهاييي?)/gu, "deadline"],
  [/(?:في\s+موعد\s+اقصاه|بحد\s+اقصي|موعد\s+اقصاه)/gu, "no later than"],
  [exact("قبل"), "before"],
  [exact("حتي|لحد|لغايه"), "until"],

  // Changes
  [/لن\s+(?:يتم|تتم)|لم\s+(?:يتم|تتم)/gu, "will not be"],
  [word("تاجيل|تاجلت?|موجله?|اتاجل"), "postponed"],
  [word("الغاء|الغيت?|ملغيه?|ملغاه|اتلغي"), "cancelled"],
  [word("تمديد|مد|تمد"), "extended"],
  [word("نقل|نقلت|اتنقل"), "moved"],
  [word("تغيير|تغيرت?|تعديل"), "date changed"],
  [/بدلا\s+من/gu, "instead of"],
  [exact("من"), "from"],
  [exact("الي"), "to"],

  // What it is about
  [word("امتحان|امتحانات|اختبار|اختبارات"), "exam"],
  [word("كويز|كويزات"), "quiz"],
  [word("ميدتيرم|ميد\\s*تيرم"), "midterm"],
  [word("محاضره|محاضرات"), "lecture"],
  [word("سكشن|سكاشن"), "section"],
  [word("معمل|معامل"), "lab"],
  [word("مشروع|مشاريع"), "project"],
  [word("واجب|واجبات|اسايمنت|تكليف|تكليفات"), "assignment"],
  [word("تقرير|تقارير"), "report"],
  [word("اجتماع|لقاء"), "meeting"],
  [word("ندوه|ندوات"), "seminar"],
  [word("ورشه|ورش"), "workshop"],
  [word("مقابله|مقابلات"), "interview"],
  [word("مناقشه"), "defense"],
  [word("جلسه"), "session"],
  [word("فعاليه|فعاليات|حفله?"), "event"],
  [word("مسابقه"), "competition"],
  [word("رحله"), "trip"],
  [word("درجات|نتيجه|نتايج"), "grades"],

  // What to do
  [/(?:يجب|يرجي|برجاء|الرجاء|نرجو|رجاء|ضروره)\s+(?:تسليم|تقديم)/gu, "please submit"],
  [word("تسليم|تسليمات"), "submission"],
  [exact("سلم|سلموا|يسلم|قدم|قدموا"), "submit"],
  [word("تقديم"), "application"],
  [word("تسجيل"), "registration"],
  [exact("سجل|سجلوا"), "register"],
  [exact("ارسال|ارسل|ارسلوا|ابعتوا|ابعت"), "send email"],
  [exact("رفع|ارفع|ارفعوا"), "upload"],
  [exact("تاكيد|اكد|اكدوا"), "confirm"],
  [exact("الرد|رد|ردوا"), "reply"],
  [exact("ملء|املا|املاوا"), "fill in"],
  [word("توقيع"), "signature"],

  [word("هام|هامه|مهم|مهمه"), "important"],
  [word("عاجل|عاجله"), "urgent"],
  [word("مطلوب"), "required"],
  [exact("يرجي|برجاء|الرجاء|نرجو|رجاء|من\\s+فضلك"), "please"],

  // Who wrote it
  [/(?<!\p{L})ا\s*\.\s*د\s*[./](?!\p{L})/gu, "Prof "],
  [/(?<!\p{L})د\s*[./](?=\s*\p{L})/gu, "Dr "],
  [/(?<!\p{L})م\s*[./](?=\s*\p{L})/gu, "Eng "],
  [word("دكتور|دكتوره"), "Dr"],
  [word("مهندس|مهندسه|معيد|معيده"), "Eng"],
  [/شوون\s+(?:ال)?(?:طلاب|طلبه)|شيون\s+(?:ال)?(?:طلاب|طلبه)/gu, "student affairs"]
];

export function toEnglishHints(text: string): string {
  if (!hasArabic(text)) {
    return text;
  }
  let result = readHours(normalize(text));
  dictionary.forEach(([pattern, english]) => {
    result = result.replace(pattern, english);
  });
  // "الكويز الثاني" is quiz 2.
  ordinals.forEach((ordinal, index) => {
    result = result.replace(new RegExp(`(quiz|exam|lab|assignment|project|report|lecture|section)\\s+(?:ال)?${ordinal}(?!\\p{L})`, "gu"), `$1 ${index + 1}`);
  });
  return result.replace(/\s+/g, " ").trim();
}

/** "10 صباحا", "3 م", "1 ظهرا": the half of the day. A lone م can also mean metres, so it needs a clock nearby. */
function readHours(text: string) {
  const named = text
    .replace(/(\d{1,2}(?::\d{2})?)\s*(?:صباحا|الصبح)(?!\p{L})/gu, "$1 AM")
    .replace(/(\d{1,2}(?::\d{2})?)\s*(?:مساءا?|ظهرا|عصرا|ليلا|الظهر|العصر|المغرب|بالليل)(?!\p{L})/gu, "$1 PM")
    .replace(new RegExp(`(الساعه\\s+(?:الحاديه\\s+عشره?|الثانيه\\s+عشره?|${hours.join("|")}))\\s+(?:صباحا|الصبح)(?!\\p{L})`, "gu"), "$1 AM")
    .replace(new RegExp(`(الساعه\\s+(?:الحاديه\\s+عشره?|الثانيه\\s+عشره?|${hours.join("|")}))\\s+(?:مساءا?|ظهرا|عصرا|ليلا)(?!\\p{L})`, "gu"), "$1 PM");
  return named.replace(/((?:الساعه\s+)\d{1,2}(?::\d{2})?|\d{1,2}:\d{2})\s*([صم])(?!\p{L})/gu, (_match, clock: string, half: string) => `${clock} ${half === "ص" ? "AM" : "PM"}`);
}
