/* Shared layout engine for the starter templates.
   Every template is composed once for desktop, with tablet rules derived and
   mobile rules written explicitly so layouts stack instead of shrinking. */
import { createElement } from '../elements/catalog.js';
import { createPage, nextZ, createProject } from '../core/model.js';
import { colorAlpha } from '../core/util.js';

export const SANS = "'Segoe UI', Inter, system-ui, -apple-system, sans-serif";
export const SERIF = "Georgia, 'Times New Roman', serif";
export const MONO = "ui-monospace, 'Cascadia Code', Consolas, monospace";

const DW = 1200;
const MW = 390;
const TW = 850;
const TSCALE = TW / DW;

export class PageMaker {
  constructor(page, cfg) {
    this.page = page;
    this.cfg = cfg;
    this.p = cfg.palette;
    this.y = 0;
    this.my = 0;
    this.count = 0;
  }

  add(type, x, y, w, h, props = {}, style = {}, opts = {}) {
    const el = createElement(type, { x, y, w, h, props, style });
    this.count++;
    el.z = nextZ(this.page);
    if (opts.name) el.name = opts.name;
    if (opts.m) {
      const m = Array.isArray(opts.m)
        ? { x: opts.m[0], y: opts.m[1], w: opts.m[2], h: opts.m[3] }
        : { ...opts.m };
      el.responsive.mobile = m;
      if (opts.mStyle) el.responsive.mobile.style = { ...opts.mStyle };
    }
    if (opts.mHidden) el.responsive.mobile = { ...(el.responsive.mobile || {}), hidden: true };
    this.page.elements.push(el);
    return el;
  }

  band(h, mh, style = {}, name = 'Section background') {
    const top = this.y;
    const mtop = this.my;
    this.add('rectangle', 0, top, DW, h, {}, { borderRadius: 0, ...style }, {
      name: `${name} ${this.count + 1}`,
      m: { x: 0, y: mtop, w: MW, h: mh },
    });
    this.y += h;
    this.my += mh;
    return { y: top, my: mtop, h, mh };
  }

  heading(text, x, y, w, h, style = {}, m = null, opts = {}) {
    return this.add('heading', x, y, w, h, { text, level: opts.level || 'h2' }, {
      fontFamily: this.p.headingFont || SANS,
      fontWeight: 800,
      lineHeight: 1.12,
      color: this.p.ink,
      ...style,
    }, { name: opts.name, m, mStyle: opts.mStyle });
  }

  para(text, x, y, w, h, style = {}, m = null, opts = {}) {
    return this.add('paragraph', x, y, w, h, { text }, {
      fontFamily: this.p.bodyFont || SANS,
      color: this.p.muted,
      fontSize: 16,
      lineHeight: 1.65,
      ...style,
    }, { name: opts.name, m, mStyle: opts.mStyle });
  }

  text(text, x, y, w, h, style = {}, m = null, opts = {}) {
    return this.add('text', x, y, w, h, { text }, {
      fontFamily: this.p.bodyFont || SANS,
      color: this.p.muted,
      fontSize: 14,
      ...style,
    }, { name: opts.name, m, mStyle: opts.mStyle });
  }

  button(label, x, y, w, h, style = {}, m = null, props = {}, opts = {}) {
    return this.add('button', x, y, w, h, { text: label, action: 'none', ...props }, {
      background: this.p.accent,
      color: this.p.accentInk || '#ffffff',
      borderRadius: 12,
      fontWeight: 700,
      fontSize: 15,
      textAlign: 'center',
      cursor: 'pointer',
      ...style,
    }, { name: opts.name || label, m, mStyle: opts.mStyle });
  }

  icon(name, x, y, size, color, style = {}, m = null, opts = {}) {
    return this.add('icon', x, y, size, size, { icon: name, color }, {
      color,
      ...style,
    }, { name: opts.name || `${name} icon`, m });
  }
}

/* ---------------- Reusable sections ---------------- */

function addNav(b, cfg) {
  const p = cfg.palette;
  b.add('navbar', 0, 0, DW, 76, { brand: cfg.brand, links: [] }, {
    background: p.navBg || p.bg,
    color: p.navInk || p.ink,
    fontSize: 15,
    boxShadow: `0 1px 0 ${p.border}`,
  }, { name: 'Navigation', m: { x: 0, y: 0, w: MW, h: 70 }, mStyle: { fontSize: 12.5 } });
  b.y = 76;
  b.my = 70;
}

function heroSection(b, cfg) {
  const p = cfg.palette;
  const centered = cfg.heroVariant === 'centered';
  const dh = centered ? 600 : 660;
  const mh = centered ? 650 : 780;
  const band = b.band(dh, mh, {
    background: p.heroBg,
    backgroundImage: p.heroGradient || '',
  }, 'Hero');
  const y = band.y;
  const m = band.my;
  const eyebrowStyle = {
    color: p.heroAccent || p.accent2,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
  };
  const headingStyle = {
    color: p.heroInk,
    fontSize: centered ? 62 : 58,
    fontWeight: 800,
    letterSpacing: -1.4,
    lineHeight: 1.05,
  };
  const paraStyle = { color: p.heroMuted, fontSize: 18, lineHeight: 1.7 };

  if (centered) {
    b.text(cfg.eyebrow, 420, y + 88, 360, 24, { ...eyebrowStyle, textAlign: 'center' }, { x: 24, y: m + 46, w: 342, h: 22 }, { mStyle: { fontSize: 11, letterSpacing: 1.8 } });
    b.heading(cfg.heroTitle, 170, y + 128, 860, 210, { ...headingStyle, textAlign: 'center' }, { x: 24, y: m + 86, w: 342, h: 190 }, { level: 'h1', mStyle: { fontSize: 39, letterSpacing: -0.8 } });
    b.para(cfg.heroText, 290, y + 352, 620, 90, { ...paraStyle, textAlign: 'center' }, { x: 24, y: m + 292, w: 342, h: 110 }, { mStyle: { fontSize: 16 } });
    b.button(cfg.primaryCta, 420, y + 472, 180, 54, {}, [24, m + 430, 170, 50], { pageKey: 'contact' }, { mStyle: { fontSize: 14 } });
    b.button(cfg.secondaryCta, 616, y + 472, 168, 54, {
      background: 'rgba(255,255,255,0.06)',
      color: p.heroInk,
      borderWidth: 1,
      borderColor: p.heroLine || 'rgba(255,255,255,0.22)',
    }, [204, m + 430, 162, 50], { pageKey: 'about' }, { mStyle: { fontSize: 14 } });
  } else {
    b.text(cfg.eyebrow, 88, y + 96, 340, 24, eyebrowStyle, { x: 24, y: m + 50, w: 300, h: 22 }, { mStyle: { fontSize: 11, letterSpacing: 1.8 } });
    b.heading(cfg.heroTitle, 88, y + 138, 610, 206, headingStyle, { x: 24, y: m + 86, w: 342, h: 170 }, { level: 'h1', mStyle: { fontSize: 40, letterSpacing: -0.8 } });
    b.para(cfg.heroText, 88, y + 362, 530, 92, paraStyle, { x: 24, y: m + 276, w: 342, h: 100 }, { mStyle: { fontSize: 16 } });
    b.button(cfg.primaryCta, 88, y + 478, 190, 54, {}, [24, m + 402, 170, 50], { pageKey: 'contact' }, { mStyle: { fontSize: 14 } });
    b.button(cfg.secondaryCta, 294, y + 478, 186, 54, {
      background: 'rgba(255,255,255,0.06)',
      color: p.heroInk,
      borderWidth: 1,
      borderColor: p.heroLine || 'rgba(255,255,255,0.22)',
    }, [204, m + 402, 162, 50], { pageKey: 'about' }, { mStyle: { fontSize: 14 } });

    const artX = 770;
    const artY = y + 108;
    b.add('rectangle', artX, artY, 350, 410, {}, {
      backgroundImage: p.artGradient || `linear-gradient(140deg, ${colorAlpha(p.accent, 0.92)}, ${colorAlpha(p.accent2, 0.72)})`,
      borderRadius: 26,
      boxShadow: '0 30px 80px rgba(0,0,0,0.28)',
    }, { name: 'Hero artwork', m: { x: 24, y: m + 486, w: 342, h: 200 } });
    b.add('circle', artX + 38, artY + 38, 92, 92, {}, {
      background: 'rgba(255,255,255,0.14)',
      borderRadius: 999,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    }, { name: 'Artwork circle', m: { x: 44, y: m + 508, w: 62, h: 62 } });
    b.icon('star', artX + 65, artY + 65, 38, '#ffffff', {}, { x: 62, y: m + 524, w: 26, h: 26 });
    b.heading(cfg.artTitle || 'Loved by thousands', artX + 36, artY + 168, 278, 70, {
      color: '#ffffff',
      fontSize: 23,
      lineHeight: 1.25,
      fontWeight: 800,
    }, { x: 42, y: m + 590, w: 240, h: 54 }, { level: 'h3', mStyle: { fontSize: 16 } });
    b.para(cfg.artText || 'Beautiful results, without writing a line of code.', artX + 36, artY + 248, 272, 76, {
      color: 'rgba(255,255,255,0.78)',
      fontSize: 14,
      lineHeight: 1.6,
    }, { x: 42, y: m + 644, w: 240, h: 40 }, { mStyle: { fontSize: 11 } });
    b.add('badge', artX + 36, artY + 336, 122, 32, { text: cfg.heroBadge || '5-star rated' }, {
      background: 'rgba(255,255,255,0.16)',
      color: '#ffffff',
      borderRadius: 999,
      fontSize: 11,
      fontWeight: 700,
    }, { name: 'Hero badge', m: { x: 42, y: m + 688, w: 108, h: 26 }, mStyle: { fontSize: 9.5 } });
  }
}

function statsSection(b, cfg) {
  const p = cfg.palette;
  const stats = cfg.stats || [];
  const band = b.band(140, 126, { background: p.statsBg || p.surfaceAlt }, 'Stats');
  stats.slice(0, 3).forEach((stat, i) => {
    const x = 80 + i * 380;
    const mx = 24 + i * 122;
    b.heading(String(stat.value), x, band.y + 26, 300, 52, {
      color: p.accent,
      fontSize: 34,
      fontWeight: 800,
      letterSpacing: -0.8,
    }, { x: mx, y: band.my + 26, w: 102, h: 38 }, { level: 'h3', mStyle: { fontSize: 25 }, name: `Stat ${i + 1}` });
    b.text(stat.label, x, band.y + 78, 300, 24, {
      color: p.muted,
      fontSize: 13,
      fontWeight: 600,
      letterSpacing: 0.3,
    }, { x: mx, y: band.my + 68, w: 102, h: 34 }, { mStyle: { fontSize: 10, lineHeight: 1.35 }, name: `Stat label ${i + 1}` });
  });
}

function featureCards(b, cfg, opts = {}) {
  const p = cfg.palette;
  const items = opts.items || cfg.features || [];
  const title = opts.title || cfg.featuresTitle;
  const subtitle = opts.subtitle || cfg.featuresText;
  const band = b.band(opts.h || 620, opts.mh || 800, { background: opts.background || p.bg }, opts.name || 'Features');
  b.heading(title, 220, band.y + 74, 760, 62, {
    textAlign: 'center',
    fontSize: 40,
    letterSpacing: -0.8,
    color: p.ink,
  }, { x: 24, y: band.my + 42, w: 342, h: 74 }, { mStyle: { fontSize: 29 } });
  if (subtitle) {
    b.para(subtitle, 300, band.y + 148, 600, 54, {
      textAlign: 'center',
      fontSize: 16,
      color: p.muted,
    }, { x: 24, y: band.my + 124, w: 342, h: 72 }, { mStyle: { fontSize: 13.5, lineHeight: 1.55 } });
  }
  items.slice(0, 3).forEach((item, i) => {
    const x = 60 + i * 370;
    const cardY = band.y + 232;
    const my = band.my + 212 + i * 186;
    b.add('rectangle', x, cardY, 340, 300, {}, {
      background: p.surface || p.cardBg,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: p.border,
      boxShadow: p.cardShadow || '0 12px 30px rgba(16,24,40,0.06)',
    }, { name: `Feature card ${i + 1}`, m: { x: 24, y: my, w: 342, h: 168 } });
    b.add('circle', x + 26, cardY + 28, 50, 50, {}, {
      background: colorAlpha(p.accent, 0.12),
      borderRadius: 999,
    }, { name: `Feature icon background ${i + 1}`, m: { x: 44, y: my + 22, w: 40, h: 40 } });
    b.icon(item.icon || 'star', x + 40, cardY + 42, 22, p.accent, {}, { x: 54, y: my + 33, w: 20, h: 20 });
    b.heading(item.title, x + 26, cardY + 98, 288, 56, {
      color: p.ink,
      fontSize: 21,
      lineHeight: 1.25,
      fontWeight: 800,
    }, { x: 94, y: my + 22, w: 248, h: 34 }, { level: 'h3', mStyle: { fontSize: 16.5 } });
    b.para(item.text, x + 26, cardY + 162, 288, 110, {
      color: p.muted,
      fontSize: 14,
      lineHeight: 1.65,
    }, { x: 94, y: my + 62, w: 248, h: 94 }, { mStyle: { fontSize: 12.5, lineHeight: 1.55 } });
  });
}

function aboutSection(b, cfg) {
  const p = cfg.palette;
  const info = cfg.about || {};
  const band = b.band(640, 760, { background: p.surfaceAlt || p.sectionBg || p.bg }, 'About');
  b.add('rectangle', 60, band.y + 86, 520, 460, {}, {
    backgroundImage: p.aboutGradient || `linear-gradient(145deg, ${colorAlpha(p.accent2, 0.85)}, ${colorAlpha(p.accent, 0.55)})`,
    borderRadius: 24,
    boxShadow: '0 24px 60px rgba(16,24,40,0.14)',
  }, { name: 'About artwork', m: { x: 24, y: band.my + 44, w: 342, h: 210 } });
  b.add('circle', 120, band.y + 320, 116, 116, {}, {
    background: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  }, { name: 'About artwork circle', m: { x: 308, y: band.my + 196, w: 42, h: 42 } });
  b.add('badge', 84, band.y + 120, 132, 32, { text: cfg.aboutBadge || 'Our story' }, {
    background: 'rgba(255,255,255,0.18)',
    color: '#ffffff',
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 700,
  }, { name: 'About badge', m: { x: 40, y: band.my + 62, w: 104, h: 26 }, mStyle: { fontSize: 9.5 } });
  b.heading(info.title, 660, band.y + 96, 470, 118, {
    color: p.ink,
    fontSize: 38,
    lineHeight: 1.16,
    letterSpacing: -0.6,
  }, { x: 24, y: band.my + 280, w: 342, h: 76 }, { mStyle: { fontSize: 28 } });
  b.para(info.text, 660, band.y + 226, 460, 112, {
    color: p.muted,
    fontSize: 15.5,
    lineHeight: 1.7,
  }, { x: 24, y: band.my + 372, w: 342, h: 104 }, { mStyle: { fontSize: 13.5, lineHeight: 1.6 } });
  (info.points || []).slice(0, 3).forEach((point, i) => {
    b.text(`✓   ${point}`, 660, band.y + 368 + i * 40, 470, 30, {
      color: p.ink,
      fontSize: 15,
      fontWeight: 600,
    }, { x: 24, y: band.my + 500 + i * 32, w: 342, h: 26 }, { mStyle: { fontSize: 12.5 } });
  });
}

function showcaseSection(b, cfg) {
  const p = cfg.palette;
  if (cfg.showcase === false) return;
  const band = b.band(470, 620, { background: p.bg }, 'Showcase');
  b.heading(cfg.showcaseTitle || 'Recent work', 80, band.y + 64, 600, 54, {
    color: p.ink,
    fontSize: 34,
    letterSpacing: -0.6,
  }, { x: 24, y: band.my + 36, w: 342, h: 48 }, { mStyle: { fontSize: 27 } });
  b.text(cfg.showcaseText || 'A snapshot of what we have been building lately.', 80, band.y + 122, 600, 26, {
    color: p.muted,
    fontSize: 14,
  }, { x: 24, y: band.my + 86, w: 342, h: 46 }, { mStyle: { fontSize: 12.5, lineHeight: 1.5 } });
  const titles = cfg.showcase || ['Brand identity', 'Product design', 'Studio website'];
  const gradients = [
    `linear-gradient(135deg, ${colorAlpha(p.accent, 0.95)}, ${colorAlpha(p.accent2, 0.7)})`,
    `linear-gradient(135deg, ${colorAlpha(p.accent2, 0.9)}, ${colorAlpha(p.accent, 0.45)})`,
    `linear-gradient(135deg, ${p.ink}, ${colorAlpha(p.accent, 0.75)})`,
  ];
  for (let i = 0; i < 3; i++) {
    b.add('rectangle', 60 + i * 370, band.y + 184, 340, 220, {}, {
      backgroundImage: gradients[i],
      borderRadius: 18,
      boxShadow: '0 18px 40px rgba(16,24,40,0.16)',
    }, { name: `Showcase tile ${i + 1}`, m: { x: 24, y: band.my + 152 + i * 150, w: 342, h: 132 } });
    b.text(titles[i] || `Project ${i + 1}`, 76 + i * 370, band.y + 348, 300, 26, {
      color: 'rgba(255,255,255,0.88)',
      fontSize: 13,
      fontWeight: 700,
    }, { x: 42, y: band.my + 244 + i * 150, w: 300, h: 24 }, { mStyle: { fontSize: 11 } });
  }
}

function quoteSection(b, cfg) {
  const p = cfg.palette;
  const q = cfg.quote || {};
  const band = b.band(320, 360, { background: p.quoteBg || p.ink }, 'Testimonial');
  b.heading(`“${q.text || ''}”`, 150, band.y + 62, 900, 118, {
    color: p.quoteInk || '#ffffff',
    fontSize: 26,
    fontWeight: 600,
    lineHeight: 1.45,
    textAlign: 'center',
    fontStyle: 'italic',
  }, { x: 24, y: band.my + 44, w: 342, h: 150 }, { mStyle: { fontSize: 19, lineHeight: 1.45 } });
  b.text(q.author || 'Happy customer', 150, band.y + 208, 900, 26, {
    color: p.quoteMuted || 'rgba(255,255,255,0.62)',
    fontSize: 13,
    textAlign: 'center',
    fontWeight: 600,
    letterSpacing: 0.4,
  }, { x: 24, y: band.my + 214, w: 342, h: 40 }, { mStyle: { fontSize: 11.5 } });
}

function ctaSection(b, cfg) {
  const p = cfg.palette;
  const cta = cfg.cta || {};
  const band = b.band(370, 430, {
    background: p.accent,
    backgroundImage: p.ctaGradient || `linear-gradient(120deg, ${p.accent}, ${p.accent2})`,
  }, 'Call to action');
  b.heading(cta.title || 'Ready to get started?', 200, band.y + 76, 800, 96, {
    color: p.ctaInk || '#ffffff',
    fontSize: 40,
    fontWeight: 800,
    letterSpacing: -0.8,
    textAlign: 'center',
  }, { x: 24, y: band.my + 44, w: 342, h: 92 }, { mStyle: { fontSize: 29 } });
  b.para(cta.text || 'Create something you are proud of today.', 280, band.y + 182, 640, 56, {
    color: p.ctaInk || '#ffffff',
    fontSize: 16,
    textAlign: 'center',
    opacity: 0.9,
  }, { x: 24, y: band.my + 150, w: 342, h: 66 }, { mStyle: { fontSize: 13.5 } });
  b.button(cta.button || 'Get started', 500, band.y + 264, 200, 54, {
    background: p.ctaInk || '#ffffff',
    color: p.accent,
    borderRadius: 12,
  }, [24, band.my + 250, 342, 52], { pageKey: 'contact' }, { mStyle: { fontSize: 14 } });
}

function addFooter(b, cfg) {
  const p = cfg.palette;
  b.add('footer', 0, b.y, DW, 230, { text: cfg.footerText, links: [] }, {
    background: p.footerBg || p.ink,
    color: p.footerInk || 'rgba(255,255,255,0.62)',
    fontSize: 13,
  }, { name: 'Footer', m: { x: 0, y: b.my, w: MW, h: 300 }, mStyle: { fontSize: 11.5 } });
  b.y += 230;
  b.my += 300;
}

function composeHome(page, cfg) {
  const b = new PageMaker(page, cfg);
  addNav(b, cfg);
  heroSection(b, cfg);
  statsSection(b, cfg);
  featureCards(b, cfg);
  aboutSection(b, cfg);
  showcaseSection(b, cfg);
  quoteSection(b, cfg);
  ctaSection(b, cfg);
  addFooter(b, cfg);
  page.height = Math.max(900, b.y + 40);
}

function composeAbout(page, cfg) {
  const p = cfg.palette;
  const info = cfg.aboutPage || {};
  const b = new PageMaker(page, cfg);
  addNav(b, cfg);
  let band = b.band(360, 400, { background: p.heroBg, backgroundImage: p.heroGradient || '' }, 'About hero');
  b.text(cfg.brand, 88, band.y + 92, 300, 24, {
    color: p.heroAccent || p.accent2,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
  }, { x: 24, y: band.my + 44, w: 300, h: 22 }, { mStyle: { fontSize: 11 } });
  b.heading(info.title || 'About us', 88, band.y + 126, 720, 110, {
    color: p.heroInk,
    fontSize: 52,
    fontWeight: 800,
    letterSpacing: -1,
  }, { x: 24, y: band.my + 74, w: 342, h: 96 }, { level: 'h1', mStyle: { fontSize: 36 } });
  b.para(info.text || '', 88, band.y + 248, 620, 68, {
    color: p.heroMuted,
    fontSize: 17,
    lineHeight: 1.7,
  }, { x: 24, y: band.my + 184, w: 342, h: 96 }, { mStyle: { fontSize: 14 } });

  band = b.band(560, 700, { background: p.bg }, 'Story');
  b.add('rectangle', 640, band.y + 70, 500, 420, {}, {
    backgroundImage: p.aboutGradient || `linear-gradient(145deg, ${colorAlpha(p.accent2, 0.85)}, ${colorAlpha(p.accent, 0.55)})`,
    borderRadius: 24,
  }, { name: 'Story artwork', m: { x: 24, y: band.my + 390, w: 342, h: 200 } });
  b.heading(info.heading || 'Built with care', 80, band.y + 84, 500, 96, {
    color: p.ink,
    fontSize: 38,
    letterSpacing: -0.6,
  }, { x: 24, y: band.my + 42, w: 342, h: 72 }, { mStyle: { fontSize: 28 } });
  b.para(info.body || '', 80, band.y + 198, 490, 150, {
    color: p.muted,
    fontSize: 15.5,
    lineHeight: 1.75,
  }, { x: 24, y: band.my + 122, w: 342, h: 150 }, { mStyle: { fontSize: 13.5, lineHeight: 1.65 } });
  (info.points || []).slice(0, 3).forEach((point, i) => {
    b.text(`✓   ${point}`, 80, band.y + 360 + i * 34, 500, 28, {
      color: p.ink,
      fontSize: 14.5,
      fontWeight: 600,
    }, { x: 24, y: band.my + 284 + i * 30, w: 342, h: 26 }, { mStyle: { fontSize: 12 } });
  });

  featureCards(b, cfg, {
    title: cfg.valuesTitle || 'What we stand for',
    subtitle: cfg.valuesText || 'The principles behind every project we take on.',
    items: cfg.values || cfg.features,
    background: p.surfaceAlt || p.bg,
    name: 'Values',
    h: 600,
    mh: 790,
  });
  ctaSection(b, cfg);
  addFooter(b, cfg);
  page.height = Math.max(900, b.y + 40);
}

function composeContact(page, cfg) {
  const p = cfg.palette;
  const c = cfg.contact || {};
  const b = new PageMaker(page, cfg);
  addNav(b, cfg);
  let band = b.band(340, 380, { background: p.heroBg, backgroundImage: p.heroGradient || '' }, 'Contact hero');
  b.text(cfg.brand, 88, band.y + 86, 300, 24, {
    color: p.heroAccent || p.accent2,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
  }, { x: 24, y: band.my + 40, w: 300, h: 22 }, { mStyle: { fontSize: 11 } });
  b.heading(c.title || 'Get in touch', 88, band.y + 118, 760, 100, {
    color: p.heroInk,
    fontSize: 52,
    fontWeight: 800,
    letterSpacing: -1,
  }, { x: 24, y: band.my + 70, w: 342, h: 72 }, { level: 'h1', mStyle: { fontSize: 36 } });
  b.para(c.text || 'We would love to hear from you.', 88, band.y + 234, 640, 60, {
    color: p.heroMuted,
    fontSize: 17,
  }, { x: 24, y: band.my + 160, w: 342, h: 76 }, { mStyle: { fontSize: 14 } });

  band = b.band(740, 1010, { background: p.bg }, 'Contact form');
  const form = b.add('form', 80, band.y + 62, 560, 590, { formName: 'contact', action: 'none' }, {
    background: p.surface || '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: p.border,
    boxShadow: '0 18px 50px rgba(16,24,40,0.08)',
  }, { name: 'Contact form', m: { x: 16, y: band.my + 40, w: 358, h: 610 } });
  const fid = form.id;
  b.heading('Send a message', 120, band.y + 106, 480, 40, {
    color: p.ink,
    fontSize: 24,
    fontWeight: 800,
  }, { x: 36, y: band.my + 78, w: 320, h: 32 }, { level: 'h3', mStyle: { fontSize: 19 } });
  b.add('input', 120, band.y + 170, 480, 50, { placeholder: 'Your name', name: 'name', inputType: 'text', formId: fid, required: true }, {
    background: p.inputBg || p.bg,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 10,
    padding: 13,
    fontSize: 14,
    color: p.ink,
  }, { name: 'Name field', m: { x: 36, y: band.my + 130, w: 318, h: 48 } });
  b.add('input', 120, band.y + 234, 480, 50, { placeholder: 'Email address', name: 'email', inputType: 'email', formId: fid, required: true }, {
    background: p.inputBg || p.bg,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 10,
    padding: 13,
    fontSize: 14,
    color: p.ink,
  }, { name: 'Email field', m: { x: 36, y: band.my + 192, w: 318, h: 48 } });
  b.add('select', 120, band.y + 298, 480, 50, { options: ['General enquiry', 'Project quote', 'Support', 'Partnership'], name: 'topic', formId: fid }, {
    background: p.inputBg || p.bg,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 10,
    fontSize: 14,
    padding: 10,
    color: p.ink,
  }, { name: 'Topic field', m: { x: 36, y: band.my + 254, w: 318, h: 48 } });
  b.add('textarea', 120, band.y + 362, 480, 140, { placeholder: 'How can we help?', name: 'message', formId: fid, rows: 5, required: true }, {
    background: p.inputBg || p.bg,
    borderWidth: 1,
    borderColor: p.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: p.ink,
  }, { name: 'Message field', m: { x: 36, y: band.my + 316, w: 318, h: 116 } });
  b.add('checkbox', 120, band.y + 520, 440, 26, { label: 'I agree to be contacted about my enquiry.', name: 'consent', formId: fid }, {
    fontSize: 12.5,
    color: p.muted,
  }, { name: 'Consent checkbox', m: { x: 36, y: band.my + 446, w: 318, h: 30 }, mStyle: { fontSize: 11.5 } });
  b.add('submit', 120, band.y + 566, 480, 52, { text: 'Send message', formId: fid }, {
    background: p.accent,
    color: p.accentInk || '#ffffff',
    borderRadius: 10,
    fontWeight: 700,
    fontSize: 15,
    textAlign: 'center',
    cursor: 'pointer',
  }, { name: 'Send button', m: { x: 36, y: band.my + 492, w: 318, h: 50 } });

  b.heading(c.heading || 'Other ways to reach us', 720, band.y + 96, 400, 50, {
    color: p.ink,
    fontSize: 24,
    fontWeight: 800,
  }, { x: 24, y: band.my + 680, w: 342, h: 36 }, { level: 'h3', mStyle: { fontSize: 20 } });
  b.para(c.body || 'We usually reply within one business day.', 720, band.y + 156, 390, 70, {
    color: p.muted,
    fontSize: 14.5,
    lineHeight: 1.65,
  }, { x: 24, y: band.my + 722, w: 342, h: 60 }, { mStyle: { fontSize: 12.5 } });
  const lines = [
    { icon: 'link', text: c.email || 'hello@example.com' },
    { icon: 'clock', text: c.phone || '+1 (555) 000-0000' },
    { icon: 'globe', text: c.address || '123 Main Street, Your City' },
  ];
  lines.forEach((line, i) => {
    const y = band.y + 256 + i * 56;
    b.icon(line.icon, 720, y, 22, p.accent, {}, { x: 24, y: band.my + 810 + i * 44, w: 20, h: 20 });
    b.text(line.text, 756, y - 2, 360, 30, {
      color: p.ink,
      fontSize: 14,
      fontWeight: 600,
    }, { x: 52, y: band.my + 806 + i * 44, w: 300, h: 28 }, { mStyle: { fontSize: 12 } });
  });
  b.add('alert', 720, band.y + 444, 390, 64, {
    text: 'No spam, ever. Your details stay private.',
    tone: 'info',
    icon: true,
  }, {
    background: colorAlpha(p.accent, 0.08),
    color: p.ink,
    borderRadius: 10,
    fontSize: 12.5,
    padding: 12,
    borderWidth: 1,
    borderColor: colorAlpha(p.accent, 0.2),
  }, { name: 'Privacy note', m: { x: 24, y: band.my + 942, w: 342, h: 54 }, mStyle: { fontSize: 11 } });

  ctaSection(b, cfg);
  addFooter(b, cfg);
  page.height = Math.max(900, b.y + 40);
}

/* ---------------- Navigation wiring ---------------- */

export function wireTemplateLinks(project, cfg, pages) {
  const labels = cfg.labels || {};
  const links = [
    { label: labels.home || 'Home', pageId: pages.home.id },
    { label: labels.about || 'About', pageId: pages.about.id },
    { label: labels.contact || 'Contact', pageId: pages.contact.id },
  ];
  for (const page of project.pages) {
    for (const el of page.elements) {
      if (el.type === 'navbar') {
        el.props.brand = cfg.brand;
        el.props.links = links.map((l) => ({ ...l }));
      } else if (el.type === 'footer') {
        el.props.links = links.map((l) => ({ ...l }));
        el.props.text = cfg.footerText;
      } else if (el.props?.pageKey) {
        el.props.pageId = pages[el.props.pageKey]?.id || '';
        delete el.props.pageKey;
      }
    }
  }
}

/* ---------------- Responsive rules ---------------- */

function tabletBox(el) {
  const full = Number(el.x) <= 0 && Number(el.w) >= 1100;
  if (full) return { x: 0, w: TW };
  return {
    x: Math.round(Number(el.x) * TSCALE),
    w: Math.max(36, Math.round(Number(el.w) * TSCALE)),
  };
}

function applyTablet(page) {
  for (const el of page.elements) {
    if (!el.responsive) el.responsive = { tablet: {}, mobile: {} };
    if (!el.responsive.tablet) el.responsive.tablet = {};
    if (Object.keys(el.responsive.tablet).length) continue;
    el.responsive.tablet = tabletBox(el);
  }
  for (const d of page.drawings || []) {
    if (!d.responsive) d.responsive = { tablet: {}, mobile: {} };
    if (!d.responsive.tablet) d.responsive.tablet = {};
    if (!Object.keys(d.responsive.tablet).length) d.responsive.tablet = tabletBox(d);
  }
}

/* ---------------- Entry point ---------------- */

export function buildTemplate(cfg) {
  const project = createProject(cfg.name);
  project.settings.siteTitle = cfg.siteTitle || cfg.name;
  project.settings.description = cfg.siteDescription || cfg.tagline || '';
  project.settings.showOnboarding = false;
  const home = project.pages[0];
  home.name = cfg.homeName || 'Home';
  home.title = cfg.name;
  home.background = cfg.palette.bg;
  const about = createPage('About', { slug: 'about', background: cfg.palette.bg });
  const contact = createPage('Contact', { slug: 'contact', background: cfg.palette.bg });
  project.pages = [home, about, contact];
  const pages = { home, about, contact };
  composeHome(home, cfg);
  composeAbout(about, cfg);
  composeContact(contact, cfg);
  wireTemplateLinks(project, cfg, pages);
  for (const page of project.pages) applyTablet(page);
  return project;
}
