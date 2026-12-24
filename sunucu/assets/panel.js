document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-onay]');
  if (o && !confirm(o.dataset.onay)) e.preventDefault();
  if (e.target.id === 'menuac') {
    const acik = document.getElementById('menu').classList.toggle('acik');
    e.target.setAttribute('aria-expanded', acik);
  }
});
