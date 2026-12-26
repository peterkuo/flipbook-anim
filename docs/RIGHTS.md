# Flipbook Studio (`flipbook-anim`) 素材與授權

起始架構、共用翻譯殼層、服務工作者與工具來自本機 `webapp-kit`，保留既有 MIT 授權與 TaiOne 筆名聲明。TaiOne 僅作個人筆名，商標已沿用既有查核紀錄，不再重複查核。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `webapp-kit` 範本程式與通用 18 語系殼層 | TaiOne · MIT License | 可修改、再散布，需保留 MIT 全文與著作權聲明 | `LICENSE`、`offline.html` · 2026-12-26 |
| `gif.js` 純 JS GIF89a 編碼器（自行撰寫，零第三方套件） | TaiOne · MIT License | 原創實作，無外部相依 | `LICENSE` · 2026-12-26 |
| `sample.js` 12 幀彈跳小球示範動畫（程式即時生成） | TaiOne · MIT License | 原創幾何繪製，無外部素材 | `LICENSE` · 2026-12-26 |
| `icons/app-180.png`、`app-192.png`、`app-512.png`（由 `tools/icons.mjs` 原創繪製） | TaiOne · MIT License | 原創程式算圖，無第三方字型或圖庫 | `tools/icons.mjs` · 2026-12-26 |
| 介面圖示（內聯 SVG 統一線條） | TaiOne · MIT License | 原創 SVG 路徑，無外部圖示庫 | `index.html`、`app.js` · 2026-12-26 |

## 第三方依賴

- **零執行期外部依賴**：無 CDN、無外部字型、無 FFmpeg.wasm、無第三方統計腳本。

## 歷史版本

每次封存核對原版 LICENSE 與再散布條件，保留原始署名及完整授權。封存自乾淨的單檔，為隔離偏好、限制連線與下載加入必要程式，未新增外部服務。歷史檔不載入統計，排除重大風險版時同步撤下檔案。

## 瀏覽統計（2026-12-26）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線瀏覽，限定 `https://peterkuo.github.io/flipbook-anim/` 及其 `index.html`。未散布第三方統計程式。僅傳固定路徑 `/flipbook-anim/`、固定標題與隨機防快取值，排除網址參數、畫作與輸入。本機預覽、離線單檔與歷史版本不啟用。
