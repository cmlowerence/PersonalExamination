export function createMathRenderer(root) {
  let generation = 0;
  let queue = Promise.resolve();

  function render() {
    const current = ++generation;
    queue = queue.then(async () => {
      const math = window.MathJax;
      if (current !== generation || !math?.startup?.promise) return;
      await math.startup.promise;
      if (current !== generation) return;
      await math.typesetPromise([...root.querySelectorAll('.math')].filter(node => !node.closest('[hidden]')));
    }).catch(error => console.warn('Math rendering:', error.message));
  }

  return {
    clear(node = root) {
      generation++;
      try { window.MathJax?.typesetClear?.([node]); } catch {}
    },
    render,
    ready: () => queue
  };
}
