'use strict';
document.querySelector('#year').textContent = new Date().getFullYear();
let remaining = 25 * 60, running = false, deadline = 0;
const clock = document.querySelector('#demo-clock'), start = document.querySelector('#demo-start');
const paint = () => { clock.textContent = String(Math.floor(remaining / 60)).padStart(2,'0') + ':' + String(remaining % 60).padStart(2,'0'); };
start.addEventListener('click', () => {
  if (running) remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  else { if (!remaining) remaining = 25*60; deadline = Date.now() + remaining * 1000; }
  running = !running; start.textContent = running ? 'Pause focus' : 'Resume focus'; start.setAttribute('aria-pressed', String(running)); paint();
});
setInterval(() => { if (!running) return; remaining = Math.max(0, Math.ceil((deadline-Date.now())/1000)); paint(); if (!remaining) { running = false; start.textContent = 'Start again'; start.setAttribute('aria-pressed','false'); } }, 250);
document.querySelectorAll('.task-check').forEach(button => button.addEventListener('click', () => {
  const done = button.getAttribute('aria-pressed') !== 'true'; button.setAttribute('aria-pressed',String(done)); button.closest('.demo-task').classList.toggle('done',done);
  const left = document.querySelectorAll('.task-check[aria-pressed="false"]').length; document.querySelector('#demo-count').textContent = left ? `${left} ${left === 1 ? 'thing' : 'things'} that matter` : 'A little progress. Well done.';
}));
document.querySelectorAll('[data-theme]').forEach(button => button.addEventListener('click', () => {
  document.querySelector('#workspace-preview').dataset.palette = button.dataset.theme;
  document.querySelectorAll('[data-theme]').forEach(other=>other.setAttribute('aria-pressed',String(other===button)));
}));
fetch('release.json', { cache: 'no-cache' }).then(response => { if (!response.ok) throw Error(); return response.json(); }).then(release => {
  if (!release.url) return;
  const url = new URL(release.url); if (url.protocol !== 'https:') throw Error('Downloads require HTTPS');
  const button = document.querySelector('#download-button'); button.href=url.href; button.removeAttribute('aria-disabled'); button.removeAttribute('tabindex'); button.textContent='Download for Windows';
  document.querySelector('#release-info').textContent = `${release.version} · ${release.channel} · Windows 10/11, 64-bit`;
  document.querySelector('#release-note').textContent=release.note;
}).catch(()=>{});
