// @ts-check
'use strict';

/**
 * @typedef {'Work' | 'Personal' | 'Study'} Category
 * @typedef {{ id: string, title: string, category: Category, due: string, completed: boolean }} Task
 */

/** Data layer: the only file that talks to localStorage. */
const TaskStorage = (() => {
  const KEY = 'taskManager.tasks';
  /** @type {readonly Category[]} */
  const CATEGORIES = Object.freeze(['Work', 'Personal', 'Study']);

  /**
   * Rejects damaged or hand-edited entries.
   * @param {any} item
   * @returns {item is Task}
   */
  const isTask = (item) =>
    item !== null && typeof item === 'object' &&
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    CATEGORIES.includes(item.category) &&
    typeof item.due === 'string' &&
    typeof item.completed === 'boolean';

  /** @returns {Task[]} Throws if storage is blocked or the data is corrupt. */
  const load = () => {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(data)) throw new Error('Saved data is not a list');
    return data.filter(isTask);
  };

  /** @param {readonly Task[]} tasks */
  const save = (tasks) => localStorage.setItem(KEY, JSON.stringify(tasks));

  return Object.freeze({ load, save, CATEGORIES });
})();
