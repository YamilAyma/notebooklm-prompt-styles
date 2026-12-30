/**
 * bottomSheet.js — Logic for the YAML preview sheet on mobile
 */

import { copyToClipboard } from '../utils.js';
import { track } from '../analytics.js';
import { activateFocusTrap } from './focusTrap.js';
import { stylePath } from '../../lib/stylePage.js';

let releaseFocusTrap = null;

export function initBottomSheet() {
  const sheet = document.getElementById('bottom-sheet');
  const backdrop = sheet?.querySelector('.bottom-sheet__backdrop');
  const closeBtn = document.getElementById('sheet-close');
  const copyBtn = document.getElementById('sheet-copy');

  backdrop?.addEventListener('click', closeBottomSheet);
  closeBtn?.addEventListener('click', closeBottomSheet);

  copyBtn?.addEventListener('click', () => {
    const yaml = document.getElementById('sheet-yaml')?.textContent;
    if (yaml) {
      const styleId = sheet?.dataset.styleId;
      const textEl = copyBtn.querySelector('.copy-btn__text');
      const original = textEl.textContent;

      copyToClipboard(yaml, 'Prompt Copied!').then((success) => {
        if (success) {
          track('prompt_copied', { style_id: styleId, surface: 'bottom_sheet' });
          textEl.textContent = 'Copied!';
          copyBtn.classList.add('copy-btn--copied');
          setTimeout(() => {
            textEl.textContent = original;
            copyBtn.classList.remove('copy-btn--copied');
          }, 1500);
        }
      });
    }
  });

  // Close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet?.getAttribute('data-visible') === 'true') closeBottomSheet();
  });
}

export function openBottomSheet(style) {
  const sheet = document.getElementById('bottom-sheet');
  const title = document.getElementById('sheet-title');
  const yaml = document.getElementById('sheet-yaml');

  if (!sheet || !style) return;

  sheet.dataset.styleId = style.id;
  title.textContent = style.name;
  yaml.textContent = style.yamlContent;
  const pageLink = document.getElementById('sheet-page');
  if (pageLink) pageLink.href = stylePath(style.id);

  sheet.hidden = false;
  sheet.offsetHeight; // reflow
  sheet.setAttribute('data-visible', 'true');
  document.body.style.overflow = 'hidden';

  releaseFocusTrap?.();
  releaseFocusTrap = activateFocusTrap(sheet.querySelector('.bottom-sheet__panel'), {
    initialFocus: document.getElementById('sheet-close'),
  });
}

export function closeBottomSheet() {
  const sheet = document.getElementById('bottom-sheet');
  if (!sheet) return;

  sheet.setAttribute('data-visible', 'false');
  document.body.style.overflow = '';
  releaseFocusTrap?.();
  releaseFocusTrap = null;
  setTimeout(() => {
    sheet.hidden = true;
  }, 400);
}
