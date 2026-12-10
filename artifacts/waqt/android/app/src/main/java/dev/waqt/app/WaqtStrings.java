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

    public static boolean isRtl(String lang) {
        return "ar".equals(lang);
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
            case "id": return khushu ? "KHUSYUK · WAKTUNYA SALAT" : "WAQT · WAKTU SALAT";
            case "ms": return khushu ? "KHUSYUK · MASA UNTUK SOLAT" : "WAQT · WAKTU SOLAT";
            case "ar": return khushu ? "خشوع · وقت الصلاة" : "وقت · حان وقت الصلاة";
            default: return khushu ? "KHUSHU · TIME TO PRAY" : "WAQT · PRAYER TIME";
        }
    }

    public static String subtitle(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id":
                return khushu
                        ? "Tetap tenang bersama salatmu. Membuka aplikasi hiburan akan memunculkan pengingat ini lagi."
                        : "Jeda sejenak dari layar. Pilih durasi fokus lalu mulai salatmu.";
            case "ms":
                return khushu
                        ? "Kekal tenang dengan solat anda. Membuka aplikasi sosial akan memaparkan peringatan ini semula."
                        : "Rehat seketika daripada skrin. Pilih tempoh fokus dan mulakan solat anda.";
            case "ar":
                return khushu
                        ? "ابقَ مع صلاتك بهدوء. العودة إلى التطبيقات ستعيد هذا التذكير."
                        : "توقّف لحظة عن التصفح. اختر مدة التركيز ثم ابدأ صلاتك.";
            default:
                return khushu
                        ? "Stay with your prayer. Returning to social apps brings this reminder back."
                        : "Pause your feed. Choose your focus length and step into prayer.";
        }
    }

    public static String surahLabel(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id": return khushu ? "QS. Al-Mu'minun · 23:1–2" : "QS. An-Nisa' · 4:103";
            case "ms": return khushu ? "Surah Al-Mu'minun · 23:1–2" : "Surah An-Nisa' · 4:103";
            case "ar": return khushu ? "سورة المؤمنون · ٢٣:١–٢" : "سورة النساء · ٤:١٠٣";
            default: return khushu ? "Surah Al-Mu'minun · 23:1–2" : "Surah An-Nisa' · 4:103";
        }
    }

    public static String verseMeaning(String lang, boolean khushu) {
        switch (normLang(lang)) {
            case "id":
                return verseMeaningId(khushu);
            case "ms":
                return khushu
                        ? "\"Sesungguhnya berjayalah orang-orang yang beriman, iaitu mereka yang khusyuk dalam solatnya.\""
                        : "\"Sesungguhnya solat itu adalah satu ketetapan yang diwajibkan atas orang-orang yang beriman menurut waktunya.\"";
            case "ar":
                return "";
            default:
                return khushu
                        ? "\"Successful indeed are the believers—those who are humbly focused in their prayers.\""
                        : "\"Indeed, prayer has been decreed upon the believers at specified times.\"";
        }
    }

    public static String verseMeaningId(boolean khushu) {
        return khushu
                ? "\"Sungguh beruntung orang-orang yang beriman, yaitu orang-orang yang khusyuk dalam salatnya.\""
                : "\"Sungguh, salat itu adalah kewajiban yang ditentukan waktunya atas orang-orang yang beriman.\"";
    }

    public static String durationLabel(String lang) {
        switch (normLang(lang)) {
            case "id": return "Durasi khusyuk";
            case "ms": return "Tempoh khusyuk";
            case "ar": return "مدة الخشوع";
            default: return "Khushu length";
        }
    }

    public static String minChip(String lang, int mins) {
        switch (normLang(lang)) {
            case "id": return mins + " mnt";
            case "ms": return mins + " min";
            case "ar": return mins + " د";
            default: return mins + "m";
        }
    }

    public static String enterPrayerBtn(String lang, int mins) {
        switch (normLang(lang)) {
            case "id": return "Masuk Salat (" + mins + " mnt)";
            case "ms": return "Masuk Solat (" + mins + " min)";
            case "ar": return "ادخل الصلاة (" + mins + " د)";
            default: return "Enter Prayer (" + mins + " min)";
        }
    }

    public static String plusFiveBtn(String lang) {
        switch (normLang(lang)) {
            case "id": return "+5 mnt";
            case "ms": return "+5 min";
            case "ar": return "+٥ د";
            default: return "+5 min";
        }
    }

    public static String finishedBtn(String lang) {
        switch (normLang(lang)) {
            case "id": return "Saya sudah selesai · Check-in";
            case "ms": return "Saya sudah selesai · Daftar masuk";
            case "ar": return "لقد انتهيت · تسجيل الصلاة";
            default: return "I have finished · Check in";
        }
    }

    public static String holdSnoozeBtn(String lang) {
        switch (normLang(lang)) {
            case "id": return "Tahan 5 dtk untuk tunda (5 mnt)";
            case "ms": return "Tahan 5 saat untuk tangguh (5 min)";
            case "ar": return "اضغط ٥ ثوانٍ للتأجيل (٥ د)";
            default: return "Hold 5s to Snooze (5 min)";
        }
    }

    public static String keepHoldingBtn(String lang, double remSec) {
        switch (normLang(lang)) {
            case "id": return String.format(Locale.US, "Terus tahan (%.1f dtk)...", remSec);
            case "ms": return String.format(Locale.US, "Terus tahan (%.1f s)...", remSec);
            case "ar": return String.format(Locale.US, "واصل الضغط (%.1f ث)...", remSec);
            default: return String.format(Locale.US, "Keep holding (%.1fs)...", remSec);
        }
    }

    public static String testToast(String lang, int seconds) {
        switch (normLang(lang)) {
            case "id": return "Jeda salat dimulai dalam " + seconds + " dtk. Buka Instagram atau TikTok.";
            case "ms": return "Jeda solat bermula dalam " + seconds + " saat. Buka Instagram atau TikTok.";
            case "ar": return "يبدأ التذكير خلال " + seconds + " ثوانٍ. افتح Instagram أو TikTok.";
            default: return "Prayer pause starts in " + seconds + "s. Open Instagram or TikTok.";
        }
    }

    public static String notifTitle(String lang) {
        switch (normLang(lang)) {
            case "id": return "Penjaga Salat waqt. aktif";
            case "ms": return "Penjaga Solat waqt. aktif";
            case "ar": return "حارس الصلاة waqt. نشط";
            default: return "waqt. Prayer Guard active";
        }
    }

    public static String notifBody(String lang) {
        switch (normLang(lang)) {
            case "id": return "Hanya memeriksa aplikasi pilihan saat waktu salat.";
            case "ms": return "Hanya menyemak aplikasi pilihan semasa waktu solat.";
            case "ar": return "يتحقق فقط من التطبيقات المختارة أثناء وقت الصلاة.";
            default: return "Checks only selected app opens during prayer windows.";
        }
    }

    // NEEDS NATIVE-SPEAKER REVIEW (id/ms/ar).
    public static String reminderTitle(String lang, String key) {
        String n = prayerName(lang, key);
        switch (normLang(lang)) {
            case "id": return "Waktu " + n + " telah tiba";
            case "ms": return "Waktu " + n + " telah masuk";
            case "ar": return "دخل وقت " + n;
            default: return n + " has begun";
        }
    }

    public static String reminderBody(String lang) {
        switch (normLang(lang)) {
            case "id": return "Sejenak tenang, saat kamu siap.";
            case "ms": return "Satu detik tenang, apabila anda bersedia.";
            case "ar": return "لحظة هدوء متى ما كنت مستعدًا.";
            default: return "A quiet moment when you're ready.";
        }
    }

    public static String reminderChannelName(String lang) {
        switch (normLang(lang)) {
            case "id": return "Pengingat lembut waktu salat";
            case "ms": return "Peringatan lembut waktu solat";
            case "ar": return "تذكير لطيف بوقت الصلاة";
            default: return "Gentle prayer-time reminder";
        }
    }
}
