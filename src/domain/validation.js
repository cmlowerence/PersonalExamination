export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isText = value => typeof value === 'string' && value.trim().length > 0;
export const isNumber = value => typeof value === 'number' && Number.isFinite(value);
export const isId = value => isText(value) && /^[a-zA-Z0-9_-]{1,100}$/.test(value)
  && !['__proto__','constructor','prototype'].includes(value);
export const cloneJSON = value => JSON.parse(JSON.stringify(value));

export function check(condition, path, message) {
  if (!condition) throw Error(`${path}: ${message}`);
}
