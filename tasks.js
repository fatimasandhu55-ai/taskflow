// @ts-check
'use strict';

/** State layer: task CRUD logic. It never touches the page. */
const TaskStore = (() => {
  /** @type {Task[]} */
  let tasks = [];
  /** @type {(message: string) => void} */
  let onError = () => {};

  const persist = () => {
    try {
      TaskStorage.save(tasks);
      onError('');
    } catch {
      onError('Changes could not be saved. Browser storage may be full or blocked.');
    }
  };

  const load = () => {
    try {
      tasks = TaskStorage.load();
      onError('');
    } catch {
      onError('Saved tasks could not be read.');
    }
  };

  /** @param {(message: string) => void} handler */
  const init = (handler) => {
    onError = handler;
    load();
  };

  /** Retries a failed save, or a failed load when nothing is in memory. */
  const retry = () => {
    if (tasks.length === 0) load();
    else persist();
  };

  /** @returns {readonly Task[]} */
  const all = () => tasks;

  /** @param {string} title @param {Category} category @param {string} due */
  const add = (title, category, due) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    tasks = [{ id, title, category, due, completed: false }, ...tasks];
    persist();
    return id;
  };

  /** @param {string} id @param {Partial<Task>} changes */
  const update = (id, changes) => {
    tasks = tasks.map((task) => (task.id === id ? { ...task, ...changes } : task));
    persist();
  };

  /** @param {string} id */
  const remove = (id) => {
    tasks = tasks.filter((task) => task.id !== id);
    persist();
  };

  const clearCompleted = () => {
    tasks = tasks.filter((task) => !task.completed);
    persist();
  };

  /** @param {string} fromId @param {string} toId */
  const reorder = (fromId, toId) => {
    const from = tasks.findIndex((task) => task.id === fromId);
    const to = tasks.findIndex((task) => task.id === toId);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...tasks];
    next.splice(to, 0, ...next.splice(from, 1));
    tasks = next;
    persist();
  };

  return Object.freeze({ init, retry, all, add, update, remove, clearCompleted, reorder });
})();
