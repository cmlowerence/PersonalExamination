import {printHTML} from './views/print.js';

let closePaper;
export async function printExam(exam, options) {
  closePaper?.();
  const paper = document.createElement('article');
  paper.className = 'print-paper';
  paper.setAttribute('aria-hidden', 'true');
  paper.innerHTML = printHTML(exam, options);
  const originalTitle = document.title;
  function cleanup() {
    window.removeEventListener('afterprint', cleanup);
    try { window.MathJax?.typesetClear?.([paper]); } catch {}
    paper.remove();
    document.body.classList.remove('printing-paper');
    document.title = originalTitle;
    closePaper = null;
  }
  closePaper = cleanup;
  document.body.append(paper);
  try {
    if (window.MathJax?.startup?.promise) {
      await window.MathJax.startup.promise;
      await window.MathJax.typesetPromise([...paper.querySelectorAll('.math')]);
    }
  } catch {
    // Keep the source math text available in the document.
  }
  await document.fonts?.ready;
  if (!paper.isConnected) return;
  document.title = exam.title + (options.answerKey ? ' - Answer key' : ' - Question paper');
  document.body.classList.add('printing-paper');
  window.addEventListener('afterprint', cleanup, {once:true});
  try { window.print(); }
  catch (error) {
    cleanup();
    throw error;
  }
}
