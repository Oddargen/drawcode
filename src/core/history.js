/* Snapshot-based undo/redo with gesture coalescing. */
import { deepClone } from './util.js';

export class History {
  constructor(limit = 80) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
    this._gesture = null;
    this._lastKey = null;
  }

  reset() {
    this.undoStack = [];
    this.redoStack = [];
    this._gesture = null;
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  push(snapshot, label = 'Edit') {
    if (!snapshot) return;
    const key = this._key(snapshot);
    if (this._lastKey === key) return;
    this._lastKey = key;
    this.undoStack.push({ snapshot, label, at: Date.now() });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  begin(project, label = 'Edit') {
    if (this._gesture) return;
    this._gesture = { snapshot: deepClone(project), label };
  }

  end(project) {
    if (!this._gesture) return;
    const gesture = this._gesture;
    this._gesture = null;
    if (this._key(gesture.snapshot) === this._key(project)) return;
    this.push(gesture.snapshot, gesture.label);
  }

  cancel() {
    this._gesture = null;
  }

  undo(current) {
    if (!this.undoStack.length) return null;
    const entry = this.undoStack.pop();
    this.redoStack.push({ snapshot: deepClone(current), label: entry.label, at: Date.now() });
    this._lastKey = null;
    return entry;
  }

  redo(current) {
    if (!this.redoStack.length) return null;
    const entry = this.redoStack.pop();
    this.undoStack.push({ snapshot: deepClone(current), label: entry.label, at: Date.now() });
    this._lastKey = null;
    return entry;
  }

  peekUndoLabel() { return this.undoStack.at(-1)?.label || ''; }
  peekRedoLabel() { return this.redoStack.at(-1)?.label || ''; }

  _key(project) {
    // Cheap fingerprint covering project structure. Assets are metadata only.
    try {
      return JSON.stringify({ name: project.name, pages: project.pages, variables: project.variables, components: project.components, settings: project.settings, globalScripts: project.globalScripts });
    } catch {
      return Math.random().toString(36);
    }
  }
}
