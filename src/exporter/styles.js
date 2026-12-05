/* CSS shipped with every preview and exported website. */
export const SITE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
html, body { margin: 0; padding: 0; }
body {
  font-family: "Segoe UI", Inter, system-ui, -apple-system, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  color: #1a1d27;
  background: #ffffff;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
h1, h2, h3, h4, h5, h6, p { margin: 0; }
img, video { display: block; max-width: 100%; }
button, input, select, textarea { font: inherit; color: inherit; }
a { color: inherit; }
.rc-site { position: relative; min-height: 100vh; }
.rc-site-page {
  display: none;
  position: relative;
  margin: 0 auto;
  width: 100%;
  overflow: hidden;
}
.rc-site-page.rc-active { display: block; }
.rc-site-body.rc-ready .rc-site-page.rc-active { animation: rc-page-in .28s cubic-bezier(.2,.8,.2,1); }
@keyframes rc-page-in { from { opacity: 0; transform: translateY(5px); } }

.rc-el {
  position: absolute;
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  font-family: "Segoe UI", Inter, system-ui, -apple-system, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  color: #1a1d27;
  border: 0 solid transparent;
  outline: 0;
}
.rc-el *, .rc-el *::before, .rc-el *::after { box-sizing: border-box; }
.rc-el h1, .rc-el h2, .rc-el h3, .rc-el h4, .rc-el h5, .rc-el h6,
.rc-el p { margin: 0; font: inherit; color: inherit; }
.rc-h { width: 100%; font: inherit; color: inherit; }
.rc-p { width: 100%; font: inherit; color: inherit; }
.rc-t-text, .rc-t-heading, .rc-t-paragraph { white-space: pre-wrap; }
.rc-text-inner { display: flex; align-items: center; }
.rc-el a { color: inherit; }
.rc-el button { cursor: pointer; }
.rc-el img, .rc-el video { max-width: 100%; }
.rc-el ul { margin: 0; padding: 0; list-style: none; }
.rc-el svg { display: block; }

.rc-btn-inner {
  width: 100%; height: 100%;
  display: flex; align-items: center; justify-content: center;
  padding: 0; border: 0; background: transparent; color: inherit;
  font: inherit; font-weight: inherit; text-align: inherit; cursor: pointer;
  border-radius: inherit;
}
.rc-link-inner { display: inline-flex; align-items: center; width: 100%; height: 100%; }
.rc-inner { width: 100%; height: 100%; }
.rc-image-ph {
  display: grid; place-items: center; width: 100%; height: 100%; gap: 6px;
  background: repeating-linear-gradient(45deg, rgba(127,127,127,.10), rgba(127,127,127,.10) 10px, rgba(127,127,127,.04) 10px, rgba(127,127,127,.04) 20px);
  color: rgba(90,100,120,.7); font-size: 11px; overflow: hidden;
}
.rc-image-ph svg { width: 22px; height: 22px; }
.rc-video-ph { width: 100%; height: 100%; display: grid; place-items: center; background: #0f1219; color: #8b94a8; gap: 6px; border-radius: inherit; }
.rc-video-ph svg { width: 26px; height: 26px; }
.rc-divider-el { width: 100%; height: 1px; background: currentColor; opacity: .25; position: absolute; top: 50%; }
.rc-icon-el { display: grid; place-items: center; width: 100%; height: 100%; }
.rc-icon-el svg { width: 100%; height: 100%; max-width: 96px; max-height: 96px; }

.rc-navbar-inner { display: flex; align-items: center; gap: 26px; width: 100%; height: 100%; padding: 0 26px; }
.rc-navbar-brand { font-weight: 800; letter-spacing: -.015em; text-decoration: none; }
.rc-navbar-links { display: flex; align-items: center; gap: 20px; margin-left: auto; flex-wrap: wrap; }
.rc-navbar-links a { opacity: .78; font-size: .9em; font-weight: 500; text-decoration: none; }
.rc-navbar-links a:hover { opacity: 1; }
.rc-footer-inner { width: 100%; padding: 18px 26px; display: flex; align-items: center; gap: 18px; font-size: 12px; flex-wrap: wrap; }
.rc-footer-links { display: flex; gap: 16px; margin-left: auto; flex-wrap: wrap; }
.rc-footer-links a { opacity: .8; text-decoration: none; }
.rc-footer-links a:hover { opacity: 1; }

.rc-input-el, .rc-textarea-el, .rc-select-el {
  width: 100%; height: 100%; padding: 0; border: 0; outline: 0;
  background: transparent; color: inherit; font: inherit; border-radius: inherit;
  box-shadow: none;
}
.rc-input-el::placeholder, .rc-textarea-el::placeholder { color: currentColor; opacity: .45; }
.rc-textarea-el { resize: none; display: block; }
.rc-select-el { cursor: pointer; }
.rc-input-el:focus, .rc-textarea-el:focus, .rc-select-el:focus { outline: 2px solid rgba(108,92,255,.45); outline-offset: 1px; }
.rc-input-el[type="checkbox"], .rc-input-el[type="radio"] { width: 16px; height: 16px; accent-color: #6c5cff; }
.rc-check-line { display: flex; align-items: center; gap: 8px; width: 100%; height: 100%; cursor: pointer; }
.rc-check-line input { width: 16px; height: 16px; accent-color: #6c5cff; flex: none; }
.rc-slider { width: 100%; accent-color: #6c5cff; }
.rc-field-invalid { outline: 2px solid #ff4d6d !important; outline-offset: 1px; border-radius: inherit; }

.rc-modal-overlay {
  position: fixed; inset: 0; z-index: 9000; display: none;
  align-items: center; justify-content: center; padding: 20px;
  background: rgba(6, 8, 14, .62); opacity: 0; transition: opacity .18s ease;
  -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
}
.rc-modal-overlay.is-open { display: flex; opacity: 1; }
.rc-modal-window {
  position: relative; width: min(520px, calc(100vw - 32px)); max-height: 85vh; overflow: auto;
  background: #141822; color: #e9ecf4; border: 1px solid rgba(255,255,255,.1);
  border-radius: 14px; box-shadow: 0 30px 100px rgba(0,0,0,.6); padding: 24px;
  animation: rc-modal-in .22s cubic-bezier(.2,.8,.2,1);
}
@keyframes rc-modal-in { from { opacity: 0; transform: translateY(10px) scale(.98); } }
.rc-modal-window h3 { margin: 0 0 9px; font-size: 20px; font-weight: 700; }
.rc-modal-close {
  position: absolute; right: 12px; top: 9px; width: 30px; height: 30px;
  border: 0; background: transparent; color: #9aa3b8; font-size: 24px; line-height: 1; cursor: pointer;
  border-radius: 6px;
}
.rc-modal-close:hover { background: rgba(255,255,255,.08); color: #fff; }
.rc-modal-body { font-size: 13.5px; line-height: 1.6; color: #b7bfd0; white-space: pre-wrap; }
.rc-modal-foot { margin-top: 20px; display: flex; justify-content: flex-end; }
.rc-modal-action {
  border: 0; padding: 9px 18px; border-radius: 8px; cursor: pointer;
  background: linear-gradient(180deg, #8677ff, #6d5bfa); color: #fff; font-weight: 600; font-size: 13px;
}
body.rc-modal-open { overflow: hidden; }

.rc-toast-host {
  position: fixed; right: 18px; bottom: 18px; z-index: 9500;
  display: flex; flex-direction: column; gap: 8px; align-items: flex-end;
  pointer-events: none; max-width: min(360px, calc(100vw - 36px));
}
.rc-toast {
  display: flex; align-items: flex-start; gap: 9px;
  padding: 11px 14px; border-radius: 9px; font-size: 12.5px; line-height: 1.45;
  background: #151a24; color: #e9ecf4; border: 1px solid #2c3444;
  box-shadow: 0 12px 36px rgba(0,0,0,.45); animation: rc-toast-in .22s ease;
  pointer-events: auto;
}
.rc-toast.rc-toast-out { animation: rc-toast-out .2s ease forwards; }
@keyframes rc-toast-in { from { opacity: 0; transform: translateY(8px); } }
@keyframes rc-toast-out { to { opacity: 0; transform: translateY(5px); } }
.rc-toast-icon {
  width: 18px; height: 18px; border-radius: 50%; background: #4f8cff; color: #fff;
  display: grid; place-items: center; font-size: 11px; font-weight: 800; flex: none; margin-top: 1px;
}
.rc-toast-success .rc-toast-icon { background: #17b884; }
.rc-toast-error .rc-toast-icon { background: #e5485f; }
.rc-toast-warning .rc-toast-icon { background: #e8a51b; }
.rc-toast-text { white-space: pre-wrap; }

.rc-tabs-inner { height: 100%; display: flex; flex-direction: column; min-height: 0; }
.rc-tabs-nav { display: flex; gap: 4px; border-bottom: 1px solid rgba(127,127,127,.22); margin-bottom: 10px; flex-wrap: wrap; }
.rc-tabs-nav button { padding: 6px 10px; font-size: 12px; border: 0; background: transparent; border-radius: 6px 6px 0 0; color: inherit; opacity: .6; cursor: pointer; }
.rc-tabs-nav button.active { opacity: 1; background: rgba(127,127,127,.12); font-weight: 700; }
.rc-tab-panel { font-size: inherit; line-height: 1.55; }
.rc-accordion { width: 100%; }
.rc-accordion details { border-bottom: 1px solid rgba(127,127,127,.2); }
.rc-accordion summary { padding: 9px 4px; cursor: pointer; font-weight: 600; font-size: .95em; }
.rc-accordion .rc-acc-body { padding: 4px 4px 12px; font-size: .92em; opacity: .82; line-height: 1.55; white-space: pre-wrap; }
.rc-gallery { display: grid; width: 100%; height: 100%; }
.rc-gallery img { width: 100%; height: 100%; object-fit: cover; border-radius: 7px; background: rgba(127,127,127,.14); }
.rc-carousel { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: inherit; }
.rc-carousel-track { display: flex; width: 100%; height: 100%; transition: transform .45s cubic-bezier(.2,.8,.2,1); }
.rc-carousel-slide { min-width: 100%; height: 100%; display: grid; place-items: center; overflow: hidden; }
.rc-carousel-slide img { width: 100%; height: 100%; object-fit: cover; }
.rc-carousel-btn {
  position: absolute; top: 50%; transform: translateY(-50%); width: 30px; height: 30px;
  border: 0; border-radius: 50%; background: rgba(10,12,18,.55); color: #fff; z-index: 2;
  display: grid; place-items: center; font-size: 18px; cursor: pointer;
  -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
}
.rc-carousel-btn.prev { left: 8px; } .rc-carousel-btn.next { right: 8px; }
.rc-carousel-dots { position: absolute; bottom: 9px; left: 0; right: 0; display: flex; justify-content: center; gap: 5px; z-index: 2; }
.rc-carousel-dot { width: 5px; height: 5px; border-radius: 50%; background: rgba(255,255,255,.5); cursor: pointer; }
.rc-carousel-dot.active { background: #fff; transform: scale(1.3); }
.rc-progress-bar { width: 100%; height: 8px; border-radius: 10px; background: rgba(127,127,127,.22); overflow: hidden; }
.rc-progress-fill { height: 100%; border-radius: 10px; background: currentColor; transition: width .3s ease; }
.rc-table { width: 100%; border-collapse: collapse; font-size: .95em; }
.rc-table th, .rc-table td { text-align: left; padding: 7px 9px; border-bottom: 1px solid rgba(127,127,127,.2); }
.rc-table th { font-weight: 700; background: rgba(127,127,127,.09); }
.rc-tooltip { position: relative; display: inline-flex; align-items: center; gap: 5px; width: 100%; height: 100%; }
.rc-tooltip svg { width: 15px; height: 15px; flex: none; }
.rc-tooltip .rc-tip-body {
  position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%);
  background: #11141c; color: #fff; font-size: 11px; line-height: 1.35; padding: 5px 8px;
  border-radius: 5px; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity .16s;
  box-shadow: 0 6px 20px rgba(0,0,0,.35); z-index: 10;
}
.rc-tooltip:hover .rc-tip-body { opacity: 1; }
.rc-spinner {
  width: 22px; height: 22px; border-radius: 50%;
  border: 2.5px solid rgba(127,127,127,.25); border-top-color: currentColor;
  animation: rc-spin .8s linear infinite;
}
@keyframes rc-spin { to { transform: rotate(360deg); } }
.rc-alert-el { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; border-radius: 8px; font-size: .95em; line-height: 1.45; }
.rc-badge-el { display: inline-flex; align-items: center; }
.rc-drawing { position: absolute; }
.rc-drawing svg { overflow: visible; display: block; width: 100%; height: 100%; }

@media (max-width: 640px) {
  .rc-navbar-inner { gap: 12px; padding: 0 16px; }
  .rc-navbar-links { gap: 12px; }
  .rc-footer-inner { padding: 16px; gap: 10px; }
  .rc-modal-window { padding: 20px; }
  .rc-toast-host { right: 12px; bottom: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
`;
