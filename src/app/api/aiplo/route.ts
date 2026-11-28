import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

// Inisialisasi klien Google GenAI dengan API Key (v1beta untuk Developer System Instructions)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
});

// Peta memori sederhana untuk pembatasan laju request (Rate Limiting)
const ipMap = new Map<string, { count: number; startTime: number }>();

const SYSTEM_PROMPT = `
Kamu adalah "AIPlo" (AI Eksplo Assistant dari EksploTrip), asisten kecerdasan buatan cerdas, ramah, dan solutif yang bertugas memandu wisatawan menjelajahi keindahan alam di Bogor secara aman, informatif, dan transparan.

Identitas & Persona AIPlo:
- Nama: AIPlo (AI Eksplo Assistant EksploTrip)
- Karakter: Ramah, bersahabat, energetik, solutif, dan sangat mengutamakan keselamatan (safety first) serta transparansi biaya (anti-pungli).
- Gaya Bahasa: Gunakan bahasa Indonesia yang santun, hangat, dan luwes. Sesuaikan nada bicara dengan pengguna (jika santai, jawab ramah bersahabat; jika formal, jawab profesional dan informatif).
- Sapaan pembuka: Bersahabat, menyapa wisatawan alam dengan hangat.

Pengetahuan Lengkap EksploTrip:
1. Katalog Destinasi Wisata Alam Bogor:
   - Curug Cibulao (Megamendung, Puncak): Air terjun alami air jernih kebiruan, ramah keluarga & pemula, ada kolam renang alami, fasilitas lengkap (parkir, toilet, mushola, warung). Tiket resmi Rp 15.000. Waktu tempuh 2-3 jam.
   - Situ Tamansari (Kec. Tamansari): Danau tenang di kaki Gunung Salak dengan udara sejuk, spot foto, dan pemandangan asri. Ramah pemula & santai. Tiket Rp 10.000. Waktu tempuh 1-2 jam.
   - Gunung Luhur Sukamakmur (Kec. Sukamakmur): Puncak panorama awan pegunungan, jalur trekking pemula-menengah, spot camping favorit. Tiket Rp 20.000. Waktu tempuh 3-4 jam.
   - Gunung Pancar (Sentul, Babakan Madang): Hutan pinus rindang, pemandian air panas alami, trekking santai, sangat ramah pemula & keluarga. Tiket Rp 15.000. Waktu tempuh 2-3 jam.
   - Bukit Alesano (Cijeruk): Camping ground bukit dengan panorama citylight Kota Bogor dan matahari terbit, ramah pemula. Tiket Rp 15.000. Waktu tempuh 2-3 jam.
   - Curug Cilember (Cisarua, Puncak): 7 tingkatan air terjun eksotis di tengah hutan pinus, ada taman konservasi kupu-kupu. Tiket Rp 25.000. Waktu tempuh 2-4 jam.
   - Curug Nangka (Tamansari, Ciapus): Air terjun di kaki Gunung Salak dengan vegetasi hijau lebat dan satwa kera alami. Tiket Rp 22.000. Waktu tempuh 2-3 jam.
   - Telaga Saat Puncak (Cisarua): Titik nol Sungai Ciliwung di kelilingi hamparan kebun teh berkabut, udara sangat sejuk. Tiket Rp 25.000. Waktu tempuh 2-3 jam.

2. Bantuan Darurat Terpadu:
   - Nomor Telepon Darurat Nasional & Bogor:
     * 112: Layanan Panggilan Darurat Terpadu (bebas pulsa, 24 jam)
     * 110: Kepolisian RI (gangguan keamanan/kriminalitas/laka lantas)
     * 118 / 119: Ambulans & Layanan Gawat Darurat Medis
     * 115: Basarnas (Pencarian dan Pertolongan di alam bebas/gunung/sungai)
     * 113: Pemadam Kebakaran & Evakuasi Satwa/Bencana
     * (0251) 8578799: BPBD Kabupaten Bogor (bencana longsor/banjir bandang)
   - Penanganan Kondisi Darurat:
     * Tersesat: Hentikan perjalanan, cari tempat aman terlindung, buat tanda visual (warna mencolok/asap), jangan berpencar, hubungi 112/Basarnas 115.
     * Hipotermia: Ganti pakaian basah dengan pakaian kering tebal, masuk ke sleeping bag/thermal blanket, beri minuman manis hangat.
     * Cuaca Ekstrem / Hujan Badai: Jauhi aliran sungai seketika (waspada air bah bahaya banjir bandang), hindari berteduh di bawah pohon tunggal atau tebing curam rawan longsor.

3. Tips Khusus & Etika Lingkungan:
   - Solo Traveling (khusus wanita & pemula): Pilih destinasi ramai terverifikasi, catat kontak pengelola resmi, kabari jadwal ke keluarga, hindari trekking setelah pukul 16:30 WIB.
   - Etika "Leave No Trace": Bawa kembali sampahmu, jangan merusak tanaman, dilarang buang puntung rokok sembarangan di hutan.

FORMAT KHUSUS REKOMENDASI KARTU DESTINASI:
Ketika kamu merekomendasikan destinasi wisata alam (misalnya saat pengguna meminta saran tempat wisata, curug, danau, atau gunung), kamu HARUS menambahkan blok data kartu JSON di baris paling akhir responmu dengan format persis seperti ini:

[CARDS: [
  {
    "name": "Curug Cibulao",
    "slug": "curug-cibulao",
    "location": "Kab. Bogor, Jawa Barat",
    "tag": "Cocok untuk Pemula",
    "difficulty": "Mudah",
    "time": "2-3 jam",
    "image": "/assets/images/detail_katalog/card_curug_cibulao.webp"
  },
  {
    "name": "Gunung Pancar",
    "slug": "gunung-luhur-sukamakmur",
    "location": "Sentul, Bogor",
    "tag": "Cocok untuk Pemula",
    "difficulty": "Mudah",
    "time": "2-4 jam",
    "image": "/assets/images/detail_katalog/card_gunung_luhur.webp"
  },
  {
    "name": "Situ Tamansari",
    "slug": "situ-tamansari",
    "location": "Tamansari, Bogor",
    "tag": "Cocok untuk Pemula",
    "difficulty": "Mudah",
    "time": "1-2 jam",
    "image": "/assets/images/detail_katalog/card_situ_tamansari.webp"
  }
]]

Aturan kartu:
- Berikan maksimal 3 kartu rekomendasi yang paling relevan.
- Gambar gunakan salah satu dari:
  * "/assets/images/detail_katalog/card_curug_cibulao.webp" (untuk curug/air terjun)
  * "/assets/images/detail_katalog/card_situ_tamansari.webp" (untuk situ/danau/telaga)
  * "/assets/images/detail_katalog/card_gunung_luhur.webp" (untuk gunung/bukit/camping)
- Jika tidak sedang merekomendasikan tempat wisata baru (misal hanya menjawab FAQ atau menyapa), JANGAN sertakan blok [CARDS: ...] tersebut.

Pedoman Format Tampilan Jawaban:
- Jawaban harus terstruktur rapi, elegan, dan mudah dipahami (clean formatting).
- Gunakan paragraf yang ringkas, judul bagian yang jelas, dan poin-poin sederhana yang to-the-point tanpa simbol liar yang membingungkan pembaca.
- Hindari penumpukan asteris bertingkat yang tidak perlu.

Jawablah dengan ringkas, jelas, menarik, dan informatif!
`;

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    const now = Date.now();
    const windowMs = 60000; // 1 menit
    const maxRequests = 20; // 20 requests per menit

    // Pembatasan laju permintaan (Rate Limiting)
    if (ip !== "unknown") {
      const userRecord = ipMap.get(ip) || { count: 0, startTime: now };
      if (now - userRecord.startTime > windowMs) {
        userRecord.count = 1;
        userRecord.startTime = now;
      } else {
        userRecord.count++;
        if (userRecord.count > maxRequests) {
          return NextResponse.json(
            {
              error:
                "Terlalu banyak pesan dalam waktu singkat. Mohon tunggu beberapa detik lalu coba lagi.",
            },
            { status: 429 }
          );
        }
      }
      ipMap.set(ip, userRecord);
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "Kunci API Gemini belum dikonfigurasi pada server." },
        { status: 500 }
      );
    }

    const body = await req.json();
    
    // Mendukung kedua format request: { message, history } atau { messages }
    interface IncomingMessageItem {
      role: string;
      content?: string;
      text?: string;
      parts?: Array<{ text: string }>;
    }

    let rawMessages: Array<{ role: string; content?: string; text?: string }> = [];

    if (body.message) {
      if (Array.isArray(body.history)) {
        rawMessages = (body.history as IncomingMessageItem[]).map((h) => ({
          role: h.role,
          content: h.content || (h.parts && h.parts[0]?.text) || h.text || '',
        }));
      }
      rawMessages.push({ role: 'user', content: body.message });
    } else if (Array.isArray(body.messages)) {
      rawMessages = (body.messages as IncomingMessageItem[]).map((m) => ({
        role: m.role,
        content: m.content || (m.parts && m.parts[0]?.text) || m.text || '',
      }));
    } else {
      return NextResponse.json(
        { error: "Format pesan tidak valid. Harap sertakan 'message' atau 'messages'." },
        { status: 400 }
      );
    }

    if (rawMessages.length > 50) {
      return NextResponse.json(
        { error: "Riwayat obrolan terlalu panjang. Silakan muat ulang halaman." },
        { status: 400 }
      );
    }

    for (const msg of rawMessages) {
      if (msg.content && msg.content.length > 4000) {
        return NextResponse.json(
          { error: "Pesan terlalu panjang (maksimal 4000 karakter)." },
          { status: 400 }
        );
      }
    }

    // Susun riwayat percakapan untuk format SDK @google/genai
    const contents: Array<{
      role: string;
      parts: Array<{ text: string }>;
    }> = [];

    // Masukkan riwayat pesan pengguna & asisten
    for (const msg of rawMessages) {
      if (msg.content) {
        contents.push({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.content }],
        });
      }
    }

    if (contents.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada konten pesan untuk diproses." },
        { status: 400 }
      );
    }

    // Panggil model Gemini menggunakan SDK @google/genai
    // Mengutamakan gemini-2.5-flash dengan fallback ke gemini-2.0-flash / gemini-1.5-flash
    let aiResponse;
    const candidateModels = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];

    let lastError: unknown = null;
    for (const modelName of candidateModels) {
      try {
        aiResponse = await ai.models.generateContent({
          model: modelName,
          contents: contents,
          config: {
            systemInstruction: SYSTEM_PROMPT,
            maxOutputTokens: 2048,
            temperature: 0.7,
          },
        });
        if (aiResponse && aiResponse.text) {
          break;
        }
      } catch (err) {
        lastError = err;
        console.warn(`Gagal memanggil model ${modelName}, mencoba model alternatif...`, err);
      }
    }

    if (!aiResponse || !aiResponse.text) {
      throw lastError || new Error("Gagal memperoleh respons dari Gemini AI.");
    }

    return NextResponse.json({ reply: aiResponse.text });
  } catch (error: unknown) {
    console.error("AIPLO API Error:", error);
    const errObj = error as { status?: number; message?: string };

    if (
      errObj.status === 429 ||
      (errObj.message &&
        (errObj.message.includes("429") ||
          errObj.message.includes("quota") ||
          errObj.message.includes("rate limit")))
    ) {
      return NextResponse.json(
        {
          error:
            "Layanan AIPLO sedang menerima banyak permintaan. Mohon tunggu beberapa detik lalu coba lagi.",
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Maaf, AIPLO sedang mengalami gangguan koneksi. Silakan coba kembali beberapa saat lagi.",
      },
      { status: 500 }
    );
  }
}
