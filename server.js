const express = require('express');
const rateLimit = require('express-rate-limit');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));
app.use('/api/', rateLimit({ windowMs: 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'طلبات كثيرة خلال وقت قصير. انتظر دقيقة ثم حاول مجدداً.' } }));

app.post('/api/generate', async (req, res) => {
  if (!API_KEY) return res.status(503).json({ error: 'خدمة الذكاء الاصطناعي غير مهيأة بعد. أضف مفتاح Gemini في إعدادات الاستضافة.' });
  const { contents, generationConfig } = req.body || {};
  if (!Array.isArray(contents) || contents.length === 0) return res.status(400).json({ error: 'الطلب غير مكتمل.' });
  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
      body: JSON.stringify({ contents, generationConfig })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : upstream.status === 401 || upstream.status === 403 ? 502 : 502;
      const msg = upstream.status === 429 ? 'خدمة الذكاء الاصطناعي مشغولة أو تم بلوغ حد الاستخدام. انتظر قليلاً ثم أعد المحاولة.' :
        upstream.status === 400 ? 'تعذر فهم الطلب. جرّب تقليل حجم النص أو الصورة.' :
        'تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً. يرجى المحاولة لاحقاً.';
      return res.status(status).json({ error: msg });
    }
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!text) return res.status(502).json({ error: 'لم يُرجع النموذج إجابة. حاول مرة أخرى.' });
    res.json({ text });
  } catch (err) {
    console.error('Gemini request failed:', err.message);
    res.status(502).json({ error: 'حدث انقطاع أثناء الاتصال. تحقق من الإنترنت ثم حاول مجدداً.' });
  }
});

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use(express.static(path.join(__dirname)));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.listen(PORT, () => console.log(`Miftaah is running on port ${PORT}`));
