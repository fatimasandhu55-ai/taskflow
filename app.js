// @ts-check
'use strict';

/** UI layer: draws the page and handles user events. */
(() => {
  /**
   * @template {HTMLElement} T
   * @param {string} id
   * @param {new () => T} type
   * @returns {T}
   */
  const byId = (id, type) => {
    const node = document.getElementById(id);
    if (!(node instanceof type)) throw new Error(`Missing element: #${id}`);
    return node;
  };

  const list = byId('taskList', HTMLUListElement);
  const form = byId('taskForm', HTMLFormElement);
  const titleInput = byId('titleInput', HTMLInputElement);
  const categoryInput = byId('categoryInput', HTMLSelectElement);
  const dueInput = byId('dueInput', HTMLInputElement);
  const searchInput = byId('searchInput', HTMLInputElement);
  const categoryFilter = byId('categoryFilter', HTMLSelectElement);
  const clearButton = byId('clearCompleted', HTMLButtonElement);
  const filterButtons = /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('[data-filter]'));

  let statusFilter = 'All';
  let editingId = '';
  let newId = '';
  let doneId = '';
  let draggedId = '';

  /** Local date as YYYY-MM-DD */
  const today = () => {
    const d = new Date();
    const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  /**
   * Waits until the user stops typing before running fn.
   * @param {() => void} fn
   * @param {number} delay
   */
  const debounce = (fn, delay) => {
    let timer = 0;
    return () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fn, delay);
    };
  };

  /**
   * Uses textContent/properties, so user input never runs as HTML.
   * @template {keyof HTMLElementTagNameMap} K
   * @param {K} tag
   * @param {Partial<HTMLElementTagNameMap[K]>} [props]
   * @param {...Node} children
   * @returns {HTMLElementTagNameMap[K]}
   */
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  /** @param {string} text @param {string} label @param {() => void} onClick @param {string} [className] */
  const button = (text, label, onClick, className = '') => {
    const node = el('button', { type: 'button', textContent: text, className, ariaLabel: label });
    node.addEventListener('click', onClick);
    return node;
  };

  const visibleTasks = () => {
    const query = searchInput.value.trim().toLowerCase();
    const category = categoryFilter.value;
    return TaskStore.all().filter((task) =>
      (statusFilter === 'All' || (statusFilter === 'Completed') === task.completed) &&
      (category === 'All' || task.category === category) &&
      task.title.toLowerCase().includes(query));
  };

  /** @param {string} id @param {number} step */
  const move = (id, step) => {
    const visible = visibleTasks();
    const neighbour = visible[visible.findIndex((task) => task.id === id) + step];
    if (!neighbour) return;
    TaskStore.reorder(id, neighbour.id);
    render();
  };

  /** @param {Task} task */
  const editForm = (task) => {
    const title = el('input', { type: 'text', value: task.title, required: true, maxLength: 120, ariaLabel: 'Edit title' });
    const category = el('select', { ariaLabel: 'Edit category' },
      ...TaskStorage.CATEGORIES.map((c) => el('option', { textContent: c })));
    category.value = task.category;
    const due = el('input', { type: 'date', value: task.due, ariaLabel: 'Edit due date' });
    const node = el('form', { className: 'edit' }, title, category, due,
      el('button', { type: 'submit', className: 'primary', textContent: 'Save' }),
      button('Cancel', 'Cancel editing', () => { editingId = ''; render(); }));
    node.addEventListener('submit', (event) => {
      event.preventDefault();
      const text = title.value.trim();
      if (!text) return;
      editingId = '';
      TaskStore.update(task.id, { title: text, category: /** @type {Category} */ (category.value), due: due.value });
      render();
    });
    return node;
  };

  /** @param {Task} task */
  const taskItem = (task) => {
    const item = el('li', { className: `task glass ${task.category}` });
    item.dataset.id = task.id;
    item.classList.toggle('done', task.completed);
    item.classList.toggle('entering', task.id === newId);
    item.classList.toggle('just-done', task.id === doneId);

    if (task.id === editingId) {
      item.append(editForm(task));
      return item;
    }
    item.draggable = true;

    const checkbox = el('input', { type: 'checkbox', checked: task.completed, ariaLabel: `Mark "${task.title}" complete` });
    checkbox.addEventListener('change', () => {
      doneId = checkbox.checked ? task.id : '';
      TaskStore.update(task.id, { completed: checkbox.checked });
      render();
    });

    const meta = el('div', { className: 'meta' }, el('span', { className: 'tag', textContent: task.category }));
    if (task.due) {
      const overdue = !task.completed && task.due < today();
      meta.append(el('span', { className: overdue ? 'overdue' : '', textContent: `${overdue ? 'Overdue' : 'Due'}: ${task.due}` }));
    }

    item.append(
      el('span', { className: 'handle', textContent: '⠿', title: 'Drag to reorder' }),
      checkbox,
      el('div', { className: 'info' }, el('div', { className: 'title', textContent: task.title }), meta),
      el('div', { className: 'actions' },
        button('↑', 'Move up', () => move(task.id, -1)),
        button('↓', 'Move down', () => move(task.id, 1)),
        button('Edit', 'Edit task', () => { editingId = task.id; render(); }),
        button('Delete', 'Delete task', () => {
          item.classList.add('removing');
          window.setTimeout(() => { TaskStore.remove(task.id); render(); }, 250);
        }, 'delete')));
    return item;
  };

  function render() {
    const tasks = TaskStore.all();
    const visible = visibleTasks();
    list.replaceChildren(...visible.map(taskItem));
    newId = doneId = '';

    const done = tasks.filter((task) => task.completed).length;
    const overdue = tasks.filter((task) => !task.completed && task.due !== '' && task.due < today()).length;
    const counts = { totalCount: tasks.length, activeCount: tasks.length - done, doneCount: done, overdueCount: overdue };
    Object.entries(counts).forEach(([id, value]) => { byId(id, HTMLElement).textContent = String(value); });

    byId('progressBar', HTMLDivElement).style.width = tasks.length ? `${(done / tasks.length) * 100}%` : '0';
    const empty = byId('emptyMessage', HTMLParagraphElement);
    empty.hidden = visible.length > 0;
    empty.textContent = tasks.length ? 'No matching tasks.' : 'No tasks yet. Add your first one above.';
    clearButton.hidden = done === 0;
  }

  /** @param {string} message An empty string hides the banner. */
  const showError = (message) => {
    byId('errorText', HTMLSpanElement).textContent = message;
    byId('errorBanner', HTMLDivElement).hidden = message === '';
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    const due = dueInput.value;
    const problem = !title ? 'Please enter a task title.'
      : due && due < today() ? 'Due date cannot be in the past.' : '';
    byId('formError', HTMLParagraphElement).textContent = problem;
    if (problem) return;
    newId = TaskStore.add(title, /** @type {Category} */ (categoryInput.value), due);
    titleInput.value = '';
    dueInput.value = '';
    render();
  });

  searchInput.addEventListener('input', debounce(render, 250));
  categoryFilter.addEventListener('change', render);
  byId('retryButton', HTMLButtonElement).addEventListener('click', () => { TaskStore.retry(); render(); });

  filterButtons.forEach((node) => node.addEventListener('click', () => {
    statusFilter = node.dataset.filter ?? 'All';
    filterButtons.forEach((other) => other.classList.toggle('active', other === node));
    render();
  }));

  clearButton.addEventListener('click', () => {
    if (!window.confirm('Delete all completed tasks?')) return;
    TaskStore.clearCompleted();
    render();
  });

  list.addEventListener('dragstart', (event) => {
    const item = event.target instanceof Element ? event.target.closest('li') : null;
    if (!item || !event.dataTransfer) return;
    draggedId = item.dataset.id ?? '';
    event.dataTransfer.setData('text/plain', draggedId);
    item.classList.add('dragging');
  });
  list.addEventListener('dragover', (event) => { if (draggedId) event.preventDefault(); });
  list.addEventListener('drop', (event) => {
    event.preventDefault();
    const target = event.target instanceof Element ? event.target.closest('li') : null;
    if (!target || !draggedId) return;
    TaskStore.reorder(draggedId, target.dataset.id ?? '');
    render();
  });
  list.addEventListener('dragend', () => {
    draggedId = '';
    list.querySelector('.dragging')?.classList.remove('dragging');
  });

  dueInput.min = today();
  byId('todayLabel', HTMLSpanElement).textContent =
    new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  TaskStore.init(showError);
  render();
})();
