import {btn, data} from '../../browser/components/html.js';

export function homeView(){
  return `<section class="intro" aria-labelledby="intro-title">
    <div class="intro-copy">
      <h1 id="intro-title">Find your next<br><em>practice exam.</em></h1>
      <p class="intro-summary">Browse public tests, import your own, and review your answers and question timing.</p>
      <div class="actions"><a class="navlink intro-primary" href="#public-catalogue" id="browse-exams">Browse exams</a>${btn('Import an exam','nav',data('page','import'),'intro-secondary')}</div>
    </div>
    <div class="hero-art" aria-hidden="true"><i></i><i></i><i></i></div>
  </section>
  <section id="public-catalogue" class="catalogue" aria-label="Public examinations"></section>`;
}
