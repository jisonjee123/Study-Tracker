// Small presentational helpers: icons, cards, form fields, dialogs, toasts.
import { clamp, escapeHtml } from './utils.js';

export const icon = (name, cls = '') =>
  `<i data-lucide="${name}"${cls ? ` class="${cls}"` : ''} aria-hidden="true"></i>`;

export function icons() {
  try {
    window.lucide?.createIcons?.({ attrs: { 'stroke-width': '2' } });
  } catch (error) {
    console.warn('[study-tracker] Icon rendering failed', error);
  }
}

export function progressBar(pct, variant = '') {
  const width = clamp(Math.round(Number(pct) || 0), 0, 100);
  return `<div class="progress${variant ? ` progress--${variant}` : ''}" role="progressbar" aria-valuenow="${width}" aria-valuemin="0" aria-valuemax="100"><div class="progress__bar" style="width:${width}%"></div></div>`;
}

export function card({ title = '', iconName = '', action = '', body = '', className = '', chipClass = '' }) {
  return `<section class="card ${className}">
    ${title
      ? `<header class="card__head">
          ${iconName ? `<span class="icon-chip ${chipClass}">${icon(iconName)}</span>` : ''}
          <h2>${escapeHtml(title)}</h2>
          ${action}
        </header>`
      : ''}
    ${body}
  </section>`;
}

export function emptyState({ iconName = 'inbox', title, text = '', action = '' }) {
  return `<div class="empty">
    <span class="empty__icon">${icon(iconName)}</span>
    <h3>${escapeHtml(title)}</h3>
    ${text ? `<p>${escapeHtml(text)}</p>` : ''}
    ${action}
  </div>`;
}

export function badge(text, variant = '', extra = '') {
  return `<span class="badge${variant ? ` badge--${variant}` : ''}"${extra ? ` ${extra}` : ''}>${text}</span>`;
}

export function segmented(name, items, active) {
  return `<div class="segmented" role="group" data-segmented="${escapeHtml(name)}">${items
    .map(
      (item) =>
        `<button type="button" data-value="${escapeHtml(item.value)}" aria-pressed="${item.value === active}" class="${item.value === active ? 'is-active' : ''}">${escapeHtml(item.label)}</button>`
    )
    .join('')}</div>`;
}

export function field({
  label,
  name,
  type = 'text',
  value = '',
  placeholder = '',
  hint = '',
  required = false,
  optional = false,
  attrs = '',
  options = [],
  rows = 3
}) {
  const shared = `id="${name}" name="${name}"${required ? ' required' : ''}${attrs ? ` ${attrs}` : ''}`;
  let control;
  if (type === 'textarea') {
    control = `<textarea class="textarea" ${shared} rows="${rows}" placeholder="${escapeHtml(placeholder)}">${escapeHtml(value)}</textarea>`;
  } else if (type === 'select') {
    control = `<select class="select" ${shared}>${options
      .map(
        (option) =>
          `<option value="${escapeHtml(option.value)}"${String(option.value) === String(value) ? ' selected' : ''}>${escapeHtml(option.label)}</option>`
      )
      .join('')}</select>`;
  } else {
    control = `<input class="input" ${shared} type="${type}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" />`;
  }
  return `<label class="field">
    <span>${escapeHtml(label)}${optional ? ' <em>(optional)</em>' : ''}</span>
    ${control}
    ${hint ? `<small class="field-hint">${escapeHtml(hint)}</small>` : ''}
  </label>`;
}

export function readValue(dialog, name, fallback = '') {
  const element = dialog.querySelector(`[name="${name}"]`);
  if (!element) return fallback;
  return typeof element.value === 'string' ? element.value.trim() : fallback;
}

/**
 * Open a modal form. `onSubmit` receives the dialog; return a string to show a
 * validation error, or nothing/true to close the dialog.
 */
export function openDialog({
  title,
  subtitle = '',
  bodyHTML = '',
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  submitVariant = 'primary',
  wide = false,
  onSubmit
}) {
  const dialog = document.createElement('dialog');
  if (wide) dialog.classList.add('dialog--wide');
  dialog.innerHTML = `
    <form class="dialog__form" novalidate>
      <header class="dialog__head">
        <div>
          <h2>${escapeHtml(title)}</h2>
          ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
        </div>
        <button type="button" class="icon-btn" data-close aria-label="Close dialog">${icon('x')}</button>
      </header>
      <div class="dialog__body">
        <div class="form">${bodyHTML}</div>
        <p class="field-error" data-error hidden></p>
      </div>
      <footer class="dialog__foot">
        <button type="button" class="btn btn--ghost" data-close>${escapeHtml(cancelLabel)}</button>
        <span class="spacer"></span>
        <button type="submit" class="btn btn--${submitVariant}">${escapeHtml(submitLabel)}</button>
      </footer>
    </form>`;

  document.body.appendChild(dialog);

  const errorBox = dialog.querySelector('[data-error]');
  const close = () => dialog.close();

  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) {
      close();
      return;
    }
    if (event.target === dialog) close();
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  dialog.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    errorBox.hidden = true;
    let result;
    try {
      result = onSubmit?.(dialog);
    } catch (error) {
      console.error(error);
      result = 'Something went wrong. Please try again.';
    }
    if (typeof result === 'string' && result) {
      errorBox.textContent = result;
      errorBox.hidden = false;
      return;
    }
    close();
  });

  dialog.addEventListener('close', () => dialog.remove());

  dialog.showModal();
  const firstInput = dialog.querySelector('.dialog__body input:not([type="radio"]), .dialog__body select, .dialog__body textarea');
  firstInput?.focus();
  return dialog;
}

export function confirmDialog({ title, message, confirmLabel = 'Delete', variant = 'danger' }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.classList.add('dialog--narrow');
    dialog.innerHTML = `
      <div class="dialog__head">
        <div><h2>${escapeHtml(title)}</h2></div>
        <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <div class="dialog__body"><p class="muted" style="font-size:13px">${escapeHtml(message)}</p></div>
      <div class="dialog__foot">
        <button type="button" class="btn btn--ghost" data-close>Cancel</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn--${variant}" data-confirm>${escapeHtml(confirmLabel)}</button>
      </div>`;

    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      dialog.close();
    };

    dialog.addEventListener('click', (event) => {
      if (event.target.closest('[data-confirm]')) finish(true);
      else if (event.target.closest('[data-close]')) finish(false);
      else if (event.target === dialog) finish(false);
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(false);
    });
    dialog.addEventListener('close', () => {
      if (!settled) resolve(false);
      dialog.remove();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    icons();
    dialog.querySelector('[data-confirm]')?.focus();
  });
}

export function toast(message, type = 'success') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const names = { success: 'check-circle', error: 'alert-triangle', info: 'info' };
  const element = document.createElement('div');
  element.className = `toast toast--${type}`;
  element.innerHTML = `${icon(names[type] || 'check-circle')}<span>${escapeHtml(message)}</span>`;
  host.appendChild(element);
  icons();
  setTimeout(() => {
    element.classList.add('is-leaving');
    setTimeout(() => element.remove(), 220);
  }, 2600);
}
