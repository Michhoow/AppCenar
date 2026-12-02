// Helpers de Handlebars
const STATUS = {
  Pending: { label: 'Pendiente', css: 'warning' },
  InProgress: { label: 'En proceso', css: 'info' },
  Completed: { label: 'Completado', css: 'success' },
};
const ROLE_LABEL = { Admin: 'Administrador', Client: 'Cliente', Delivery: 'Delivery', Commerce: 'Comercio' };

const money = (n) => `RD$ ${Number(n || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) => (d ? new Date(d).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '');
const fmtTime = (t) => {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`;
};

module.exports = {
  eq: (a, b) => String(a) === String(b),
  neq: (a, b) => String(a) !== String(b),
  and: (...a) => a.slice(0, -1).every(Boolean),
  or: (...a) => a.slice(0, -1).find(Boolean) || '',
  not: (a) => !a,
  money,
  date: fmtDate,
  time: fmtTime,
  statusLabel: (s) => STATUS[s]?.label || s,
  statusCss: (s) => STATUS[s]?.css || 'secondary',
  roleLabel: (r) => ROLE_LABEL[r] || r,
  initials: (s = '') => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''),
  plural: (n, one, many) => (Number(n) === 1 ? `${n} ${one}` : `${n} ${many}`),
  concat: (...a) => a.slice(0, -1).join(''),
  json: (o) => JSON.stringify(o),
  inc: (n) => Number(n) + 1,
  year: () => new Date().getFullYear(),
  includes: (arr, v) => Array.isArray(arr) && arr.map(String).includes(String(v)),
  // {{val 'campo' valorGuardado}} → valor reenviado tras error de validación, o el valor guardado
  val: (field, ...args) => {
    const options = args.pop();
    const old = options?.data?.root?.old;
    if (old && old[field] !== undefined) return old[field];
    return args[0] ?? '';
  },
  selected: (a, b) => (String(a) === String(b) ? 'selected' : ''),
  checked: (a, b) => (String(a) === String(b) ? 'checked' : ''),
  mul: (a, b) => Number(a) * Number(b),
  activeExact: (current, path) => (current === path || current === path + '/' ? 'active' : ''),
  active: (current, path) => (current === path || (path !== '/' && String(current).startsWith(path + '/')) ? 'active' : ''),
};
