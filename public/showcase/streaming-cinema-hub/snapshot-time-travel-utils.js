const copy = (value) => JSON.parse(JSON.stringify(value));
const bytes = (text) => new TextEncoder().encode(text).length;
const own = (value, key) => Object.hasOwn(value, key);
const pointer = (key) => String(key).replace(/~/g, '~0').replace(/\//g, '~1');

/**
 * Compute a structural diff between two state objects.
 * Returns an array of change records with JSON Pointer paths.
 * @param {*} before - The original state
 * @param {*} after - The new state
 * @returns {Array<{type: string, path: string, before: *, after: *}>} Diff changes
 */
export function computeDiff(before, after) {
  const changes = [];
  // Internal recursive diff function
  function diffValues(before, after, path, changes) {
    if (Object.is(before, after)) return;
    const container = (value) => value !== null && typeof value === 'object';
    if (!container(before) || !container(after) || Array.isArray(before) !== Array.isArray(after)) {
      changes.push({ type: 'changed', path, before, after }); return;
    }
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    for (const key of keys) {
      const next = `${path}/${pointer(key)}`;
      if (!own(before, key)) changes.push({ type: 'added', path: next, after: after[key] });
      else if (!own(after, key)) changes.push({ type: 'removed', path: next, before: before[key] });
      else diffValues(before[key], after[key], next, changes);
    }
  }
  diffValues(before, after, '', changes);
  return changes;
}

/**
 * Validate that an action label is a non-empty string <= 120 chars.
 * @param {string} label - The action label to validate
 * @throws {TypeError} If label is invalid
 * @returns {string} The trimmed, validated label
 */
export function validateAction(label) {
  if (typeof label !== 'string') throw new TypeError('Action label must be a string.');
  const trimmed = label.trim();
  if (!trimmed) throw new TypeError('Action label must not be empty.');
  if (trimmed.length > 120) throw new TypeError('Action label must be at most 120 characters.');
  return trimmed;
}

/**
 * Validate state depth does not exceed the 48-level limit.
 * @param {*} value - The state object to validate
 * @param {number} depth - Current recursion depth (internal use)
 * @throws {RangeError} If depth exceeds 48 levels
 */
export function validateStateDepth(value, depth = 0) {
  if (depth > 48) throw new RangeError('State exceeds the 48-level nested depth limit.');
  if (typeof value === 'object' && value !== null) {
    const keys = Object.keys(value);
    for (const key of keys) {
      validateStateDepth(value[key], depth + 1);
    }
  }
}

/**
 * Validate that per-snapshot JSON byte size does not exceed 100 KB.
 * @param {*} state - The state object to validate
 * @throws {RangeError} If JSON exceeds 100 KB
 */
export function validateStateByteSize(state) {
  const stateText = JSON.stringify(state);
  if (bytes(stateText) > 100_000) throw new RangeError('State JSON exceeds the 100 KB per-snapshot limit.');
}

/**
 * Compute total replay bytes including playhead and all snapshots.
 * @param {Array} snapshots - The array of snapshot objects
 * @param {number} playhead - The current playhead index
 * @returns {number} Total bytes of the replay JSON
 */
export function replayBytes(snapshots, playhead) {
  const replay = { version: 1, playhead, snapshots };
  return bytes(JSON.stringify(replay, null, 2));
}

/**
 * Escape a string for use as a JSON Pointer segment.
 * ~ becomes ~0, / becomes ~1.
 * @param {string} key - The key to escape
 * @returns {string} The escaped key
 */
export function escapePointer(key) {
  return String(key).replace(/~/g, '~0').replace(/\//g, '~1');
}

/**
 * Unescape a JSON Pointer segment.
 * ~0 becomes ~, ~1 becomes /.
 * @param {string} key - The escaped key to unescape
 * @returns {string} The unescaped key
 */
export function unescapePointer(key) {
  return key.replace(/~1/g, '/').replace(/~0/g, '~');
}