import { esc } from './layout.js';

// What every language of the free tools and guides shares: the page shape and the small form / script helpers.
// (Kept apart from free.ts so the translated files, free.es.ts and free.ru.ts, can use them without an import cycle.)

export type Kind = 'tool' | 'guide';
export interface FreePage {
  kind: Kind;
  /** Short name for lists and the footer. */
  name: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  /** The tool (form + result) or the guide's text, as HTML. */
  body: string;
  /** Script for the tool (plain JS, runs in the page). */
  script?: string;
  faq: [string, string][];
  /** How the TMS does the same thing for you. */
  upsell: string;
  /** Services that help with this (partner ids), shown under the tool. */
  partners?: string[];
}

// ---------- small HTML helpers for the forms ----------

export const field = (k: string, label: string, value = '', type = 'text', extra = '') =>
  `<label class="fld"><span>${esc(label)}</span><input data-k="${k}" type="${type}" value="${esc(value)}"${type === 'number' ? ' inputmode="decimal" step="any"' : ''}${extra}></label>`;
export const area = (k: string, label: string, value = '') => `<label class="fld wide"><span>${esc(label)}</span><textarea data-k="${k}" rows="2">${esc(value)}</textarea></label>`;
export const group = (title: string, inner: string) => `<fieldset><legend>${esc(title)}</legend><div class="fgrid">${inner}</div></fieldset>`;

/** Shared client code: read the form, money format, escaping, print. */
export const BASE_JS = `
var $ = function (s) { return document.querySelector(s); };
function val(k) { var el = document.querySelector('[data-k="' + k + '"]'); return el ? el.value.trim() : ''; }
function num(k) { var v = parseFloat(val(k).replace(/[$,\\s]/g, '')); return isFinite(v) ? v : 0; }
function usd(n) { return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function h(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function br(s) { return h(s).replace(/\\n/g, '<br>'); }
function on(fn) { document.querySelectorAll('[data-k]').forEach(function (el) { el.addEventListener('input', fn); }); fn(); }
var pb = document.getElementById('print'); if (pb) pb.addEventListener('click', function () { window.print(); });
`;

/** The print button above a document template, in any language. */
export const docToolsIn = (button: string, note: string) =>
  `<div class="doc-actions"><button class="btn primary" id="print" type="button">${esc(button)}</button><span class="note">${esc(note)}</span></div>`;
export const docTools = docToolsIn('Download PDF / Print', 'In the print window choose “Save as PDF”. Nothing you type leaves your browser.');
