# Калорії по фото — PWA

Застосунок встановлюється на iPhone, iPad, Android, Windows і Mac. Один Cloudflare Worker роздає сам застосунок (`public/`) і обробляє `/api/analyze`: передає фото в Claude API і тримає ключ у секреті.

## Структура
- `public/` — застосунок (index.html, app.js, manifest, service worker, іконки)
- `src/worker.js` — сервер: перевірка запиту, ліміт запитів, виклик Claude
- `wrangler.toml` — налаштування Cloudflare

## Запуск в інтернеті (один раз)

1. Встанови Node.js:
   ```bash
   brew install node
   ```
2. Отримай API-ключ на https://platform.claude.com (розділ API Keys). Там же в Billing поповни баланс і постав місячний ліміт витрат, наприклад $5.
3. Зареєструйся на https://dash.cloudflare.com (безкоштовно).
4. У Терміналі в цій папці:
   ```bash
   npm install
   ```
   ```bash
   npx wrangler login
   ```
   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY
   ```
   (встав ключ, коли попросить)
   ```bash
   npx wrangler deploy
   ```
5. Wrangler покаже адресу на кшталт `https://kcal-photo.<твоє-імʼя>.workers.dev`. Це і є застосунок.

## Встановлення на пристрій
- **iPhone / iPad:** відкрий адресу в Safari → «Поділитися» → «На початковий екран».
- **Android:** Chrome → меню ⋮ → «Встановити застосунок».
- **Windows / Mac:** Chrome або Edge → значок встановлення в адресному рядку.

## Оновлення
Змінив файли → `npx wrangler deploy`. Встановлені копії підтягнуть нову версію при наступному запуску з інтернетом.

## Важливо
- Модель: Claude Opus 5.5 з `effort: "low"`. Увімкнено запасну модель на випадок відмови (`fallbacks: "default"`).
- Ліміт: 10 аналізів на хвилину з однієї IP. Сервер приймає запити лише зі сторінки застосунку. Все одно постав ліміт витрат у консолі Anthropic: адресу може знайти будь-хто.
- Щоденник зберігається в браузері кожного пристрою окремо, без синхронізації.
