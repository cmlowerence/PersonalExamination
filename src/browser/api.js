export async function api(path, body) {
  let response;
  try {
    response = await fetch('/api/' + path, {
      cache: 'no-store', credentials: 'same-origin',
      ...(body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json', 'X-PE-Request': '1'}, body: JSON.stringify(body)})
    });
  } catch {
    throw Error('Could not reach the server. Check your connection and try again.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw Error('The portal server is unavailable. Try again shortly.'); }
  if (!response.ok) throw Object.assign(Error(result?.error || 'The request failed. Try again.'), {status: response.status});
  return result;
}

export function fetchExam(id, revision, summary = false) {
  const query = new URLSearchParams({id,revision});
  if (summary) query.set('summary', '1');
  return api('exam?' + query);
}
