/**
 * The admin page's stylesheet: the ReelBoost brand (purple #7B2CBF → #C77DFF, orange #FF6D00 → #FF9E2C,
 * blue #4A90E2, paper #F9F9FB, ink #2D2D2D, line #E5E5E5), soft corners. Every rule is under .rb-, so
 * nothing reaches the rest of the admin.
 */
export const ADMIN_CSS = `
.rb-page{--rb-purple:#7b2cbf;--rb-purple-2:#c77dff;--rb-orange:#ff6d00;--rb-orange-2:#ff9e2c;--rb-blue:#4a90e2;--rb-paper:#f9f9fb;--rb-ink:#2d2d2d;--rb-muted:#6e6e78;--rb-line:#e5e5e5;--rb-ok:#1f8a5b;--rb-bad:#c62828;max-width:1180px;margin:0 auto;padding:20px 20px 64px;color:var(--rb-ink);font-size:14px;line-height:1.45}
.rb-page *{box-sizing:border-box}
.rb-page :where(button,input,textarea,a){font:inherit;color:inherit}
.rb-page :focus-visible{outline:2px solid var(--rb-purple);outline-offset:2px}
.rb-head{display:flex;align-items:center;gap:12px;margin-bottom:6px}
.rb-logo{width:34px;height:34px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(135deg,var(--rb-purple),var(--rb-purple-2));color:#fff;box-shadow:0 4px 14px rgba(123,44,191,.3)}
.rb-title{margin:0;font-size:22px;font-weight:700;letter-spacing:-.01em}
.rb-intro{margin:0 0 18px;max-width:760px;color:var(--rb-muted)}
.rb-tabs{display:inline-flex;gap:4px;padding:4px;margin-bottom:18px;border-radius:14px;background:#efeff4}
.rb-tab{border:0;background:transparent;padding:8px 18px;border-radius:12px;cursor:pointer;font-weight:600;color:var(--rb-muted)}
.rb-tab[aria-selected="true"]{background:#fff;color:var(--rb-ink);box-shadow:0 1px 4px rgba(0,0,0,.08)}
.rb-grid{display:grid;grid-template-columns:minmax(300px,400px) minmax(0,1fr);gap:20px;align-items:start}
.rb-panel{background:#fff;border:1px solid var(--rb-line);border-radius:18px;padding:18px}
.rb-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.rb-h{margin:0;font-size:16px;font-weight:700}
.rb-hint{margin:4px 0 0;color:var(--rb-muted);font-size:13px}
.rb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 16px;border:1px solid var(--rb-line);border-radius:12px;background:#fff;cursor:pointer;font-weight:600;white-space:nowrap;text-decoration:none}
.rb-btn:hover:not(:disabled){border-color:#cfcfd6;background:var(--rb-paper)}
.rb-btn:disabled{opacity:.5;cursor:default}
.rb-primary{border:0;color:#fff;background:linear-gradient(135deg,var(--rb-purple),var(--rb-purple-2));box-shadow:0 4px 14px rgba(123,44,191,.25)}
.rb-primary:hover:not(:disabled){background:linear-gradient(135deg,#6a22a8,#b866f5)}
.rb-danger{color:var(--rb-bad)}
.rb-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.rb-item{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--rb-line);border-radius:14px;background:#fff;cursor:pointer;transition:border-color .15s,box-shadow .15s}
.rb-item:hover{border-color:#d4d4dc}
.rb-item[aria-current="true"]{border-color:var(--rb-purple);box-shadow:0 0 0 3px rgba(123,44,191,.12)}
.rb-item.rb-dragging{opacity:.4}
.rb-item.rb-drop{box-shadow:inset 0 3px 0 var(--rb-purple)}
.rb-grip{flex:none;width:18px;color:#b0b0ba;cursor:grab;display:grid;place-items:center}
.rb-thumb{flex:none;width:48px;height:48px;border-radius:50%;padding:2px;background:linear-gradient(135deg,var(--rb-purple),var(--rb-orange))}
.rb-thumb img,.rb-thumb span{width:100%;height:100%;border-radius:50%;border:2px solid #fff;object-fit:cover;display:grid;place-items:center;background:#f1f1f5;color:#a0a0aa}
.rb-item-main{flex:1;min-width:0}
.rb-item-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rb-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.rb-chip{display:inline-flex;align-items:center;padding:1px 8px;border-radius:999px;background:#f1f1f5;color:var(--rb-muted);font-size:12px;font-weight:600}
.rb-chip-live{background:#e6f5ee;color:var(--rb-ok)}
.rb-chip-busy{background:#fff1e5;color:#b84d00}
.rb-chip-bad{background:#fdecec;color:var(--rb-bad)}
.rb-chip-yt{background:#fdecec;color:#b3261e}
.rb-chip-own{background:#f3eafb;color:var(--rb-purple)}
.rb-item-side{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px}
.rb-arrows{display:flex;gap:2px}
.rb-arrow{width:24px;height:22px;border:0;border-radius:8px;background:transparent;color:#9a9aa4;cursor:pointer;display:grid;place-items:center}
.rb-arrow:hover:not(:disabled){background:#f1f1f5;color:var(--rb-ink)}
.rb-arrow:disabled{opacity:.3;cursor:default}
.rb-del{margin-left:4px}
.rb-del:hover:not(:disabled){background:#fdecec;color:var(--rb-bad)}
.rb-switch{position:relative;width:40px;height:24px;flex:none;border:0;border-radius:999px;background:#d6d6de;cursor:pointer;transition:background .15s}
.rb-switch::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s}
.rb-switch[aria-checked="true"]{background:linear-gradient(135deg,var(--rb-purple),var(--rb-purple-2))}
.rb-switch[aria-checked="true"]::after{transform:translateX(16px)}
.rb-switch:disabled{opacity:.45;cursor:not-allowed}
.rb-empty{padding:28px 12px;text-align:center;color:var(--rb-muted)}
.rb-form{display:flex;flex-direction:column;gap:18px}
.rb-field{display:flex;flex-direction:column;gap:6px}
.rb-label{font-weight:600}
.rb-input,.rb-textarea{width:100%;min-height:38px;padding:8px 12px;border:1px solid var(--rb-line);border-radius:12px;background:#fff;transition:border-color .15s,box-shadow .15s}
.rb-textarea{min-height:84px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}
.rb-input:focus,.rb-textarea:focus{outline:none;border-color:var(--rb-purple);box-shadow:0 0 0 3px rgba(123,44,191,.15)}
.rb-input[aria-invalid="true"],.rb-textarea[aria-invalid="true"]{border-color:var(--rb-bad)}
.rb-problem{margin:0;color:var(--rb-bad);font-size:13px}
.rb-seg{display:inline-flex;gap:4px;padding:4px;border-radius:14px;background:#f1f1f5;flex-wrap:wrap;align-self:flex-start}
.rb-seg button{border:0;background:transparent;padding:6px 14px;border-radius:12px;cursor:pointer;font-weight:600;color:var(--rb-muted)}
.rb-seg button[aria-pressed="true"]{background:#fff;color:var(--rb-ink);box-shadow:0 1px 4px rgba(0,0,0,.08)}
.rb-checks{display:flex;flex-wrap:wrap;gap:8px}
.rb-check{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border:1px solid var(--rb-line);border-radius:12px;cursor:pointer;font-weight:600}
.rb-check input{accent-color:var(--rb-purple)}
.rb-texts{border:1px solid var(--rb-line);border-radius:16px;padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:12px;background:var(--rb-paper)}
.rb-texts .rb-h{grid-column:1/-1;font-size:14px}
.rb-texts .rb-wide{grid-column:1/-1}
.rb-note{margin:0;padding:10px 12px;border-radius:12px;background:#f3eafb;color:#5a1f8c;font-size:13px}
.rb-note-warn{background:#fff1e5;color:#8a3a00}
.rb-note-bad{background:#fdecec;color:var(--rb-bad)}
.rb-note-ok{background:#e6f5ee;color:var(--rb-ok)}
.rb-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-top:1px solid var(--rb-line);padding-top:16px}
.rb-actions-end{margin-left:auto;display:flex;gap:8px}
.rb-status{color:var(--rb-muted);font-size:13px}
.rb-drop-zone{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;padding:22px;border:2px dashed #d8c4ee;border-radius:16px;background:#fbf8fe;text-align:center}
.rb-drop-zone.rb-over{border-color:var(--rb-purple);background:#f3eafb}
.rb-drop-zone input{position:absolute;width:1px;height:1px;opacity:0}
.rb-bar{width:100%;height:8px;border-radius:999px;background:#f1f1f5;overflow:hidden}
.rb-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--rb-orange),var(--rb-orange-2));transition:width .3s}
.rb-video{display:flex;align-items:center;gap:12px}
.rb-video img,.rb-video video{width:56px;height:56px;border-radius:14px;object-fit:cover;background:#f1f1f5}
.rb-settings{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,440px);gap:20px;align-items:start}
.rb-range{display:flex;align-items:center;gap:12px}
.rb-range input{flex:1;accent-color:var(--rb-purple)}
.rb-range output{min-width:48px;text-align:right;font-variant-numeric:tabular-nums;color:var(--rb-muted)}
.rb-swatches{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rb-swatch{width:30px;height:30px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px var(--rb-line);cursor:pointer;padding:0}
.rb-swatch[aria-pressed="true"]{box-shadow:0 0 0 2px var(--rb-ink)}
.rb-hex{width:110px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.rb-corners{display:flex;gap:10px}
.rb-corner{position:relative;width:132px;height:88px;border:1px solid var(--rb-line);border-radius:14px;background:var(--rb-paper);cursor:pointer;padding:0}
.rb-corner[aria-pressed="true"]{border-color:var(--rb-purple);box-shadow:0 0 0 3px rgba(123,44,191,.15)}
.rb-corner i{position:absolute;bottom:10px;width:18px;height:18px;border-radius:50%;background:var(--rb-purple)}
.rb-corner span{position:absolute;top:8px;left:0;right:0;font-size:12px;font-weight:600;color:var(--rb-muted)}
.rb-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-weight:600;font-size:13px}
.rb-pill::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor}
.rb-pill-on{background:#e6f5ee;color:var(--rb-ok)}
.rb-pill-off{background:#f1f1f5;color:var(--rb-muted)}
.rb-stage{position:relative;height:560px;border-radius:18px;overflow:hidden;background:linear-gradient(#fff,#f3f1ec);border:1px solid var(--rb-line)}
.rb-stage-lines{position:absolute;inset:24px 24px auto;display:flex;flex-direction:column;gap:10px}
.rb-stage-lines i{display:block;height:10px;border-radius:6px;background:#e9e6df}
.rb-stage-lines i:first-child{height:22px;width:60%}
.rb-mock{position:absolute;bottom:var(--gy);display:flex;align-items:flex-end}
.rb-mock-right{right:var(--gx)}
.rb-mock-left{left:var(--gx)}
.rb-mock-bubble{width:84px;height:84px;border-radius:50%;padding:3px;background:var(--accent);box-shadow:0 6px 22px rgba(0,0,0,.22)}
.rb-mock-bubble span{display:block;width:100%;height:100%;border-radius:50%;border:2px solid #fff;background:linear-gradient(160deg,#6b5b48,#c9b89c)}
.rb-mock-card{width:240px;height:426px;border-radius:var(--radius);overflow:hidden;position:relative;background:linear-gradient(160deg,#5a4a3a,#b8a588);box-shadow:0 18px 50px rgba(0,0,0,.3);color:#fff}
.rb-mock-foot{position:absolute;left:0;right:0;bottom:0;padding:48px 14px 14px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.7));display:flex;flex-direction:column;gap:8px;font-weight:600}
.rb-mock-cta{padding:9px;border-radius:999px;background:var(--accent);color:var(--on-accent);text-align:center}
.rb-toast{position:fixed;right:24px;bottom:24px;z-index:50;max-width:380px;padding:12px 16px;border-radius:14px;background:var(--rb-ink);color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.rb-toast-bad{background:var(--rb-bad)}
@media (max-width:900px){.rb-grid,.rb-settings{grid-template-columns:1fr}.rb-texts{grid-template-columns:1fr}}
`;
