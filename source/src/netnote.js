/** A small message about the connection that can sit on top of any screen. */
export function createNetNote(onReload) {
  let el = null;
  return (text, reload = false) => {
    if (!text) {
      el?.classList.add('hidden');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'net-note';
      el.setAttribute('role', 'status');
      el.innerHTML = '<span></span><button class="btn btn-sm">Reconnect</button>';
      el.lastChild.addEventListener('click', onReload);
      document.getElementById('app').appendChild(el);
    }
    el.firstChild.textContent = text;
    el.lastChild.classList.toggle('hidden', !reload);
    el.classList.remove('hidden');
  };
}
