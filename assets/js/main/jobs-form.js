// Keep the native POST as a no-script fallback; show confirmed delivery inline when scripts are available.
const form = document.querySelector('[data-jobs-form]');
if (form) {
  const status = form.querySelector('[data-jobs-status]');
  const button = form.querySelector('button[type="submit"]');
  const cv = form.elements.namedItem('cv');
  const label = button.textContent;
  cv?.addEventListener('change', () => {
    cv.setCustomValidity('');
    const file = cv.files[0];
    if (file && (file.size > 5 * 1024 * 1024 || !/\.pdf$/i.test(file.name))) {
      cv.setCustomValidity('Please choose a PDF CV no larger than 5 MB.');
      cv.reportValidity();
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    button.disabled = true;
    button.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    status.dataset.state = 'sending';
    status.textContent = 'Sending your message…';
    try {
      const response = await fetch(form.action, {
        method: 'POST', body: new FormData(form), credentials: 'same-origin',
        headers: {'Accept': 'application/json'}, signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) {
        throw new Error(result.message || 'Your message could not be sent. Please try again later.');
      }
      form.reset();
      status.dataset.state = 'success';
      status.textContent = result.message || 'Thank you. Your message has been sent to the lab.';
    } catch (error) {
      status.dataset.state = 'error';
      status.textContent = error instanceof SyntaxError || error.name === 'TypeError' || error.name === 'AbortError'
        ? 'We could not confirm that your message was sent. Your entries are still here; please try again later.'
        : error.message;
    } finally {
      clearTimeout(timeout);
      button.disabled = false;
      button.textContent = label;
      form.removeAttribute('aria-busy');
      status.focus();
    }
  });
}
