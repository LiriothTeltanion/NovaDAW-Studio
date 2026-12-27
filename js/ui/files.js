// File helpers: picking, downloading and naming.
import { el } from './controls.js';
import { icon } from './icons.js';

/** Button that opens the file dialog; works with the keyboard because the input itself is focusable. */
export function filePicker(text, onFiles, { accept = '', multiple = false, className = 'btn small', name = 'folder', key } = {}) {
  const input = document.createElement('input');
  Object.assign(input, { type: 'file', accept, multiple, className: 'sr-only' });
  if (key) input.dataset.key = key;
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    if (files.length) onFiles(files);
  });
  return el('label', `${className} file`, icon(name), el('span', '', text), input);
}

export function download(data, filename, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const megabytes = (bytes) => `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB`;
