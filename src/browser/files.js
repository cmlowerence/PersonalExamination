export function downloadJSON(name, value) {
  const blob = new Blob([typeof value === 'string' ? value : JSON.stringify(value, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  downloadLink(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadLink(url, name) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}
