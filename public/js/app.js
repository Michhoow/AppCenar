// Validación del lado del cliente (Bootstrap) + vista previa de imágenes + habilitar "Pedir"
(() => {
  document.querySelectorAll('form.needs-validation').forEach((form) => {
    form.addEventListener('submit', (e) => {
      form.querySelectorAll('[data-match]').forEach((el) => {
        const other = form.querySelector(el.dataset.match);
        el.setCustomValidity(other && el.value !== other.value ? 'no-match' : '');
      });
      if (!form.checkValidity()) { e.preventDefault(); e.stopPropagation(); }
      form.classList.add('was-validated');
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
