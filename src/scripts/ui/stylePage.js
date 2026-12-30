/**
 * stylePage.js — Behavior of the per-style page (/style/<id>/)
 */

import { copyToClipboard } from '../utils.js';
import { track } from '../analytics.js';

export function initStylePage() {
  const page = document.getElementById('style-page');
  const copyBtn = document.getElementById('style-copy');
  if (!page || !copyBtn) return;

  copyBtn.addEventListener('click', () => {
    const yaml = document.getElementById('style-yaml')?.textContent;
    if (!yaml) return;

    const textEl = copyBtn.querySelector('.copy-btn__text');
    const original = textEl.textContent;

    copyToClipboard(yaml, 'Prompt Copied!').then((success) => {
      if (!success) return;
      track('prompt_copied', { style_id: page.dataset.styleId, surface: 'style_page' });
      textEl.textContent = 'Copied!';
      copyBtn.classList.add('copy-btn--copied');
      setTimeout(() => {
        textEl.textContent = original;
        copyBtn.classList.remove('copy-btn--copied');
      }, 1500);
    });
  });
}
