package dev.waqt.app;

import java.util.Locale;

public final class WaqtStrings {
    private WaqtStrings() {}

    public static String normLang(String lang) {
        if ("id".equals(lang) || "ms".equals(lang) || "ar".equals(lang)) {
            return lang;
        }
        return "en";
    }

    /** Arabic plural selection: zero, one, two, few (3-10), many (11-99), other. */
    static String arPlural(int n, String zero, String one, String two, String few, String many, String other) {
        int c = n % 100;
        if (n == 0 && zero != null) return zero;
        if (n == 1) return one;
        if (n == 2) return two;
        if (c >= 3 && c <= 10) return few;
        if (c >= 11) return many;
        return other;
    }

    public static boolean isRtl(String lang) {
        return "ar".equals(lang);
    }

    private static boolean isKnownPrayer(String key) {
        String k = key != null ? key.toLowerCase(Locale.US) : "";
        return k.equals("fajr") || k.equals("dhuhr") || k.equals("asr") || k.equals("maghrib") || k.equals("isha");
    }

    public static String prayerName(String lang, String key) {
        String l = normLang(lang);
        String k = key != null ? key.toLowerCase(Locale.US) : "";
        switch (l) {
            case "id":
                switch (k) {
                    case "fajr": return "Subuh";
                    case "dhuhr": return "Zuhur";
                    case "asr": return "Asar";
                    case "maghrib": return "Magrib";
                    case "isha": return "Isya";
                    default: return "Waktu Salat";
                }
            case "ms":
                switch (k) {
                    case "fajr": return "Subuh";
                    case "dhuhr": return "Zohor";
                    case "asr": return "Asar";
                    case "maghrib": return "Maghrib";
                    case "isha": return "Isyak";
                    default: return "Waktu Solat";
                }
            case "ar":
                switch (k) {
                    case "fajr": return "الفجر";
                    case "dhuhr": return "الظهر";
                    case "asr": return "العصر";
                    case "maghrib": return "المغرب";
                    case "isha": return "العشاء";
                    default: return "وقت الصلاة";
                }
            default:
                switch (k) {
                    case "fajr": return "Fajr";
                    case "dhuhr": return "Dhuhr";
                    case "asr": return "Asr";
                    case "maghrib": return "Maghrib";
                    case "isha": return "Isha";
                    default: return "Prayer time";
                }
        }
    }

    public static String prayerTimeTitle(String lang) {
        return prayerName(lang, "");
    }

    public static String badge(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id": return khushu ? "Khusyuk · waktu salat" : "Waktu salat";
            case "ms": return khushu ? "Khusyuk · waktu solat" : "Waktu solat";
            case "ar": return khushu ? "الخشوع · وقت الصلاة" : "حان وقت الصلاة";
            default: return khushu ? "Khushu · time to pray" : "Prayer time";
        }
    }

    public static String subtitle(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id":
                return khushu
                        ? "Tetaplah tenang bersama salatmu. Kalau kamu membuka aplikasi hiburan, pengingat ini muncul lagi."
                        : "Rehat sejenak dari layar. Pilih durasi fokus, lalu mulai salat.";
            case "ms":
                return khushu
                        ? "Kekal tenang dengan solat anda. Membuka aplikasi sosial akan memaparkan peringatan ini semula."
                        : "Rehat seketika daripada skrin. Pilih tempoh fokus dan mulakan solat anda.";
            case "ar":
                return khushu
                        ? "هذه لحظة للصلاة بهدوء. إذا فُتح أحد التطبيقات التي اخترتها يعود هذا التذكير."
                        : "وقفة قصيرة عن التصفّح. اختيار المدة التي تحتاجها، ثم الصلاة.";
            default:
                return khushu
                        ? "Stay with your prayer. If you open a chosen app, this reminder returns."
                        : "Pause your feed. Pick how long you need, then pray.";
        }
    }

    public static String surahLabel(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id": return khushu ? "QS. Al-Mu'minun 23:1–2" : "QS. An-Nisa' 4:103";
            case "ms": return khushu ? "Surah Al-Mu'minun 23:1–2" : "Surah An-Nisa' 4:103";
            case "ar": return khushu ? "سورة المؤمنون \u206623:1–2\u2069" : "سورة النساء \u20664:103\u2069";
            default: return khushu ? "Surah Al-Mu'minun 23:1–2" : "Surah An-Nisa' 4:103";
        }
    }

    /** Verbatim from named editions (see lib/scriptureData.ts, design/copy/SCRIPTURE_AUDIT.md). */
    public static String verseArabic(boolean khushu) {
        return khushu
                ? "قَدْ أَفْلَحَ ٱلْمُؤْمِنُونَ\nٱلَّذِينَ هُمْ فِى صَلَاتِهِمْ خَٰشِعُونَ"
                : "فَإِذَا قَضَيْتُمُ ٱلصَّلَوٰةَ فَٱذْكُرُوا۟ ٱللَّهَ قِيَٰمًۭا وَقُعُودًۭا وَعَلَىٰ جُنُوبِكُمْ ۚ فَإِذَا ٱطْمَأْنَنتُمْ فَأَقِيمُوا۟ ٱلصَّلَوٰةَ ۚ إِنَّ ٱلصَّلَوٰةَ كَانَتْ عَلَى ٱلْمُؤْمِنِينَ كِتَٰبًۭا مَّوْقُوتًۭا";
    }

    /** Translation under the Arabic: en Saheeh International, id Kemenag, ms Basmeih; empty for Arabic. */
    public static String verseMeaning(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id":
                return khushu
                        ? "Sungguh beruntung orang-orang yang beriman, (yaitu) orang yang khusyuk dalam salatnya,"
                        : "Selanjutnya, apabila kamu telah menyelesaikan salat(mu), ingatlah Allah ketika kamu berdiri, pada waktu duduk dan ketika berbaring. Kemudian, apabila kamu telah merasa aman, maka laksanakanlah salat itu (sebagaimana biasa). Sungguh, salat itu adalah kewajiban yang ditentukan waktunya bagi orang-orang yang beriman.";
            case "ms":
                return khushu
                        ? "Sesungguhnya berjayalah orang-orang yang beriman, Iaitu mereka yang khusyuk dalam sembahyangnya;"
                        : "Kemudian apabila kamu telah selesai mengerjakan sembahyang, maka hendaklah kamu menyebut dan mengingati Allah semasa kamu berdiri atau duduk, dan semasa kamu berbaring. Kemudian apabila kamu telah merasa tenteram (berada dalam keadaan aman) maka dirikanlah sembahyang itu (dengan sempurna sebagaimana biasa). Sesungguhnya sembahyang itu adalah satu ketetapan yang diwajibkan atas orang-orang yang beriman, yang tertentu waktunya.";
            case "ar":
                return "";
            default:
                return khushu
                        ? "Certainly will the believers have succeeded: They who are during their prayer humbly submissive"
                        : "And when you have completed the prayer, remember Allah standing, sitting, or [lying] on your sides. But when you become secure, re-establish [regular] prayer. Indeed, prayer has been decreed upon the believers a decree of specified times.";
        }
    }

    public static String timeLeftLabel(String lang) {
        switch (normLang(lang)) {
            case "id": return "Waktu tersisa";
            case "ms": return "Masa berbaki";
            case "ar": return "الوقت المتبقي";
            default: return "Time left";
        }
    }

    public static String durationLabel(String lang) {
        switch (normLang(lang)) {
            case "id": return "Durasi fokus";
            case "ms": return "Tempoh khusyuk";
            case "ar": return "كم من الوقت؟";
            default: return "How long?";
        }
    }

    public static String minChip(String lang, int mins) {
        switch (normLang(lang)) {
            case "id": return mins + " mnt";
            case "ms": return mins + " min";
            case "ar": return mins + " د";
            default: return mins + " min";
        }
    }

    public static String enterPrayerBtn(String lang, int mins) {
        switch (normLang(lang)) {
            case "id": return "Mulai Salat (" + mins + " mnt)";
            case "ms": return "Mulakan Solat (" + mins + " min)";
            case "ar": return "بدء الصلاة · " + mins + " د";
            default: return "Enter Prayer (" + mins + " min)";
        }
    }

    public static String plusFiveBtn(String lang) {
        switch (normLang(lang)) {
            case "id": return "+5 mnt";
            case "ms": return "+5 min";
            case "ar": return "\u200E+5 د";
            default: return "+5 min";
        }
    }

    public static String finishedBtn(String lang) {
        switch (normLang(lang)) {
            case "id": return "Sudah salat · Catat";
            case "ms": return "Sudah solat · Catat";
            case "ar": return "صلّيت";
            default: return "I’ve prayed";
        }
    }

    public static String holdSnoozeBtn(String lang) {
        switch (normLang(lang)) {
            case "id": return "Tahan 5 detik untuk menunda (5 mnt)";
            case "ms": return "Tahan 5 saat untuk tangguh (5 min)";
            case "ar": return "ضغط مطوّل 5 ثوانٍ لتأجيل 5 دقائق";
            default: return "Hold 5 seconds to snooze";
        }
    }

    public static String keepHoldingBtn(String lang, double remSec) {
        switch (normLang(lang)) {
            case "id": return String.format(Locale.US, "Tahan terus (%.1f dtk)...", remSec);
            case "ms": return String.format(Locale.US, "Terus menahan (%.1f s)...", remSec);
            case "ar": return String.format(Locale.US, "استمرار الضغط · %.1f ث", remSec);
            default: return String.format(Locale.US, "Keep holding (%.1fs)", remSec);
        }
    }

    public static String testToast(String lang, int seconds) {
        switch (normLang(lang)) {
            case "id": return "Jeda salat mulai " + seconds + " detik lagi. Buka Instagram atau TikTok.";
            case "ms": return "Jeda solat bermula dalam " + seconds + " saat. Buka Instagram atau TikTok.";
            case "ar": return arPlural(seconds,
                    "تبدأ وقفة الصلاة خلال " + seconds + " ثانية. يمكنك فتح Instagram أو TikTok.", "تبدأ وقفة الصلاة خلال ثانية. يمكنك فتح Instagram أو TikTok.", "تبدأ وقفة الصلاة خلال ثانيتين. يمكنك فتح Instagram أو TikTok.",
                    "تبدأ وقفة الصلاة خلال " + seconds + " ثوانٍ. يمكنك فتح Instagram أو TikTok.", "تبدأ وقفة الصلاة خلال " + seconds + " ثانية. يمكنك فتح Instagram أو TikTok.", "تبدأ وقفة الصلاة خلال " + seconds + " ثانية. يمكنك فتح Instagram أو TikTok.");
            default: return "The prayer pause starts in " + seconds + " seconds. Open Instagram or TikTok.";
        }
    }

    public static String notifTitle(String lang) {
        switch (normLang(lang)) {
            case "id": return "waqt. Prayer Guard aktif";
            case "ms": return "Penjaga Solat waqt. aktif";
            case "ar": return "\u2066waqt. Prayer Guard\u2069 يعمل";
            default: return "waqt. Prayer Guard is on";
        }
    }

    public static String notifBody(String lang) {
        switch (normLang(lang)) {
            case "id": return "Hanya melihat aplikasi pilihanmu yang dibuka saat waktu salat.";
            case "ms": return "Hanya menyemak aplikasi pilihan semasa waktu solat.";
            case "ar": return "يتحقق فقط من فتح التطبيقات التي اخترتها، وقت الصلاة.";
            default: return "Only checks if a chosen app opens, during prayer windows.";
        }
    }

    // NEEDS NATIVE-SPEAKER REVIEW (id/ms/ar).
    public static String reminderTitle(String lang, String key) {
        if (!isKnownPrayer(key)) {
            switch (normLang(lang)) {
                case "id": return "Waktu salat sudah masuk";
                case "ms": return "Masuk waktu solat";
                case "ar": return "حان وقت الصلاة";
                default: return "It’s time to pray";
            }
        }
        String n = prayerName(lang, key);
        switch (normLang(lang)) {
            case "id": return "Waktu " + n + " sudah masuk";
            case "ms": return "Masuk waktu " + n;
            case "ar": return "حان وقت " + n;
            default: return "It’s time for " + n;
        }
    }

    public static String reminderBody(String lang) {
        switch (normLang(lang)) {
            case "id": return "Tenangkan diri sebentar, kalau kamu sudah siap.";
            case "ms": return "Sejenak tenang, bila anda sedia.";
            case "ar": return "لحظة هدوء متى تيسّر لك.";
            default: return "Take a quiet moment when you’re ready.";
        }
    }

    public static String reminderChannelName(String lang) {
        switch (normLang(lang)) {
            case "id": return "Pengingat lembut waktu salat";
            case "ms": return "Peringatan lembut waktu solat";
            case "ar": return "تذكيرات الصلاة";
            default: return "Prayer reminders";
        }
    }
}
