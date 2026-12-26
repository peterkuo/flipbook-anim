# Flipbook Studio (`flipbook-anim`) 專案規則

此為獨立的 GitHub Pages 靜態 Web App。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案具體需求與例外優先。用繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先完整讀完第一層與第二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- 版號用小寫 `v` 加至少三位十進位整數（`v001`、`v002`…）。目前為試作 **`v001 · Beta`**（`version.js` 保持嚴格格式 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta`）。
- App 交付內容修改後先核對 `origin/main`（首次未建倉前無遠端），首次預覽前執行 `node tools/prepare-preview.mjs` 建置 `offline.html`，再跑 `node --test tools/verify.mjs` 與無頭瀏覽器驗證。
- **新 App 首發 GH 單線解耦**：本 App 首發由常駐窗口「**GH 發布員**」單線建倉、推送、啟用 Pages 與投遞 `directory-queue`；個別開發對話切勿自行執行 `gh repo create` 或修改 `webApps`。
- 公開收錄的 `tools/directory-names.json` 已填妥 18 語系名稱。正式發布後仍保留 `by TaiOne` 純文字署名、MIT License、`history/index.json` 機制與 GoatCounter `/flipbook-anim/` 統計限定。

## 本專案特有需求與紅線（Top 100 #079）

- **定位**：對標 FlipaClip / RoughAnimator / Procreate Dreams 的 80/20 純淨手繪翻頁動畫本。
- **核心價值**：無浮水印、不鎖多圖層訂閱；純前端靜態、零後端、免登入、零廣告、離線單檔完整可用。
- **iOS Safari 記憶體與相容性紅線**：
  - 禁用 40MB+ AI 模型與需要 COOP/COEP 標頭的 FFmpeg.wasm。
  - GIF 匯出使用內建零依賴純 JS GIF89a 編碼器（`gif.js`）；影片匯出採用瀏覽器原生 `MediaRecorder` + `canvas.captureStream(fps)`（依裝置自動選擇 MP4/WebM，不支援時誠實提示並引導 GIF/PNG 精靈圖）。
  - 內部畫布維持合宜解析度（預設 `640×480`），圖片快取採 LRU 上限（180 筆），Undo 快照上限 30 步且共用不可變 PNG 字串以控管記憶體。
- **開箱即用**：無存檔或 `localStorage` 損毀時自動載入內建 12 幀「彈跳小球（雙圖層＋擠壓伸展＋洋蔥皮）」示範動畫。
- **紀錄保存**：自動暫存 `localStorage`（直呼 `localStorage.getItem/setItem/removeItem` 以相容 `history.mjs` 封存隔離），並提供一鍵 `.flipbook.json` 專案備份與還原。
- **Beta 期雙語 UI**：工具操作介面首波提供完整英文（`en`）與繁體中文（`zh-TW`），其餘 16 語系暫退回英文；`webapp-kit` 共用說明殼層與 `tools/directory-names.json` 維持全 18 語系。轉正式版前須補齊全 18 語系 UI 並通過 5 角色黑盒假人驗貨（Persona QA）。
