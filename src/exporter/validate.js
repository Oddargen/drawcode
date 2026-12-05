/* Pre-export checks. Returns a list of {level, message, pageId?, elementId?}. */
import { findPage } from '../core/model.js';

export function validateProject(project) {
  const issues = [];
  const add = (level, message, extra = {}) => issues.push({ level, message, ...extra });
  const pageSlugs = new Map();

  if (!String(project.name || '').trim()) {
    add('warning', 'Your website has no name. It will be exported as "Website".');
  }
  if (!project.pages.length) {
    add('error', 'This project has no pages, so there is nothing to export.');
    return issues;
  }

  for (const page of project.pages) {
    const slug = page.isHome ? 'index' : page.slug;
    if (!page.isHome && !String(page.slug || '').trim()) {
      add('warning', `Page "${page.name}" has no URL name. A name will be generated.`, { pageId: page.id });
    }
    if (pageSlugs.has(slug)) {
      add('error', `Two pages use the URL name "${slug}". Rename one of them before exporting.`, { pageId: page.id });
    }
    pageSlugs.set(slug, page);
    if (!page.title) add('info', `Page "${page.name}" has no browser title.`, { pageId: page.id });
    if (!page.elements.length && !(page.drawings || []).length) {
      add('warning', `Page "${page.name}" is empty. Export will include a blank page.`, { pageId: page.id });
    }
    if (page.height < 200) add('warning', `Page "${page.name}" is very short (${page.height}px).`, { pageId: page.id });

    for (const el of page.elements) {
      const label = el.name || el.type;
      const props = el.props || {};
      if (el.type === 'image' || el.type === 'video') {
        const src = props.assetId ? 'asset:' + props.assetId : props.src;
        if (!src) add('warning', `"${label}" has no ${el.type === 'image' ? 'image' : 'video'} source yet.`, { pageId: page.id, elementId: el.id });
        else if (String(src).startsWith('asset:')) {
          const id = String(src).slice(6);
          if (!project.assets.some((a) => a.id === id)) {
            add('warning', `"${label}" uses a missing asset. Re-upload it or choose another file.`, { pageId: page.id, elementId: el.id });
          }
        }
      }
      if (['gallery', 'carousel'].includes(el.type)) {
        for (const id of props.assetIds || []) {
          if (!project.assets.some((a) => a.id === id)) {
            add('warning', `"${label}" uses a missing image asset.`, { pageId: page.id, elementId: el.id });
          }
        }
      }
      if (el.type === 'button' || el.type === 'link') {
        const hasPage = props.pageId && findPage(project, props.pageId);
        const hasUrl = props.href && props.href !== '#' && !String(props.href).startsWith('javascript:');
        if (props.pageId && !hasPage) add('warning', `"${label}" links to a page that no longer exists.`, { pageId: page.id, elementId: el.id });
        else if (!hasPage && !hasUrl && el.type === 'link') add('info', `"${label}" is a link with no destination.`, { pageId: page.id, elementId: el.id });
      }
      if (el.type === 'input' || el.type === 'textarea' || el.type === 'select' || el.type === 'file' || el.type === 'search') {
        if (!props.formId) add('info', `"${label}" is not linked to a Form element. Visitors can still type, but submitting the form will not include it.`, { pageId: page.id, elementId: el.id });
        else if (!page.elements.some((other) => other.id === props.formId && other.type === 'form')) {
          add('warning', `"${label}" is linked to a form that is not on this page.`, { pageId: page.id, elementId: el.id });
        }
        if (el.style?.color && el.style?.background && el.style.color === el.style.background) {
          add('warning', `"${label}" has the same text and background color, so its text may be invisible.`, { pageId: page.id, elementId: el.id });
        }
      }
      if (el.name && el.name.length > 60) add('info', `Element name is very long: "${el.name.slice(0, 40)}…"`, { pageId: page.id, elementId: el.id });
      if (el.responsive?.mobile?.hidden) add('info', `"${label}" is hidden on phones by a responsive override.`, { pageId: page.id, elementId: el.id });
    }

    for (const link of collectNavLinks(page)) {
      if (link.pageId && !findPage(project, link.pageId)) {
        add('warning', `A navigation link on "${page.name}" points to a page that no longer exists.`, { pageId: page.id, elementId: link.elementId });
      }
    }
  }

  if (!project.pages.some((p) => p.isHome)) {
    add('warning', 'No page is marked as Home. The first page will be used as the home page.');
  }
  if (!project.settings.siteTitle) add('info', 'No site title is set. The project name will be used.');
  if (project.assets.length > 40) add('info', `This project has ${project.assets.length} assets. Export may take a moment.`);

  return issues;
}

function collectNavLinks(page) {
  const out = [];
  for (const el of page.elements) {
    if (el.type === 'navbar' || el.type === 'footer') {
      for (const link of el.props?.links || []) out.push({ ...link, elementId: el.id });
    }
  }
  return out;
}

export function issueSummary(issues) {
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.filter((i) => i.level === 'warning').length;
  return { errors, warnings, total: issues.length };
}
