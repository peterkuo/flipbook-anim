# Flipbook Studio (`flipbook-anim`) 專案知識庫

> 最後壓縮日期：2026-12-26（初版建立）
> 本檔為 `flipbook-anim` 專案專屬知識（隨專案 Git 保存，換任何 AI 皆可無痛接手）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- Top 100 公投榜 #079（對標 FlipaClip / RoughAnimator / Procreate Dreams）：用 80/20 極簡手繪時間軸、紅藍洋蔥皮與解鎖多圖層，終結同類 App「匯出強制巨大浮水印、多圖層鎖訂閱」的痛點，提供 3 秒即開、純本機無浮水印 GIF／影片匯出的手繪翻頁動畫本。

### 🏛️ 不可動憲法原則
- 100% 純前端靜態、零後端、免登入、零廣告、零浮水印匯出。
- 嚴防 iOS Safari 記憶體與相容性坑：禁用 40MB+ AI 模型與需要 COOP/COEP 的 FFmpeg.wasm。
- 開箱即有預設範例動畫（彈跳小球），零強制教學彈窗，首屏 1 秒即可播放與繪圖。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-26`：公投榜 #079 規格——「匯出影片強制加巨大浮水印、多圖層鎖訂閱 → 極簡手繪時間軸、洋蔥皮前後幀預覽與多圖層支援，純本地匯出 MP4/GIF 動畫」。
- `2026-12-26`：「嚴禁本對話執行 `gh repo create`、空等 `gh-throttle.mjs` 冷卻、推送 GitHub 或修改 `webApps` 公開清單」，統一由常駐窗口「GH 發布員」單線發布。

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-26`｜**影片匯出方案取捨（無 FFmpeg.wasm）**｜FFmpeg.wasm 約 30–40MB 且強制需要 COOP/COEP HTTP 標頭，在 GitHub Pages 與 `file://offline.html` 皆無法開箱運作且易讓 iOS Safari 爆記憶體。改用「內建純 JS GIF89a 編碼器（`gif.js`，100% 離線可用）」＋「瀏覽器原生 `MediaRecorder`（免載入外部檔，依裝置自動輸出 MP4 或 WebM）」＋「PNG 精靈圖備援」。
- `2026-12-26`｜**自動暫存採 `localStorage` 而非 `IndexedDB`**｜`webapp-kit` 的歷史版本封存器（`tools/history.mjs`）為了確保舊版安全隔離，僅允許改寫 `localStorage.getItem/setItem/removeItem` 並阻擋 `indexedDB`。因此本版採壓縮透明 PNG 字串存於 `localStorage`（12 幀示範僅數十 KB），並搭配一鍵 `.flipbook.json` 備份應對大型作品。
- `2026-12-26`｜**畫布尺寸與記憶體上限**｜預設 `640×480`（可選 `16:9`/`1:1`/`9:16`），LRU 圖片快取上限 180 筆、Undo 堆疊上限 30 步且共用不可變 PNG 字串，確保手機與 iOS Safari 流暢不崩潰。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- `2026-12-26`｜預設停留第 3 幀｜開箱即讓紅（前 2 幀）與藍（後 2 幀）洋蔥皮殘影同時顯現，免文字教學一眼看懂核心賣點。
- `2026-12-26`｜麥克筆防疊色髒污｜繪製中改用獨立 `strokeCanvas` 搭配 CSS `opacity`，結束筆劃才以 `globalAlpha` 單次合成進圖層，呈現滑順不重疊的半透明筆觸。

### 踩坑與解法
- `2026-12-26`｜`site.js` 多 `<dialog>` 誤選｜範本原寫 `document.querySelector('dialog').open`，當頁面新增 Export/Project 對話框時會抓到第一個對話框而非 Help。解法：改為 `document.getElementById('helpDialog') || document.querySelector('dialog')` `[promote:global]`。
- `2026-12-26`｜離線單檔與 `history.mjs` 靜態掃描｜`fixedHTML()` 會阻擋 JS 內任何 `href=`、`src=` 字面字串。解法：一律透過 DOM API（`a.href = ...`、`img.src = ...`）指派，絕不拼接屬性字串。

### 🚫 故意不做／已否決方案
- `2026-12-26`｜不引入 FFmpeg.wasm｜體積過大、需要 COOP/COEP、與 GitHub Pages 及單檔離線衝突。
- `2026-12-26`｜Beta 期不塞 18 語系 UI 翻譯｜先以 `en` + `zh-TW` 把手感與匯出做紮實，待轉正前再一次補齊並過 Persona QA。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無）
