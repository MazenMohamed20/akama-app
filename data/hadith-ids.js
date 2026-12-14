/* The hadith of the day rotates through this fixed list of HadeethEnc ids.
   Ids only: the text itself is fetched from HadeethEnc.com and shown exactly
   as it comes back, in the reader's chosen language, with its source line.
   Every id below was checked against the API for both Arabic and English. */
export const DAILY_HADITH = [
  '5346', // كل معروف صدقة
  '4709', // لا تغضب
  '3017', // إذا أحب الرجل أخاه فليخبره أنه يحبه
  '4191', // من خرج في طلب العلم فهو في سبيل الله حتى يرجع
  '3567', // أفضل الذكر: لا إله إلا الله
  '4939', // من يحرم الرفق يحرم الخير
  '5344', // كل بني آدم خطاء
  '6180', // كان رسول الله صلى الله عليه وسلم أحسن الناس خلقا
  '3420', // هلك المتنطعون
  '4204', // من يرد الله به خيرا يصب منه
  '5353', // من تشبه بقوم فهو منهم
  '3716', // رحم الله رجلا سمحا إذا باع
  '4555', // إن الله لا ينظر إلى صوركم وأموالكم
  '3702', // حجبت النار بالشهوات
  '3581', // الجنة أقرب إلى أحدكم من شراك نعله
  '3475', // من يضمن لي ما بين لحييه
  '5364', // لا تسبوا الأموات
  '4721', // لو أنكم تتوكلون على الله حق توكله
  '5348', // لا تحقرن من المعروف شيئا
  '5351', // ليس الشديد بالصرعة
  '3706', // حق المسلم على المسلم خمس
  '3018', // كان النبي صلى الله عليه وسلم يعجبه التيمن
  '3321', // كان كلام رسول الله صلى الله عليه وسلم كلاما فصلا
  '3135', // الساعي على الأرملة والمسكين
];

/** Same hadith for the whole day, for everyone, changing at local midnight. */
export function dailyHadithId(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return DAILY_HADITH[((day % DAILY_HADITH.length) + DAILY_HADITH.length) % DAILY_HADITH.length];
}
