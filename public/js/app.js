// Validación del lado del cliente (Bootstrap) + vista previa de imágenes + habilitar "Pedir"
(() => {
  // Teléfono dominicano: solo números, guiones automáticos (809-000-0000)
  const formatPhone = (v) => {
    let d = v.replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
    d = d.slice(0, 10);
    if (d.length > 6) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length > 3) return `${d.slice(0, 3)}-${d.slice(3)}`;
    return d;
  };
  document.querySelectorAll('input[type=tel]').forEach((input) => {
    input.setAttribute('inputmode', 'numeric');
    input.setAttribute('maxlength', '12');
    input.setAttribute('pattern', '(809|829|849)-[0-9]{3}-[0-9]{4}');
    input.setAttribute('placeholder', '809-000-0000');
    input.setAttribute('autocomplete', 'tel-national');
    const fb = input.parentElement.querySelector('.invalid-feedback');
    if (fb) fb.textContent = 'Usa un número dominicano: 809, 829 u 849 + 7 dígitos (ej. 809-410-0012).';
    if (input.value) input.value = formatPhone(input.value);
    input.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.key.length > 1) return; // teclas de control
      if (!/\d/.test(e.key)) e.preventDefault();
    });
    input.addEventListener('input', () => { input.value = formatPhone(input.value); });
  });

  document.querySelectorAll('form.needs-validation').forEach((form) => {
    form.addEventListener('submit', (e) => {
      form.querySelectorAll('[data-match]').forEach((el) => {
        const other = form.querySelector(el.dataset.match);
        el.setCustomValidity(other && el.value !== other.value ? 'no-match' : '');
      });
      if (!form.checkValidity()) { e.preventDefault(); e.stopPropagation(); form.classList.add('was-validated'); return; }
      form.classList.add('was-validated');
      // Evita doble envío y muestra que se está procesando
      const btn = form.querySelector('button[type=submit], button:not([type])');
      if (btn) {
        btn.classList.add('btn-loading');
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Procesando…';
        setTimeout(() => { btn.disabled = true; }, 0);
      }
    });
  });

  document.querySelectorAll('input[type=file][data-preview]').forEach((input) => {
    input.addEventListener('change', () => {
      const img = document.querySelector(input.dataset.preview);
      const file = input.files && input.files[0];
      if (!img || !file) return;
      img.src = URL.createObjectURL(file);
      img.classList.remove('d-none');
      const sibling = img.previousElementSibling;
      if (sibling && (sibling.classList.contains('logo-ph') || sibling.classList.contains('avatar-initials'))) sibling.classList.add('d-none');
    });
  });

  const checkout = document.getElementById('checkoutForm');
  if (checkout) {
    const btn = document.getElementById('orderBtn');
    const sync = () => { btn.disabled = !checkout.querySelector('input[name=addressId]:checked'); };
    checkout.addEventListener('change', sync);
    sync();
  }
})();

// Modal de confirmación para activar / inactivar administradores
(() => {
  const modal = document.getElementById('statusModal');
  if (!modal) return;
  modal.addEventListener('show.bs.modal', (e) => {
    const t = e.relatedTarget;
    const verb = t.dataset.verb;
    modal.querySelector('#statusForm').action = t.dataset.action;
    modal.querySelector('[data-verb]').textContent = verb;
    modal.querySelector('[data-name]').textContent = t.dataset.name;
    const yes = modal.querySelector('[data-yes]');
    yes.className = `btn ${verb === 'activar' ? 'btn-success' : 'btn-danger'} rounded-pill px-4`;
  });
})();
